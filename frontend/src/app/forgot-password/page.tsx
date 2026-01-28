'use client';

import { useState } from 'react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import Link from 'next/link';
import Image from 'next/image';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      await sendPasswordResetEmail(auth, email);
      setIsSent(true);
    } catch (err: any) {
      setError('メール送信に失敗しました。アドレスが正しいか確認してください。');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-8 rounded-2xl bg-white p-10 shadow-xl">
        <div className="flex justify-center">
          <Image src="/logo.png" alt="CastMix Logo" width={250} height={50} />
        </div>

        <div className="text-center">
          <h2 className="text-xl font-bold text-slate-800">パスワードの再設定</h2>
          <p className="mt-2 text-sm text-slate-500">
            登録済みのメールアドレスを入力してください。<br />再設定用のリンクを送信します。
          </p>
        </div>

        {isSent ? (
          <div className="space-y-6">
            <div className="rounded-lg bg-green-50 p-4 text-sm text-green-700 border border-green-100">
              再設定メールを送信しました。メールボックスを確認してください。
            </div>
            <Link href="/" className="block w-full text-center py-3 text-sm font-bold text-blue-600 hover:underline">
              ログイン画面に戻る
            </Link>
          </div>
        ) : (
          <form className="space-y-6" onSubmit={handleReset}>
            {error && <div className="text-sm text-red-500">{error}</div>}
            <input
              type="email"
              required
              className="block w-full rounded-lg border border-slate-200 px-3 py-2.5 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-lg bg-blue-600 py-3 text-sm font-bold text-white hover:bg-blue-700 transition-all disabled:opacity-50"
            >
              {isLoading ? '送信中...' : '再設定メールを送信'}
            </button>
            <div className="text-center">
              <Link href="/" className="text-xs font-semibold text-slate-500 hover:text-blue-600">
                キャンセルして戻る
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}