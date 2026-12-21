# MyPickup 測試計畫

## A. 靜態檢查（Windows 11 PowerShell）

在 repository 根目錄執行：

```powershell
node --check app.js
python -m json.tool database.rules.json
python -m json.tool manifest.webmanifest
```

若新增 JavaScript 檔案，對每個檔案執行 `node --check <檔名>`。

## B. 本機啟動

```powershell
py -m http.server 8000
```

瀏覽器開啟 `http://localhost:8000/`。localhost 通常被視為可使用 Geolocation 的安全來源。若缺少 Firebase 設定，應看到清楚提示，不應出現未處理例外。

## C. Firebase 設定後的雙手機測試

1. 手機 A 開啟正式 HTTPS 網址，進入駕駛模式。
2. 允許精確定位，開始接送分享。
3. 確認駕駛端顯示定位時間及精度。
4. 複製分享連結，傳給手機 B。
5. 手機 B 開啟連結，確認自動進入乘車模式。
6. 手機 A 移動一段距離，確認手機 B 的標記更新，並檢查最後更新時間。
7. 手機 A 手動結束分享，確認手機 B 顯示分享已結束/無法讀取。

## D. 權限與安全負向測試

- 沒有 `trip` token：只能看到駕駛介面。
- 格式錯誤 token：顯示錯誤，不應 crash。
- 不存在 token：顯示分享已結束或連結失效。
- 已逾期 token：不能讀取。
- 乘車端不得成功寫入或刪除資料。
- 非 owner 的匿名 UID 不得修改或刪除該行程。
- 不含有效 Firebase auth 的請求不得讀取資料。
- GitHub repository 不應包含 Firebase service account、私鑰或其他後端秘密。

## E. 手機生命週期矩陣

| 裝置/瀏覽器 | 前景 | 切換其他 APP | 螢幕鎖定 | 回到前景 |
|---|---|---|---|---|
| Android / Chrome | 必測 | 必測 | 必測 | 必測 |
| iPhone / Safari | 必測 | 必測 | 必測 | 必測 |
| Android / 已安裝 PWA | 建議 | 建議 | 建議 | 建議 |
| iPhone / 加入主畫面 PWA | 建議 | 建議 | 建議 | 建議 |

每個情境都記錄：位置是否更新、停止多久、回到前景後多久恢復、最後更新時間是否正確、電量消耗是否可接受。

## F. 測試注意事項

- 不要在開車時手持操作手機；請由乘客協助或停車測試。
- 不要把「每 5 秒寫入節流」誤解為「GPS 保證每 5 秒回報」。
- 測試時使用非敏感的短期位置分享，結束後刪除資料。
