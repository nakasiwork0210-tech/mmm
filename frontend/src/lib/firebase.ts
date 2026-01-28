// src/lib/firebase.ts
import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCOoOpNzuYGN68b6MPkJCq9ybjHTsBI6N0",
  authDomain: "marketingmixmodeling-9ee88.firebaseapp.com",
  projectId: "marketingmixmodeling-9ee88",
  storageBucket: "marketingmixmodeling-9ee88.firebasestorage.app",
  messagingSenderId: "900042065843",
  appId: "1:900042065843:web:f7450bf491ecb2e90dedc6",
  measurementId: "G-3Z71ZWBC3N"
};

// サーバーサイドレンダリング(SSR)を考慮した初期化
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);
export const db = getFirestore(app);