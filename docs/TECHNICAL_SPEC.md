# MyPickup 技術規格（V1.03）

## 版本編號

- UI 與文件使用 `V1.XX` 格式，小版號固定兩位數，例如 `V1.01`、`V1.02`。
- 每次功能或行為變更遞增小版號；目前版號為 `V1.03`。

## 1. 網址路由

- `/<repo>/`：駕駛模式。
- `/<repo>/?trip=<48 hex chars>`：乘車模式。
- `trip` 是 24 bytes 隨機資料轉成 48 個十六進位字元。
- 目前以 `URLSearchParams` 解析 query string。

## 2. Realtime Database 資料模型

目前程式寫入以下結構：

```json
{
  "trips": {
    "<tripId>": {
      "ownerUid": "firebase-anonymous-uid",
      "driverName": "駕駛者",
      "createdAt": 0,
      "expiresAt": 0,
      "active": true,
      "location": {
        "lat": 25.0,
        "lng": 121.0,
        "accuracy": 15,
        "speed": 8.3,
        "heading": 90,
        "timestamp": 0
      }
    }
  }
}
```

數值僅為欄位示意，不是實際 GPS 值。

## 3. Firebase 權限模型

- Firebase Authentication：匿名登入。
- `.read`：需要 `auth != null`，且該筆資料 `expiresAt > now`。
- `.write`：建立時 `ownerUid` 必須等於目前 `auth.uid`；既有資料只有 owner UID 可以更新或刪除。
- 子欄位 `.validate`：限制名稱長度、數值型別及 GPS 經緯度範圍。
- 規則內容以根目錄 `database.rules.json` 為準；任何修改都需做正反向權限測試。

## 4. GPS 行為

- 開始分享前先呼叫 `getCurrentPosition()` 取得初始位置。
- 接著用 `watchPosition()` 監聽位置更新；同一趟分享只保留一個監聽。
- 選項：`enableHighAccuracy: false`、`maximumAge: 5000`、`timeout: 20000`。低精度提示允許瀏覽器或裝置選用較省電的定位方式，但不指定定位來源，也不保證改用 Wi-Fi 或行動網路；實際精度與更新頻率依裝置及環境而異。
- Firebase 的 `location` 欄位只保存最新一筆位置，每次更新會覆寫前一筆，不含歷程紀錄。測試背景更新時，可在 Firebase Console 觀察 `location.timestamp`，回到前景後比較時間差；這只能確認最後一次成功上傳時間，無法還原中間每筆位置。
- 駕駛端另有本機測試紀錄：分享啟動後，每約 10 秒保存一筆座標、精度及定位時間，另記錄頁面前景／背景、網路狀態、定位錯誤與 Firebase 寫入結果。資料存在瀏覽器 `localStorage`，僅在駕駛端下載 UTF-8 `.txt`，不寫入 Firebase；結束分享時觸發下載。若瀏覽器被終止，已保存紀錄會在重新開啟駕駛端後提供下載。紀錄含敏感 GPS 座標，測試完成後應妥善保管並刪除檔案。
- 本機取樣由 `watchPosition()` 回呼觸發，不是背景計時器。瀏覽器暫停期間沒有回呼時不會產生 GPS 點；恢復後可由前後時間戳看出空檔，不能補回暫停期間的位置。
- 程式限制 Firebase 寫入最短間隔約 5 秒；Geolocation callback 的到達頻率由瀏覽器與 OS 決定。
- 遇到暫時定位錯誤時清除監聽並於 3 秒後重試；定位權限拒絕時不自動連續重試，回到前景時會再嘗試建立監聽。
- `visibilitychange` 或 `pageshow` 回到前景時會確認定位監聽；`pagehide` 只釋放 Screen Wake Lock，不主動清除 GPS 監聽。
- 每筆位置資料帶 `timestamp`，乘車端依時間差顯示「剛剛更新／位置更新較慢／位置更新已中斷」。
- Chrome 或手機 OS 仍可能在背景暫停網頁定位；PWA 安裝模式與上述恢復處理都不能保證背景期間持續取得或上傳位置。

## 5. 地圖

- Leaflet 1.9.4 由 unpkg CDN 載入。
- OpenStreetMap 標準 tile server 顯示底圖。
- 需遵守 OpenStreetMap Tile Usage Policy；不可將公共 tile server 當作高流量商用 CDN。正式規模增加時應評估合適的 tile provider。

## 6. GitHub Pages

- Workflow：`.github/workflows/pages.yml`。
- 部署來源：repository root。
- 使用 GitHub Actions、`actions/configure-pages`、`upload-pages-artifact`、`deploy-pages`。
- 專案必須維持相對路徑，以支援 `https://<owner>.github.io/<repo>/` 子路徑。

## 7. 重要技術限制

- GitHub Pages 不執行 server-side code，也不能安全保存 server secrets。
- Realtime Database 負責即時資料傳遞，但不能替瀏覽器在背景取得 GPS。
- Web Push 若要可靠排程/觸發，通常需要 server-side component（例如 Cloud Functions）及通知權限；不能只靠靜態 GitHub Pages。
- ETA 需要路徑規劃/交通資料來源，不能用直線距離或單純 GPS 速度冒充導航 ETA。
