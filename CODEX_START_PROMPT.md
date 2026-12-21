# 給 VS Code Codex 的啟動 Prompt

你現在接手的是 MyPickup，一個家庭接送定位 Web App / PWA。請先完整閱讀 repository 根目錄的 `AGENTS.md`、`README.md`，以及 `docs/PROJECT_HANDOFF.md`、`docs/TECHNICAL_SPEC.md`、`docs/DEVELOPMENT_PLAN.md`、`docs/TEST_PLAN.md`。

## 使用者與環境
- 使用者在 Windows 11，以 VS Code + Codex 開發。
- 回覆、UI、文件使用繁體中文（臺灣用語）。
- 主要目標是簡單、可維護、可部署到 GitHub Pages 的 Web App。

## 專案既定方向
- Repository 預計為 `eric6569/mypickup`，但請先檢查 Git remote/status，不要假設遠端已建立或已完成推送。
- GitHub Pages 提供靜態前端；Firebase Authentication（Anonymous）+ Realtime Database 提供即時位置資料。
- 駕駛與乘車共用同一個網站及 `index.html`。沒有 `?trip=` 是駕駛模式；有合法 `?trip=<token>` 是乘車模式。
- 使用原生 HTML/CSS/JavaScript ES Modules。除非先提出充分理由並得到使用者要求，不要換成 React/Vue/Angular、不要新增 build pipeline。
- 使用者選擇 C：螢幕開啟或鎖定都可以，先做能用版本再改善。純 Web/PWA 不保證背景/鎖屏 GPS，必須如實呈現。

## 你的第一個任務：先稽核，不要立刻大改
1. 檢查目前檔案與 Git 狀態。
2. 執行 `node --check app.js`、`python -m json.tool database.rules.json`、`python -m json.tool manifest.webmanifest`。
3. 檢查 `app.js` 與 `database.rules.json` 的資料格式、權限邏輯、分享建立/更新/停止/逾期流程是否一致。
4. 檢查 GitHub Pages 的相對路徑、Service Worker 快取與 PWA scope 是否適用 `/mypickup/` 子路徑。
5. 特別檢查頁面重新整理恢復行程、定位 watch、Wake Lock、Firebase listener、錯誤處理與資料逾期情境。
6. 列出發現，區分：阻斷問題、安全問題、體驗問題、尚未實際驗證事項。
7. 提供建議修正順序及每項測試方式。除非有明確且小型的必要修正，先不要大範圍改寫。

## 修改規則
- 保留單一網頁入口及 `?trip=` 模式切換。
- 不可放寬 Firebase Database Rules 成公開讀寫。
- 不可把 service account JSON、私鑰或伺服器秘密放入公開 repository。
- 不可把 `watchPosition()` 描述成固定每 5 秒回報。
- 不可用直線距離冒充道路 ETA；ETA 需先選定路徑/交通資料 API。
- 每次修改後列出檔案、原因、測試命令、結果、未完成事項。
- 未經要求不要自動 push、建立 Firebase 雲端資源或變更 GitHub 設定。

請先回報稽核結果與第一輪建議，不要先增加 ETA 或推播功能。
