'use client';

import { useState } from 'react';
import { 
  signInWithEmailAndPassword, 
  setPersistence, 
  browserLocalPersistence, 
  browserSessionPersistence 
} from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      // ★ ログイン保持の設定
      // チェック時はLocal（維持）、未チェック時はSession（閉じたら終了）
      const persistence = rememberMe ? browserLocalPersistence : browserSessionPersistence;
      await setPersistence(auth, persistence);
      
      await signInWithEmailAndPassword(auth, email, password);
      router.push('/analysis');
    } catch (err: any) {
      console.error("Login Error:", err);
      setError('メールアドレスまたはパスワードが正しくありません。');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-8 rounded-2xl bg-white p-10 shadow-xl">
        <div className="flex justify-center">
          <Image src="/logo.png" alt="CastMix Logo" width={240} height={60} priority />
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-500 border border-red-100">
            {error}
          </div>
        )}

        <form className="mt-8 space-y-6" onSubmit={handleLogin}>
          <div className="space-y-4">
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase">メールアドレス</label>
              <input
                type="email"
                required
                className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 uppercase">パスワード</label>
                <Link href="/forgot-password"  className="text-xs font-semibold text-blue-600 hover:underline">
                  パスワードをお忘れですか？
                </Link>
              </div>
              <input
                type="password"
                required
                className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none transition-all"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <div className="flex items-center">
            <input
              id="remember-me"
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <label htmlFor="remember-me" className="ml-2 block text-sm text-slate-600 cursor-pointer select-none">
              ログイン状態を保持する
            </label>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className={`w-full rounded-lg bg-blue-600 py-3 text-sm font-bold text-white shadow-md hover:bg-blue-700 transition-all ${
              isLoading ? 'opacity-70 cursor-not-allowed' : ''
            }`}
          >
            {isLoading ? 'サインイン中...' : 'ログイン'}
          </button>
        </form>

        <div className="text-center text-sm text-slate-500 mt-4 border-t pt-6">
          アカウントをお持ちでないですか？{' '}
          <Link href="/signup" className="font-bold text-blue-600 hover:underline">
            無料で新規登録
          </Link>
        </div>
      </div>
    </div>
  );
}