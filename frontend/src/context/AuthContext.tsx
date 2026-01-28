'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from '@/lib/firebase';

// コンテキストの型定義
interface AuthContextType {
  user: User | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({ user: null, loading: true });

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Firebaseの認証状態を監視（リロード時も自動でトークンをチェックしてくれる）
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false); // チェックが終わったらローディングを終了
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {!loading && children} 
      {/* ポイント：認証チェックが終わるまで子要素（画面）を描画しない、
         もしくは全体にローディング画面を表示させる 
      */}
      {loading && (
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="animate-spin h-8 w-8 border-4 border-blue-600 rounded-full border-t-transparent"></div>
        </div>
      )}
    </AuthContext.Provider>
  );
};

// 簡単に呼び出すためのカスタムフック
export const useAuth = () => useContext(AuthContext);