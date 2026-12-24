# MyPickup｜家庭接送定位 Web App（V1.03）

MyPickup 是單一入口的家庭接送定位 Web App / PWA。駕駛者啟動限時分享後，乘車者使用分享連結查看最新位置。駕駛與乘車者共用同一網站及 `index.html`，由網址中的 `?trip=<token>` 切換介面。

## 技術架構

- 前端：原生 HTML / CSS / JavaScript ES Modules
- Hosting：GitHub Pages + GitHub Actions
- 即時資料：Firebase Realtime Database
- 身分驗證：Firebase Anonymous Authentication
- 地圖：Leaflet + OpenStreetMap
- PWA：Web App Manifest + Service Worker

GitHub Pages 只負責提供靜態網頁；GPS 位置資料放在 Firebase，不放進 GitHub repository。

## V1 已有功能（需真機驗證）

- 駕駛端建立一次性接送分享。
- 使用 24-byte / 192-bit 密碼學安全亂數產生分享 token。
- 乘車者開啟含 `?trip=<token>` 的網址即可進入唯讀地圖。
- Geolocation `getCurrentPosition()` + `watchPosition()`。
- 使用 `enableHighAccuracy: false` 提示裝置可採用較省電的定位方式；定位來源與精度由瀏覽器及裝置決定。
- 頁面回到前景時會恢復定位監聽；背景期間仍可能暫停更新。
- 雲端寫入設有至少 5 秒間隔限制；不是保證 GPS 每 5 秒回報。
- 顯示最後更新時間、定位精度及速度。
- 1、2、4 小時分享期限；駕駛者可手動結束。
- 本機保存未結束分享的恢復資訊。
- 支援時請求 Screen Wake Lock。
- PWA manifest、Service Worker。

版本號採 `V1.XX` 格式，小版號固定兩位數；目前版本為 `V1.03`。

駕駛端接送分享期間會在本機保存測試紀錄：每約 10 秒記錄一次 GPS 座標與精度，並記錄網路、定位錯誤及頁面背景／前景事件。紀錄不會上傳 Firebase；結束分享時可下載 UTF-8 `.txt`，瀏覽器意外關閉後可重新開啟頁面下載暫存紀錄。測試紀錄含敏感位置資訊，請妥善保管及刪除下載檔。

## 尚未包含

- 動態 ETA、路徑規劃、即時交通。
- 到達/接近目的地推播。
- 自動清除逾期資料的伺服器排程。
- 保證鎖屏、切換 APP 或瀏覽器背景時持續定位。

**重要限制：** 純 Web/PWA 的背景定位會受到 iOS/Android、瀏覽器生命週期、權限與電池管理影響。加入主畫面不等於原生 APP，不能保證鎖屏後持續 GPS。V1 以手機畫面保持開啟作為主要測試情境。

## 開發文件

- `AGENTS.md`：Codex/開發代理必須遵守的專案規範。
- `CODEX_START_PROMPT.md`：貼給 VS Code Codex 的啟動 Prompt。
- `docs/PROJECT_HANDOFF.md`：專案背景、功能現況與交接狀態。
- `docs/TECHNICAL_SPEC.md`：架構、資料模型及權限設計。
- `docs/DEVELOPMENT_PLAN.md`：開發里程碑。
- `docs/TEST_PLAN.md`：Windows、Firebase、雙手機與安全測試清單。

## GitHub Repository / Pages

預計 repository：`https://github.com/eric6569/mypickup`（需確認 repository 已建立）。

預計網站：`https://eric6569.github.io/mypickup/`。

1. 將本資料夾內的所有檔案放在 repository 根目錄，不要多包一層資料夾。
2. GitHub → Settings → Pages → Build and deployment → Source 選 **GitHub Actions**。
3. push 到 `main` 後，`.github/workflows/pages.yml` 會部署 repository 根目錄。

## Firebase 設定

1. 在 Firebase Console 建立專案及 Web App。
2. 啟用 Authentication → Sign-in method → Anonymous。
3. 建立 Realtime Database，記下 Database URL。
4. 將 Web App 設定填入 `firebase-config.js`。
5. 將 `database.rules.json` 的內容發布至 Realtime Database → Rules。
6. Authentication → Settings → Authorized domains 加入 `eric6569.github.io`。

Firebase Web API key 是前端識別設定，不是資料庫密碼。真正的存取限制依賴 Authentication 與 Rules。不要把 Firebase service account JSON 或管理員私鑰放進此 repository。正式對外使用前需再檢查 Rules、評估 App Check、隱私政策及資料刪除策略。

## Windows 11 本機測試

在 VS Code Terminal / PowerShell 的專案根目錄執行：

```powershell
node --check app.js
python -m json.tool database.rules.json
python -m json.tool manifest.webmanifest
py -m http.server 8000
```

瀏覽器開啟 `http://localhost:8000/`。定位 API 需安全來源；localhost 通常可用。Firebase 尚未設定時應顯示設定提示。

## 部署前測試

請依照 `docs/TEST_PLAN.md` 做雙手機測試，至少驗證：駕駛端建立分享、乘車端取得位置、駕駛端結束後連結失效、非 owner 無法寫入/刪除、逾期資料不可讀取。尚未完成這些測試前，不可宣稱正式可用或安全已驗證。
