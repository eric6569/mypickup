// 請從 Firebase Console > 專案設定 > 您的應用程式，複製 Web App 設定填入。
// Firebase Web API Key 是前端識別資訊，不是資料庫安全機制；真正的存取限制請使用 database.rules.json。
export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL: "https://YOUR_DATABASE_NAME.REGION.firebasedatabase.app",
  projectId: "YOUR_PROJECT_ID",
  appId: "YOUR_FIREBASE_APP_ID"
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("YOUR_") &&
    firebaseConfig.databaseURL && !firebaseConfig.databaseURL.includes("YOUR_") &&
    firebaseConfig.appId && !firebaseConfig.appId.startsWith("YOUR_")
  );
}
