'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  // --- パスワードバリデーションのロジック ---
  const passwordRequirements = useMemo(() => [
    { label: '8文字以上', met: password.length >= 8 },
    { label: '数字を含む', met: /\d/.test(password) },
    { label: '英字を含む', met: /[a-z]/i.test(password) },
  ], [password]);

  const isPasswordValid = passwordRequirements.every(req => req.met);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPasswordValid) return; // 二重ガード

    setIsLoading(true);
    setError('');

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      await setDoc(doc(db, "organizations", user.uid), {
        companyName: companyName,
        adminUserId: user.uid,
        setupCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        mmmConfig: null 
      }, { merge: true });

      router.push('/setup');
    } catch (err: any) {
      console.error("Signup Error:", err);
      if (err.code === 'auth/email-already-in-use') {
        setError('このメールアドレスは既に登録されています。');
      } else {
        setError('登録に失敗しました。入力内容を確認してください。');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md space-y-8 rounded-2xl bg-white p-10 shadow-xl">
        <div className="text-center">
          <div className="flex justify-center mb-2">
            <Image 
              src="/logo.png" 
              alt="CastMix Logo"
              width={300} // 400だと大きい場合があるため調整、必要に応じて戻してください
              height={60}
              priority
            />
          </div>
          <p className="text-sm text-slate-500">組織アカウントを作成して分析を始めましょう</p>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-500 border border-red-100 animate-pulse">
            {error}
          </div>
        )}

        <form className="mt-8 space-y-6" onSubmit={handleSignup}>
          <div className="space-y-4">
            {/* 会社名 */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">会社名 / プロジェクト名</label>
              <input
                type="text"
                required
                className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
                placeholder="合同会社FutureCast"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>

            {/* メールアドレス */}
            <div>
              <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">メールアドレス</label>
              <input
                type="email"
                required
                className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            {/* パスワード */}
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">パスワード</label>
              </div>
              <input
                type="password"
                required
                className="mt-1 block w-full rounded-lg border border-slate-200 px-3 py-2.5 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              
              {/* パスワード条件の表示エリア */}
              <div className="mt-3 flex gap-2">
                {passwordRequirements.map((req, i) => (
                  <div 
                    key={i}
                    className={`flex-1 text-[10px] text-center py-1 rounded-full border transition-all duration-300 ${
                      req.met 
                        ? 'bg-green-50 text-green-700 border-green-200' 
                        : 'bg-slate-50 text-slate-400 border-slate-100'
                    }`}
                  >
                    {req.met ? '✓ ' : ''}{req.label}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading || !isPasswordValid}
            className={`flex w-full justify-center rounded-lg px-4 py-3 text-sm font-bold text-white shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
              isLoading || !isPasswordValid
                ? 'bg-slate-300 cursor-not-allowed' 
                : 'bg-blue-600 hover:bg-blue-700 active:transform active:scale-[0.98]'
            }`}
          >
            {isLoading ? '処理中...' : 'CastMixを開始する'}
          </button>
        </form>

        <div className="text-center text-sm text-slate-500 mt-4 border-t pt-6 border-slate-100">
          既にアカウントをお持ちですか？{' '}
          <Link href="/" className="font-bold text-blue-600 hover:underline">
            ログイン
          </Link>
        </div>
      </div>
    </div>
  );
}