import { firebaseConfig, isFirebaseConfigured } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getDatabase,
  ref,
  get,
  set,
  remove,
  onValue
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";

const $ = (id) => document.getElementById(id);
const ACTIVE_TRIP_KEY = "mypickup.activeTrip.v1";
const DEBUG_LOG_KEY = "mypickup.gpsDebugLog.v1";
const DEBUG_SAMPLE_INTERVAL_MS = 10000;
const els = {
  driverView: $("driver-view"), viewerView: $("viewer-view"), errorView: $("error-view"),
  connectionDot: $("connection-dot"), connectionLabel: $("connection-label"),
  driverSetup: $("driver-setup"), driverActive: $("driver-active"),
  startButton: $("start-button"), stopButton: $("stop-button"), copyButton: $("copy-button"),
  driverName: $("driver-name"), expiryHours: $("expiry-hours"), shareUrl: $("share-url"),
  copyFeedback: $("copy-feedback"), driverStatusText: $("driver-status-text"),
  debugLogStatus: $("debug-log-status"), debugLogEntries: $("debug-log-entries"),
  debugRecoveryPanel: $("debug-recovery-panel"),
  driverAccuracy: $("driver-accuracy"), driverUpdated: $("driver-updated"), driverExpiry: $("driver-expiry"),
  viewerDriverName: $("viewer-driver-name"), viewerStatus: $("viewer-status"),
  viewerPulse: $("viewer-pulse"), viewerAge: $("viewer-age"), viewerAccuracy: $("viewer-accuracy"),
  viewerSpeed: $("viewer-speed"), viewerUpdated: $("viewer-updated"),
  errorTitle: $("error-title"), errorMessage: $("error-message"), toast: $("toast")
};

let app = null;
let auth = null;
let db = null;
let currentUser = null;
let currentTripId = null;
let watchId = null;
let watchRetryTimer = null;
let lastWriteAt = 0;
let latestPosition = null;
let wakeLockSentinel = null;
let viewerUnsubscribe = null;
let freshnessTimer = null;
let viewerExpiresAt = null;
let viewerMap = null;
let viewerMarker = null;
let viewerAccuracyCircle = null;
let mapHasCentered = false;
let toastTimer = null;
let debugSessions = loadDebugSessions();
let currentDebugSessionId = null;
let debugLastSampleAt = 0;

function setConnection(state, label) {
  els.connectionDot.className = `connection-dot ${state || ""}`.trim();
  els.connectionLabel.textContent = label;
}

function stopViewerUpdates() {
  if (viewerUnsubscribe) {
    viewerUnsubscribe();
    viewerUnsubscribe = null;
  }
  if (freshnessTimer) {
    clearInterval(freshnessTimer);
    freshnessTimer = null;
  }
  viewerExpiresAt = null;
}

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 2800);
}

function loadDebugSessions() {
  try {
    const sessions = JSON.parse(localStorage.getItem(DEBUG_LOG_KEY) || "[]");
    return Array.isArray(sessions) ? sessions.filter((session) => Array.isArray(session.entries)) : [];
  } catch (error) {
    console.warn("Unable to load local GPS debug log:", error);
    return [];
  }
}

function persistDebugSessions() {
  try {
    localStorage.setItem(DEBUG_LOG_KEY, JSON.stringify(debugSessions));
    return true;
  } catch (error) {
    console.warn("Unable to save local GPS debug log:", error);
    if (els.debugLogStatus) els.debugLogStatus.textContent = "本機儲存空間無法寫入，測試紀錄可能不完整。";
    return false;
  }
}

function activeDebugSession() {
  return debugSessions.find((session) => session.id === currentDebugSessionId) || null;
}

function formatDebugTimestamp(timestamp) {
  return new Intl.DateTimeFormat("zh-TW", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
  }).format(new Date(timestamp));
}

function renderDebugLog() {
  if (!els.debugLogEntries) return;
  const session = activeDebugSession() || debugSessions[debugSessions.length - 1] || null;
  els.debugLogEntries.replaceChildren();
  if (!session) {
    els.debugLogStatus.textContent = "等待開始定位測試。";
    return;
  }
  const visibleEntries = session.entries.slice(-24);
  for (const entry of visibleEntries) {
    const item = document.createElement("li");
    const time = formatDebugTimestamp(entry.at);
    if (entry.type === "gps") {
      item.textContent = `${time}｜GPS ${entry.lat.toFixed(6)}, ${entry.lng.toFixed(6)}｜精度約 ${entry.accuracy} 公尺`;
    } else {
      item.textContent = `${time}｜${entry.label}`;
    }
    els.debugLogEntries.append(item);
  }
  els.debugLogStatus.textContent = `本次 ${session.entries.filter((entry) => entry.type === "gps").length} 筆定位；紀錄僅存本機。`;
}

function updateDebugRecoveryPanel() {
  if (!els.debugRecoveryPanel) return;
  els.debugRecoveryPanel.classList.toggle("hidden", Boolean(currentTripId) || debugSessions.length === 0);
}

function appendDebugEntry(type, details = {}) {
  const session = activeDebugSession();
  if (!session) return;
  session.entries.push({ at: Date.now(), type, ...details });
  const saved = persistDebugSessions();
  renderDebugLog();
  if (!saved && els.debugLogStatus) els.debugLogStatus.textContent = "本機儲存失敗，測試紀錄可能不完整。";
}

function beginDebugSession(position, label = "開始定位測試") {
  let session = debugSessions.find((item) => !item.endedAt);
  if (!session) {
    session = { id: `${Date.now()}-${crypto.getRandomValues(new Uint32Array(1))[0]}`, startedAt: Date.now(), endedAt: null, entries: [] };
    debugSessions.push(session);
  }
  currentDebugSessionId = session.id;
  debugLastSampleAt = 0;
  appendDebugEntry("event", { label });
  if (position) recordDebugPosition(position, true);
  else renderDebugLog();
}

function recordDebugPosition(position, force = false) {
  const now = Date.now();
  if (!force && now - debugLastSampleAt < DEBUG_SAMPLE_INTERVAL_MS) return;
  const coords = position.coords;
  const latitude = Number(coords.latitude ?? coords.lat);
  const longitude = Number(coords.longitude ?? coords.lng);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return;
  appendDebugEntry("gps", {
    positionAt: Number.isFinite(position.timestamp) ? position.timestamp : now,
    lat: latitude,
    lng: longitude,
    accuracy: Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy) : -1
  });
  debugLastSampleAt = now;
}

function exportDebugLog() {
  if (debugSessions.length === 0) {
    showToast("目前沒有可下載的測試紀錄");
    return;
  }
  const lines = [
    "MyPickup GPS 測試紀錄",
    "紀錄位置：本機瀏覽器；未上傳 Firebase",
    "注意：GPS 座標屬敏感位置資料，分享檔案前請先確認內容。",
    "每筆 GPS 約每 10 秒取樣；背景暫停期間不會有新位置回報。",
    ""
  ];
  for (const session of debugSessions) {
    lines.push(`=== 測試開始 ${formatDebugTimestamp(session.startedAt)} ===`);
    for (const entry of session.entries) {
      const time = formatDebugTimestamp(entry.at);
      if (entry.type === "gps") {
        lines.push(`${time}\tGPS\t${entry.lat.toFixed(6)}, ${entry.lng.toFixed(6)}\t精度約 ${entry.accuracy} 公尺\t定位時間 ${formatDebugTimestamp(entry.positionAt)}`);
      } else {
        lines.push(`${time}\t${entry.label}`);
      }
    }
    if (session.endedAt) lines.push(`=== 測試結束 ${formatDebugTimestamp(session.endedAt)} ===`);
    lines.push("");
  }
  const blob = new Blob(["\ufeff", lines.join("\r\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `MyPickup-GPS-debug-${new Date().toISOString().replace(/[:.]/g, "-")}.txt`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function clearDebugLog() {
  try { localStorage.removeItem(DEBUG_LOG_KEY); } catch (error) { console.warn("Unable to clear local GPS debug log:", error); }
  debugSessions = [];
  currentDebugSessionId = null;
  debugLastSampleAt = 0;
  renderDebugLog();
  updateDebugRecoveryPanel();
}

function exportRecoveredDebugLog() {
  exportDebugLog();
  if (!currentTripId && debugSessions.length > 0) clearDebugLog();
}

function showError(title, message) {
  stopViewerUpdates();
  els.driverView.classList.add("hidden");
  els.viewerView.classList.add("hidden");
  els.errorView.classList.remove("hidden");
  els.errorTitle.textContent = title;
  els.errorMessage.textContent = message;
  setConnection("offline", "無法連線");
}

function formatTime(timestamp) {
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(timestamp));
}

function formatExpiry(timestamp) {
  if (!Number.isFinite(timestamp)) return "—";
  return new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(timestamp));
}

function formatAge(timestamp) {
  if (!Number.isFinite(timestamp)) return "尚未更新";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 5) return "剛剛更新";
  if (seconds < 60) return `${seconds} 秒前更新`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分鐘前更新`;
  return `${Math.floor(minutes / 60)} 小時前更新`;
}

function randomTripId() {
  const bytes = new Uint8Array(24); // 192-bit random bearer token
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function makeShareUrl(tripId) {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("trip", tripId);
  return url.toString();
}

function waitForInitialAuthState(firebaseAuth) {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      firebaseAuth,
      (user) => { unsubscribe(); resolve(user); },
      (error) => { unsubscribe(); reject(error); }
    );
  });
}

async function initializeFirebase() {
  if (!isFirebaseConfigured()) {
    setConnection("offline", "待設定 Firebase");
    return false;
  }

  try {
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    await setPersistence(auth, browserLocalPersistence);
    currentUser = await waitForInitialAuthState(auth);
    if (!currentUser) {
      const credential = await signInAnonymously(auth);
      currentUser = credential.user;
    }
    db = getDatabase(app);
    setConnection("online", "雲端已連線");
    return true;
  } catch (error) {
    console.error("Firebase initialization failed:", error);
    setConnection("offline", "Firebase 連線失敗");
    return false;
  }
}

async function requestScreenWakeLock() {
  if (!$("keep-screen-awake").checked || !("wakeLock" in navigator) || document.visibilityState !== "visible") return false;
  try {
    wakeLockSentinel = await navigator.wakeLock.request("screen");
    wakeLockSentinel.addEventListener("release", () => { wakeLockSentinel = null; });
    return true;
  } catch (error) {
    console.warn("Screen Wake Lock unavailable:", error);
    wakeLockSentinel = null;
    return false;
  }
}

async function releaseScreenWakeLock() {
  if (!wakeLockSentinel) return;
  try { await wakeLockSentinel.release(); } catch (error) { console.warn("Wake Lock release failed:", error); }
  wakeLockSentinel = null;
}

function getPositionOnce() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("這個瀏覽器不支援 GPS 定位。請使用最新版 Safari 或 Chrome。"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (error) => {
        const messages = {
          1: "尚未允許定位權限。請在瀏覽器設定中允許 MyPickup 使用精確位置。",
          2: "目前無法取得位置。請確認手機 GPS 已開啟，並移至訊號較好的位置。",
          3: "取得定位逾時，請再試一次。"
        };
        reject(new Error(messages[error.code] || "定位失敗，請稍後再試。"));
      },
      { enableHighAccuracy: false, timeout: 20000, maximumAge: 5000 }
    );
  });
}

function toLocationRecord(position) {
  const coords = position.coords;
  return {
    lat: Number(coords.latitude),
    lng: Number(coords.longitude),
    accuracy: Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy) : -1,
    speed: Number.isFinite(coords.speed) ? Number(coords.speed) : -1,
    heading: Number.isFinite(coords.heading) ? Number(coords.heading) : -1,
    timestamp: Date.now()
  };
}

function displayAccuracy(value) {
  return Number.isFinite(value) && value >= 0 ? `約 ${Math.round(value)} 公尺` : "無資料";
}

function displaySpeed(value) {
  return Number.isFinite(value) && value >= 0 ? `${Math.round(value * 3.6)} km/h` : "—";
}

async function startTrip() {
  if (!db || !currentUser) {
    showToast("請先完成 Firebase 設定，再重新整理頁面。");
    return;
  }

  els.startButton.disabled = true;
  els.startButton.querySelector("span:last-child").textContent = "正在取得定位…";

  try {
    beginDebugSession(null, "使用者按下開始接送分享");
    // Call geolocation directly from the user's click flow to trigger the permission prompt.
    const position = await getPositionOnce();
    recordDebugPosition(position, true);
    const tripId = randomTripId();
    const now = Date.now();
    const hours = Math.max(1, Math.min(4, Number(els.expiryHours.value) || 2));
    const expiresAt = now + hours * 60 * 60 * 1000;
    const driverName = (els.driverName.value || "駕駛者").trim().slice(0, 24) || "駕駛者";
    const location = toLocationRecord(position);

    await set(ref(db, `trips/${tripId}`), {
      ownerUid: currentUser.uid,
      driverName,
      createdAt: now,
      expiresAt,
      active: true,
      location
    });
    appendDebugEntry("event", { label: "Firebase 建立分享成功" });

    currentTripId = tripId;
    latestPosition = location;
    lastWriteAt = Date.now();
    try {
      localStorage.setItem(ACTIVE_TRIP_KEY, JSON.stringify({ tripId, expiresAt, driverName }));
    } catch (storageError) {
      console.warn("Unable to persist active trip locally:", storageError);
    }
    els.shareUrl.value = makeShareUrl(tripId);
    els.driverSetup.classList.add("hidden");
    els.driverActive.classList.remove("hidden");
    els.driverStatusText.textContent = "位置分享已開始。請將連結傳給接送對象。";
    els.driverAccuracy.textContent = displayAccuracy(location.accuracy);
    els.driverUpdated.textContent = formatTime(location.timestamp);
    els.driverExpiry.textContent = formatExpiry(expiresAt);
    setConnection("online", "正在分享位置");
    startWatchingPosition(tripId);
    const wakeLockActive = await requestScreenWakeLock();
    if ($("keep-screen-awake").checked && !wakeLockActive) {
      els.driverStatusText.textContent = "位置分享已開始。此瀏覽器不支援保持螢幕功能，鎖屏後定位可能變慢。";
    }
    showToast("接送分享已啟動");
  } catch (error) {
    appendDebugEntry("event", { label: `開始失敗：${error.message || "未知錯誤"}` });
    updateDebugRecoveryPanel();
    console.error("Unable to start trip:", error);
    showToast(error.message || "啟動失敗，請稍後再試。");
  } finally {
    els.startButton.disabled = false;
    els.startButton.querySelector("span:last-child").textContent = "開始接送分享";
  }
}

function startWatchingPosition(tripId) {
  if (!navigator.geolocation) return;
  if (watchId !== null) return;
  if (watchRetryTimer !== null) {
    clearTimeout(watchRetryTimer);
    watchRetryTimer = null;
  }
  watchId = navigator.geolocation.watchPosition(
    (position) => {
      if (currentTripId !== tripId) return;
      recordDebugPosition(position);
      if (watchRetryTimer !== null) {
        clearTimeout(watchRetryTimer);
        watchRetryTimer = null;
      }
      const now = Date.now();
      // Limit cloud writes to at most one update every five seconds.
      if (now - lastWriteAt < 5000) return;
      const location = toLocationRecord(position);
      lastWriteAt = now;
      latestPosition = location;
      set(ref(db, `trips/${tripId}/location`), location)
        .then(() => {
          appendDebugEntry("event", { label: "Firebase 位置寫入成功" });
          els.driverAccuracy.textContent = displayAccuracy(location.accuracy);
          els.driverUpdated.textContent = formatTime(location.timestamp);
          els.driverStatusText.textContent = "定位資料已更新。";
          setConnection("online", "正在分享位置");
        })
        .catch((error) => {
          appendDebugEntry("event", { label: `Firebase 位置寫入失敗：${error.code || "未知錯誤"}` });
          console.error("Location update failed:", error);
          els.driverStatusText.textContent = "位置同步中斷，請確認網路連線。";
          setConnection("offline", "同步中斷");
        });
    },
    (error) => {
      if (currentTripId !== tripId) return;
      appendDebugEntry("event", { label: `定位錯誤（代碼 ${error.code}）` });
      console.warn("Geolocation watch error:", error);
      const message = error.code === 1 ? "定位權限已關閉。請重新允許定位。" : "暫時無法更新定位，請確認 GPS 與網路。";
      els.driverStatusText.textContent = message;
      if (watchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(watchId);
      watchId = null;
      if (error.code !== 1 && currentTripId === tripId) {
        watchRetryTimer = window.setTimeout(() => {
          watchRetryTimer = null;
          if (currentTripId === tripId) startWatchingPosition(tripId);
        }, 3000);
      }
    },
    { enableHighAccuracy: false, maximumAge: 5000, timeout: 20000 }
  );
}

async function stopTrip() {
  if (!currentTripId || !db) return;
  const tripId = currentTripId;
  els.stopButton.disabled = true;
  appendDebugEntry("event", { label: "使用者按下結束接送分享" });
  const debugSession = activeDebugSession();
  exportDebugLog();
  try {
    if (watchRetryTimer !== null) {
      clearTimeout(watchRetryTimer);
      watchRetryTimer = null;
    }
    if (watchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
    await releaseScreenWakeLock();
    await remove(ref(db, `trips/${tripId}`));
    try { localStorage.removeItem(ACTIVE_TRIP_KEY); } catch (storageError) { console.warn(storageError); }
    currentTripId = null;
    latestPosition = null;
    clearDebugLog();
    els.driverActive.classList.add("hidden");
    els.driverSetup.classList.remove("hidden");
    els.copyFeedback.textContent = "分享已結束，舊連結無法再查看。";
    setConnection("online", "雲端已連線");
    showToast("已結束接送分享");
  } catch (error) {
    if (debugSession) appendDebugEntry("event", { label: `結束分享失敗：${error.code || "請檢查網路"}` });
    console.error("Unable to stop trip:", error);
    showToast("結束失敗，請確認網路後再試。");
    els.stopButton.disabled = false;
  }
}

async function copyShareLink() {
  const value = els.shareUrl.value;
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    els.copyFeedback.textContent = "已複製連結，請傳送給接送對象。";
    showToast("分享連結已複製");
  } catch {
    els.shareUrl.focus();
    els.shareUrl.select();
    const copied = document.execCommand("copy");
    els.copyFeedback.textContent = copied ? "已複製連結，請傳送給接送對象。" : "請長按連結欄位並手動複製。";
  }
}

function initializeMap() {
  if (viewerMap || !window.L) return;
  viewerMap = window.L.map("map", { zoomControl: false, scrollWheelZoom: true }).setView([23.7, 120.96], 7);
  window.L.control.zoom({ position: "bottomright" }).addTo(viewerMap);
  window.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(viewerMap);
}

function updateViewerLocation(location) {
  if (!location || !Number.isFinite(location.lat) || location.lat < -90 || location.lat > 90 ||
      !Number.isFinite(location.lng) || location.lng < -180 || location.lng > 180 ||
      !Number.isFinite(location.timestamp)) return;
  const point = [location.lat, location.lng];
  if (viewerMap && window.L) {
    if (!viewerMarker) {
      const carIcon = window.L.divIcon({
        className: "mypickup-marker-wrap",
        html: '<div style="width:34px;height:34px;border:3px solid #fff;border-radius:50%;background:#2868d8;box-shadow:0 3px 14px rgba(20,54,105,.35);display:grid;place-items:center;color:#fff;font-size:17px">➤</div>',
        iconSize: [34, 34],
        iconAnchor: [17, 17]
      });
      viewerMarker = window.L.marker(point, { icon: carIcon }).addTo(viewerMap);
      viewerAccuracyCircle = window.L.circle(point, {
        radius: Math.max(10, Number(location.accuracy) || 30),
        color: "#3677e6", weight: 1, fillColor: "#6fa0ff", fillOpacity: 0.12
      }).addTo(viewerMap);
    } else {
      viewerMarker.setLatLng(point);
      viewerAccuracyCircle.setLatLng(point);
      viewerAccuracyCircle.setRadius(Math.max(10, Number(location.accuracy) || 30));
    }
    if (!mapHasCentered) {
      viewerMap.setView(point, 16);
      mapHasCentered = true;
    } else {
      viewerMap.panTo(point, { animate: true, duration: 0.5 });
    }
  }
  els.viewerAccuracy.textContent = displayAccuracy(location.accuracy);
  els.viewerSpeed.textContent = displaySpeed(location.speed);
  els.viewerUpdated.textContent = formatTime(location.timestamp);
  els.viewerStatus.textContent = "正在分享位置";
  els.viewerPulse.style.background = "#20b486";
  setConnection("online", "接收位置中");
  updateFreshness(location.timestamp);
}

function updateFreshness(timestamp) {
  if (!Number.isFinite(timestamp)) return;
  const ageSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  els.viewerAge.textContent = formatAge(timestamp);
  els.viewerAge.classList.remove("stale", "old");
  if (ageSeconds > 90) {
    els.viewerAge.classList.add("old");
    els.viewerStatus.textContent = "位置更新已中斷";
    els.viewerPulse.style.background = "#d75b65";
  } else if (ageSeconds > 25) {
    els.viewerAge.classList.add("stale");
    els.viewerStatus.textContent = "位置更新較慢";
    els.viewerPulse.style.background = "#e6a13a";
  } else {
    els.viewerStatus.textContent = "正在分享位置";
    els.viewerPulse.style.background = "#20b486";
  }
}

async function restoreActiveTrip() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(ACTIVE_TRIP_KEY) || "null");
  } catch (error) {
    console.warn("Unable to read saved trip:", error);
    return;
  }
  if (!saved || !/^[a-f0-9]{48}$/i.test(saved.tripId || "")) return;

  try {
    const snapshot = await get(ref(db, `trips/${saved.tripId}`));
    const trip = snapshot.val();
    if (!trip || trip.ownerUid !== currentUser.uid || trip.expiresAt <= Date.now()) {
      try { await remove(ref(db, `trips/${saved.tripId}`)); } catch (removeError) { console.warn(removeError); }
      localStorage.removeItem(ACTIVE_TRIP_KEY);
      return;
    }

    currentTripId = saved.tripId;
    latestPosition = trip.location || null;
    beginDebugSession(null, "重新開啟頁面，恢復接送分享");
    if (latestPosition) {
      recordDebugPosition({ timestamp: latestPosition.timestamp, coords: latestPosition }, true);
    }
    lastWriteAt = latestPosition?.timestamp || 0;
    els.driverName.value = trip.driverName || saved.driverName || "駕駛者";
    els.shareUrl.value = makeShareUrl(saved.tripId);
    els.driverSetup.classList.add("hidden");
    els.driverActive.classList.remove("hidden");
    els.driverStatusText.textContent = "已恢復尚未結束的接送分享；請確認定位與網路狀態。";
    els.driverAccuracy.textContent = latestPosition ? displayAccuracy(latestPosition.accuracy) : "等待中";
    els.driverUpdated.textContent = latestPosition ? formatTime(latestPosition.timestamp) : "—";
    els.driverExpiry.textContent = formatExpiry(trip.expiresAt);
    startWatchingPosition(saved.tripId);
    setConnection("online", "已恢復接送分享");
  } catch (error) {
    // Keep the local token when the device is offline so the owner can retry or stop later.
    console.warn("Unable to restore active trip:", error);
    currentTripId = saved.tripId;
    beginDebugSession(null, "重新開啟頁面，但 Firebase 暫時離線");
    els.shareUrl.value = makeShareUrl(saved.tripId);
    els.driverSetup.classList.add("hidden");
    els.driverActive.classList.remove("hidden");
    els.driverStatusText.textContent = "偵測到未結束的分享，但目前無法連線確認。網路恢復後可重新整理或結束分享。";
    els.driverExpiry.textContent = formatExpiry(saved.expiresAt);
    setConnection("offline", "無法確認分享狀態");
  }
}

function openViewer(tripId) {
  if (!/^[a-f0-9]{48}$/i.test(tripId)) {
    showError("分享連結格式錯誤", "這不是有效的 MyPickup 分享連結。請向駕駛者索取新的連結。");
    return;
  }
  els.driverView.classList.add("hidden");
  els.viewerView.classList.remove("hidden");
  initializeMap();
  if (!db) {
    showError("目前無法連線", "MyPickup 尚未完成 Firebase 設定，或 Firebase 服務暫時無法使用。");
    return;
  }
  viewerUnsubscribe = onValue(
    ref(db, `trips/${tripId}`),
    (snapshot) => {
      const trip = snapshot.val();
      if (!trip) {
        showError("分享已結束或連結失效", "駕駛者可能已結束分享，或這個連結已超過有效時間。請向駕駛者索取新的連結。");
        return;
      }
      if (!Number.isFinite(trip.expiresAt) || trip.expiresAt <= Date.now()) {
        showError("分享已逾期", "這次接送分享已超過有效時間。請向駕駛者索取新的連結。");
        return;
      }
      viewerExpiresAt = trip.expiresAt;
      els.viewerDriverName.textContent = trip.driverName || "駕駛者";
      if (trip.location) updateViewerLocation(trip.location);
      else els.viewerStatus.textContent = "等待駕駛者位置…";
    },
    (error) => {
      console.error("Viewer listener failed:", error);
      showError("無法讀取位置", "連結可能已失效，或 Firebase 權限規則尚未設定正確。請向駕駛者確認分享狀態。");
    }
  );
  freshnessTimer = setInterval(() => {
    if (Number.isFinite(viewerExpiresAt) && Date.now() >= viewerExpiresAt) {
      showError("分享已逾期", "這次接送分享已超過有效時間。請向駕駛者索取新的連結。");
      return;
    }
    if (viewerMarker) {
      const stamp = Number(els.viewerUpdated.dataset.timestamp);
      if (stamp) updateFreshness(stamp);
    }
  }, 5000);
}

// Keep the timestamp for the freshness ticker without parsing display text.
const originalUpdateViewerLocation = updateViewerLocation;
updateViewerLocation = function (location) {
  if (location && Number.isFinite(location.timestamp)) els.viewerUpdated.dataset.timestamp = String(location.timestamp);
  originalUpdateViewerLocation(location);
};

async function boot() {
  const params = new URLSearchParams(window.location.search);
  const tripId = params.get("trip");

  const connected = await initializeFirebase();
  if (tripId) {
    openViewer(tripId);
  } else if (connected) {
    await restoreActiveTrip();
  } else {
    els.startButton.disabled = true;
    els.startButton.title = "請先設定 Firebase";
    els.driverStatusText.textContent = "請先設定 Firebase，才能啟用跨手機即時分享。";
  }

  renderDebugLog();
  updateDebugRecoveryPanel();

  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("Service worker registration failed:", error));
  }
}

els.startButton.addEventListener("click", startTrip);
els.stopButton.addEventListener("click", stopTrip);
els.copyButton.addEventListener("click", copyShareLink);
$("download-debug-log").addEventListener("click", exportDebugLog);
$("download-recovery-debug-log").addEventListener("click", exportRecoveredDebugLog);
window.addEventListener("online", () => appendDebugEntry("event", { label: "網路恢復" }));
window.addEventListener("offline", () => appendDebugEntry("event", { label: "網路中斷" }));
document.addEventListener("visibilitychange", () => {
  if (!currentTripId) return;
  appendDebugEntry("event", {
    label: document.visibilityState === "hidden" ? "頁面進入背景或螢幕關閉" : "頁面回到前景"
  });
});
window.addEventListener("pagehide", () => appendDebugEntry("event", { label: "pagehide：頁面即將暫停或離開" }));
window.addEventListener("pageshow", () => {
  if (currentTripId && document.visibilityState === "visible") {
    appendDebugEntry("event", { label: "pageshow：頁面顯示" });
  }
});
window.addEventListener("online", () => setConnection("online", currentTripId ? "正在分享位置" : "網路已連線"));
window.addEventListener("offline", () => setConnection("offline", "網路中斷"));
document.addEventListener("visibilitychange", () => {
  if (!currentTripId) return;
  if (document.visibilityState === "hidden") {
    return;
  }
  startWatchingPosition(currentTripId);
  if ($("keep-screen-awake").checked && !wakeLockSentinel) requestScreenWakeLock();
});
window.addEventListener("pagehide", () => {
  releaseScreenWakeLock();
});
window.addEventListener("pageshow", () => {
  if (currentTripId && document.visibilityState === "visible") {
    startWatchingPosition(currentTripId);
    if ($("keep-screen-awake").checked && !wakeLockSentinel) requestScreenWakeLock();
  }
});

boot();
