"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { PathAnalysisMap } from "@/features/analysis/PathAnalysisMap";
import { ContributionWaterfall } from "@/features/analysis/ContributionWaterfall";
import { RoiBubbleChart } from "@/features/analysis/RoiBubbleChart";
import { auth } from "@/lib/firebase";

export default function AnalysisPage() {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUserId(user.uid);
      } else {
        setUserId(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-500">
        ユーザー認証を確認中...
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-slate-600">分析データを表示するにはログインが必要です。</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto space-y-12 py-8">
      {/* ページヘッダー */}
      <header className="px-2">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">分析ダッシュボード</h1>
        <p className="text-slate-500 mt-1 text-sm">
          最新の学習モデルに基づき、各施策の寄与度と効率性を可視化します。
        </p>
      </header>

      <div className="space-y-16">
        

        {/* 2. 成果要因分解 (Waterfall Chart) */}
        <section className="space-y-4">
          <div className="px-2">
            <h2 className="text-lg font-bold text-slate-800">成果要因分解</h2>
            <p className="text-sm text-slate-500">直近1ヶ月における売上の構成要素を分析</p>
          </div>
          <ContributionWaterfall userId={userId} />
        </section>

        {/* 3. 施策別 ROI比較 (Bubble Chart) */}
        <section className="space-y-4">
          <div className="px-2">
            <h2 className="text-lg font-bold text-slate-800">施策別 ROI・効率比較 </h2>
            <p className="text-sm text-slate-500">各施策の投資対効果（ROAS）と獲得コスト効率の相関</p>
          </div>
          <RoiBubbleChart userId={userId} />
        </section>

      </div>
    </div>
  );
}