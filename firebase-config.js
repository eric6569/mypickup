// 請從 Firebase Console > 專案設定 > 您的應用程式，複製 Web App 設定填入。
// Firebase Web API Key 是前端識別資訊，不是資料庫安全機制；真正的存取限制請使用 database.rules.json。
export const firebaseConfig = {
  apiKey: "AIzaSyBMpy9LrZ3rDzZH0F32Kjkykia1b71NKmc",
  authDomain: "mypickup-c3766.firebaseapp.com",
  databaseURL: "https://mypickup-c3766-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "mypickup-c3766",
  appId: "1:534919148120:web:d4c0771ce57efe4b54d02d"
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.projectId && !firebaseConfig.projectId.startsWith("YOUR_") &&
    firebaseConfig.databaseURL && !firebaseConfig.databaseURL.includes("YOUR_") &&
    firebaseConfig.appId && !firebaseConfig.appId.startsWith("YOUR_")
  );
}
