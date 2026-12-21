# AGENTS.md — MyPickup 專案工作規範

## 專案目標
MyPickup 是家庭接送用的單頁 Web App / PWA。駕駛者啟動一次接送分享後，乘車者透過分享網址查看駕駛者的最新位置與更新時間。

## 開發環境
- 主要開發環境：Windows 11、VS Code、Codex。
- 使用繁體中文（臺灣用語）撰寫 UI、README、註解與操作說明。
- 現有技術：原生 HTML、CSS、JavaScript ES Modules；Firebase Authentication（匿名登入）、Firebase Realtime Database；Leaflet + OpenStreetMap；GitHub Pages；PWA。
- 不需要 Node.js build。除非有明確理由，不要自行導入 React、Vue、Angular、TypeScript、Vite 或其他建置工具。

## 必須維持的產品設計
1. 駕駛端與乘車端共用同一份 `index.html` 與同一個部署網址。
2. 沒有 `?trip=<token>` 時進入駕駛模式；有合法 `trip` 參數時進入乘車模式。
3. 每次接送都建立獨立、不可預測的分享 token；token 是查看該次位置的持有者憑證（bearer token）。
4. 位置只存放在 Firebase，不得寫入 GitHub repository、前端靜態檔、URL 以外的公開紀錄或第三方分析服務。
5. GitHub Pages 只負責提供靜態前端，不得假設它能執行 server-side code、排程、秘密金鑰或推播服務。
6. Firebase Web API key 是前端設定值，不是資料庫密碼；資料存取必須依靠 Authentication、Realtime Database Rules，正式公開前評估 App Check。
7. 純 Web/PWA 在背景、鎖屏、瀏覽器被暫停或終止時，無法保證持續 GPS 更新。不得在 UI 或文件中宣稱保證背景定位。

## 安全與隱私規範
- 絕不可將 Firebase service account JSON、私鑰、管理員憑證、OAuth client secret、其他伺服器秘密放進 repository。
- 不可將 Firebase Realtime Database Rules 改成全域公開讀寫（例如 `.read: true` / `.write: true`）。
- 分享 token 必須由 `crypto.getRandomValues()` 等密碼學安全亂數產生；不可改用 `Math.random()`。
- 驗證輸入資料型別、經緯度範圍、時間戳與分享有效期限。
- 位置資訊屬個人敏感性資料。只保留完成接送所需資料，明確顯示分享狀態與最後更新時間，提供駕駛端結束分享功能。
- 不要記錄或輸出完整分享 URL/token 到 console、分析服務或一般錯誤紀錄。
- 將 Firebase Rules 的修改視為安全敏感變更，需說明威脅模型並附測試方式。

## 程式品質
- 修改前先閱讀現有程式，不要整包重寫或刪除既有功能。
- 優先做小幅、可驗證的修改。
- 使用 `textContent` 處理使用者提供的文字，避免不必要的 `innerHTML`。
- 清除不再使用的 `watchPosition`、Firebase listener、timer、Wake Lock。
- 處理網路中斷、定位權限拒絕、定位逾時、分享逾期、Firebase 連線與規則拒絕等狀態。
- 不可假設 Geolocation `watchPosition()` 會固定每 5 秒回呼；目前的 5 秒邏輯只是限制雲端寫入頻率。
- 變更後至少執行：`node --check app.js`、`python -m json.tool database.rules.json`、`python -m json.tool manifest.webmanifest`。若有新增 JS 檔案，亦需逐一做語法檢查。
- 若新增外部套件/CDN，說明版本、用途、供應風險與是否需要 CSP/SRI。

## GitHub Pages 相容性
- 預計 repository：`eric6569/mypickup`（建立與遠端狀態尚需使用者確認）。
- 預計部署網址：`https://eric6569.github.io/mypickup/`。
- 所有資源與路徑必須支援 repository 子路徑 `/mypickup/`，避免使用根目錄絕對路徑 `/app.js`、`/styles.css`。
- 目前使用 `.github/workflows/pages.yml` 透過 GitHub Actions 部署 repository 根目錄。
- 不可要求使用者提供 GitHub 密碼、Personal Access Token 或 Firebase 管理員私鑰。

## Codex 工作流程
1. 先閱讀 `README.md`、`docs/PROJECT_HANDOFF.md`、`docs/TECHNICAL_SPEC.md`、`docs/DEVELOPMENT_PLAN.md` 和本檔。
2. 先盤點現況與風險，再提出最小修改方案；不要假設所有功能都已在真實裝置驗證。
3. 每次修改後列出變更檔案、原因、測試命令、測試結果與仍未驗證事項。
4. 不要自行推送 GitHub、建立 Firebase 資源或更改雲端設定，除非使用者明確要求且已提供必要操作授權。
