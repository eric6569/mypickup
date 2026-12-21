# MyPickup 開發計畫

## M0 — 專案接手與基線稽核（現在）

1. 將專案檔案放入 GitHub repository 根目錄。
2. VS Code 開啟 repository 資料夾。
3. Codex 先閱讀 `AGENTS.md`、本交接文件與 README。
4. 執行 JavaScript/JSON 靜態檢查。
5. 檢查所有資源 URL 在 GitHub Pages 子路徑下是否正確。
6. 稽核 Firebase Rules 與前後端流程，不要未經測試就宣稱安全或完成。

**完成標準：** 本機可載入頁面；Firebase 未設定時有清楚提示；沒有 JS syntax error；檔案不依賴建置步驟。

## M1 — Firebase 與雙裝置前景測試

1. 建立 Firebase project 和 Web App。
2. 啟用 Anonymous Authentication。
3. 建立 Realtime Database，選擇合適區域。
4. 填入 `firebase-config.js`。
5. 發布 `database.rules.json`。
6. 在 Authentication Authorized domains 加入 `<github-owner>.github.io`。
7. 用兩台手機測試駕駛端→乘車端資料同步。
8. 驗證乘車者不能寫入位置；非 owner 不能修改或刪除分享資料。

**完成標準：** 可建立分享、另一台手機收到即時位置、駕駛端停止分享後乘車端失效；測試正向與負向規則。

## M2 — 穩定性與狀態處理

- 測試定位拒絕、定位逾時、GPS 暫時無法取得、網路離線/恢復。
- 測試頁面重新整理後能否恢復駕駛端控制狀態。
- 修正恢復分享時 Wake Lock 未重新請求等生命週期問題（若真機測試證實）。
- 確保逾期分享失效時 UI 訊息清楚。
- 檢查 listener、watchPosition、timer、Wake Lock 是否正確清除。
- 導入 Firebase Emulator Suite 或其他可重複的 Rules 測試方式。

## M3 — PWA 與手機體驗

- Android Chrome：安裝、前景定位、切換 APP、螢幕鎖定、回到前景。
- iOS Safari：加入主畫面、前景定位、切換 APP、螢幕鎖定、回到前景。
- 驗證 Service Worker 更新策略，避免使用者長期卡在舊版本。
- 加入清楚的定位權限說明及「最後更新」提示。

**注意：** 不把背景 GPS 當作可保證的完成標準；若產品要求鎖屏持續定位，需另行評估 Capacitor/native wrapper 或原生 APP。

## M4 — ETA 與路線

- 先選定路徑規劃供應商，再實作 ETA。
- 評估因素：台灣道路覆蓋、即時交通、費用、API key 限制、額度、隱私政策、商用條款。
- ETA 必須由道路路徑/交通資料計算；不要用兩點直線距離假裝抵達時間。
- API key 不可將高權限祕密硬編碼進公開 repository。若服務需要祕密金鑰，需後端代理或供應商允許的前端限制 key。

## M5 — 抵達通知與自動清理

- 明確定義「快到了」距離/時間門檻及避免重複通知規則。
- Web Push 需處理通知權限、Service Worker、訂閱管理與 server-side 發送；靜態 GitHub Pages 本身無法安全承擔發送端。
- 使用 Cloud Functions / scheduled job 或其他受控後端刪除逾期資料。
- 設定資料保存期限與隱私政策。

## 優先次序

先完成 M0 → M1 → M2。不要在雙手機同步及安全規則驗證完成前投入 ETA、推播或視覺優化。
