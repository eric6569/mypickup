# MyPickup 專案交接文件

## 1. 專案目的

MyPickup 是給家庭接送使用的定位分享 Web App。主要使用情境是駕駛者開車前按下「開始接送分享」，系統產生限時網址；乘車者點開網址即可在地圖上查看駕駛者位置、最後更新時間與定位精度，不必安裝 APP 或建立帳號。

## 2. 產品操作方式

- 駕駛者：開啟網站首頁（不帶 `trip` query）→ 輸入顯示名稱 → 選擇分享時間 → 開始分享 → 將連結傳給家人 → 抵達後手動結束。
- 乘車者：開啟 `https://<owner>.github.io/mypickup/?trip=<token>` → 以唯讀模式查看位置。
- 兩種角色共用同一個 GitHub Pages 網址、同一份 `index.html`、同一套前端程式。透過 `trip` query string 決定顯示哪個介面。
- 每次接送產生一個新的 24-byte / 192-bit 隨機 token。

## 3. 目前已存在的程式

- `index.html`：單一入口頁，含駕駛、乘車、錯誤狀態三種 view。
- `styles.css`：響應式 UI。
- `app.js`：初始化 Firebase、匿名登入、角色判斷、GPS、分享網址、地圖、更新狀態、手動結束。
- `firebase-config.js`：Firebase 前端設定佔位檔，尚未填入使用者專案資訊。
- `database.rules.json`：Realtime Database 初版安全規則。
- `manifest.webmanifest`、`sw.js`、`icons/`：PWA 安裝與快取資源。
- `.github/workflows/pages.yml`：GitHub Actions 部署 GitHub Pages。
- `README.md`：現有安裝與部署說明。

## 4. 技術架構

```text
Driver browser / PWA
  └─ Geolocation API (watchPosition)
       └─ Firebase Authentication (anonymous sign-in)
            └─ Firebase Realtime Database
                 └─ Passenger browser / PWA
                      └─ Leaflet map + OpenStreetMap tiles

GitHub Pages: serve static HTML/CSS/JS/PWA files only
```

- 前端：原生 HTML5 / CSS / JavaScript ES Modules。
- GPS：Browser Geolocation API。
- 即時資料：Firebase Realtime Database。
- 身分：Firebase Anonymous Authentication。
- 地圖：Leaflet 1.9.4、OpenStreetMap tile service。
- Hosting：GitHub Pages，GitHub Actions workflow。

## 5. V1 功能盤點

### 程式已具備（尚未等同真機驗證）
- 駕駛端建立分享。
- 分享 token 使用 Web Crypto 產生 24 bytes（192-bit）。
- 分享網址使用 `?trip=<token>`。
- 乘車端以相同網站進入唯讀地圖介面。
- GPS 初次定位與 `watchPosition()`。
- 前端以至少 5 秒間隔限制雲端位置寫入頻率；不是保證每 5 秒取得 GPS。
- 顯示定位精度、速度、最後更新時間與位置新鮮度。
- 分享時限選項：1、2、4 小時。
- 駕駛端手動結束分享並刪除資料。
- 本機 localStorage 恢復尚未結束的分享控制資訊。
- 支援時請求 Screen Wake Lock。
- PWA manifest、Service Worker。
- Firebase 匿名登入、Realtime Database Rules 初版。

### 尚未開發
- 動態 ETA、道路路線、交通路況。
- 「快到了」或抵達推播通知。
- 雲端定時清除逾期資料（Cloud Functions / scheduled cleanup）。
- 保證鎖屏、切換 APP、瀏覽器背景或被終止後繼續 GPS。
- 多趟行程管理、家庭群組、歷史軌跡。
- 使用者帳號系統與持續性家庭成員管理。

## 6. 目前設定狀態

- 預計 GitHub owner/repository：`eric6569/mypickup`。根據使用者提供的 GitHub 建立 repository 畫面，名稱可用；但尚未確認已按下 Create repository 或完成建立。
- GitHub Pages 尚未部署或驗證。
- `firebase-config.js` 仍為 `YOUR_...` 佔位值。
- Firebase 專案、匿名登入、Realtime Database 與 Rules 尚未由使用者完成設定。
- 尚未進行兩支真實手機的端對端測試。
- 初始來源程式已執行 `node --check app.js`、JSON 格式檢查；這只代表基本語法/JSON 可解析，不代表 Firebase Rules 已通過模擬器或線上測試。

## 7. 重要限制

純 Web/PWA 背景定位受 iOS/Android、瀏覽器生命週期、定位權限及電池最佳化影響。Screen Wake Lock 只是在支援的前景環境下請求保持螢幕開啟，不能保證鎖屏後繼續 GPS。使用者選擇的方向是「C：螢幕保持開啟或鎖定都可，先做出可用版本，再改善」。V1 應以畫面保持開啟時的定位分享作為主要測試條件。

## 8. 重要安全概念

- 分享 URL 的 token 是 bearer secret：任何取得完整 URL 的人都可能查看該次行程，直到結束或逾期。
- 乘車者不需建立帳號，但目前程式會在瀏覽器背景以 Firebase Anonymous Authentication 取得匿名身分，才能通過 `.read` 規則。
- Rules 初版允許已驗證使用者讀取知道 token 且未逾期的行程；只有建立行程的匿名 UID 能寫入/刪除該筆資料。
- Firebase Web API key 會出現在前端設定檔，並非服務帳密；安全邊界是 Firebase Rules、Authentication，正式上線前應評估 App Check 與濫用防護。
- 不要把 Service Account JSON 或管理員私鑰放在 GitHub。
- 分享位置是個人資料，正式對外開放前要補上清楚的隱私說明、資料保存政策與濫用處理方式。
