"use client";

import React, { useEffect } from "react";
import { useMmmStore } from "@/store/useMmmStore";
import { auth } from "@/lib/firebase";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  Download, PlayCircle, Coins, Loader2, AlertCircle 
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function SimulatorPage() {
  const { 
    channels, isLoading, fetchInitialData, initSubscription,
    updateBudget, runOptimization, isOptimized, totalBudget,
    targetTotalBudget, summary, modelStatus
  } = useMmmStore();

  useEffect(() => {
    fetchInitialData();
    const unsub = initSubscription();
    return () => unsub();
  }, [fetchInitialData, initSubscription]);

  const handleRunOptimization = () => {
    const user = auth.currentUser;
    if (!user) {
      alert("セッションが切れました。ログインし直してください。");
      return;
    }
    runOptimization();
  };

  const downloadCSV = () => {
    const header = "項目,最適化前,最適化後,差分,変化率(%)\n";
    const channelRows = channels.map(c => {
      const before = c.beforeBudget || 0;
      const after = c.afterBudget || 0;
      const diff = after - before;
      const rate = before > 0 ? ((after / before) * 100).toFixed(2) : "新規";
      return `${c.name}(予算),${before},${after},${diff},${rate}%`;
    }).join("\n");

    const summaryDivider = "\n--- 全体サマリー ---,,,,\n";
    const totalBefore = totalBudget || 0;
    const totalAfter = targetTotalBudget || 0;
    const totalDiff = totalAfter - totalBefore;
    const totalRate = totalBefore > 0 ? ((totalAfter / totalBefore - 1) * 100).toFixed(2) : "0.00";
    const totalBudgetRow = `合計予算,${totalBefore},${totalAfter},${totalDiff},${totalRate}%`;
    
    const cvBefore = summary?.totalInitialResponse || 0;
    const cvAfter = summary?.totalOptimizedResponse || 0;
    const cvDiff = cvAfter - cvBefore;
    const cvLift = cvBefore > 0 ? ((cvAfter / cvBefore - 1) * 100).toFixed(2) : "0.00";
    const totalCvRow = `推計成果(CV)合計,${cvBefore.toFixed(2)},${cvAfter.toFixed(2)},${cvDiff.toFixed(2)},${cvLift}%`;

    const fullContent = header + channelRows + summaryDivider + totalBudgetRow + "\n" + totalCvRow;
    const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
    const blob = new Blob([bom, fullContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    link.href = url;
    link.download = `FutureCast_Simulation_${dateStr}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (isLoading && channels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-slate-500">
        <Loader2 className="h-10 w-10 animate-spin mb-4 text-blue-600" />
        <p className="font-medium">最新の分析モデルを同期中...</p>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto space-y-12 py-8">
      
      {/* ページヘッダー：統一されたデザイン */}
      <header className="px-2 flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">予算シミュレーター</h1>
          <p className="text-slate-500 mt-1 text-sm">
            現在の予算を入力し、AIによる最適配分を算出します。
          </p>
        </div>
        
        <Button 
          size="sm" 
          onClick={handleRunOptimization} 
          disabled={modelStatus === 'training' || isLoading}
          className="bg-blue-600 hover:bg-blue-700 px-6 shadow-sm transition-all"
        >
          {isLoading ? (
            <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> 計算中...</>
          ) : (
            <><PlayCircle className="mr-2 h-4 w-4" /> 最適化を実行</>
          )}
        </Button>
      </header>

      <div className="space-y-16">
        
        {/* セクション 1: 予算入力 */}
        <section className="space-y-4">
          <div className="px-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Coins className="h-4 w-4 text-slate-400" />
              <h2 className="text-lg font-bold text-slate-800">予算設定 (単位: 万円)</h2>
            </div>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {channels.map((c) => (
              <div key={c.id} className="group flex flex-col p-5 bg-white border border-slate-200 rounded-xl shadow-sm hover:border-blue-400 transition-all">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2 truncate">
                  {c.name}
                </label>
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 group-hover:border-blue-100 pb-1">
                  <Input
                    type="number"
                    min="0"
                    value={(c.draftBudget || 0) === 0 ? "" : Math.round(c.draftBudget / 10000)}
                    onChange={(e) => updateBudget(c.id, Number(e.target.value) * 10000)}
                    className="text-xl font-bold border-none p-0 h-8 shadow-none focus-visible:ring-0 bg-transparent text-slate-900"
                  />
                  <span className="text-xs font-bold text-slate-300">万円</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* セクション 2: 最適化結果 */}
        {isOptimized && !isLoading && (
          <section className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="px-2">
              <h2 className="text-lg font-bold text-slate-800">最適化シミュレーション結果</h2>
            </div>

            <Card className="border border-slate-200 shadow-sm overflow-hidden bg-white rounded-xl">
              <Table>
                <TableHeader className="bg-slate-50/50">
                  <TableRow>
                    <TableHead className="pl-6 font-bold text-slate-600 text-xs uppercase tracking-wider">媒体名</TableHead>
                    <TableHead className="text-right font-bold text-slate-600 text-xs uppercase tracking-wider">現在の予算</TableHead>
                    <TableHead className="text-right font-bold text-blue-600 text-xs uppercase tracking-wider">AI推奨予算</TableHead>
                    <TableHead className="text-right pr-6 font-bold text-slate-600 text-xs uppercase tracking-wider">差分</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {channels.map((c) => {
                    const diff = (c.afterBudget || 0) - (c.beforeBudget || 0);
                    return (
                      <TableRow key={c.id} className="hover:bg-slate-50/30 transition-colors">
                        <TableCell className="pl-6 font-medium text-slate-700 text-sm">{c.name}</TableCell>
                        <TableCell className="text-right text-slate-500 text-sm font-mono">
                          ¥{(c.beforeBudget || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right font-bold text-blue-600 text-sm font-mono">
                          ¥{(c.afterBudget || 0).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right pr-6 text-sm font-mono">
                          <span className={diff >= 0 ? "text-orange-600" : "text-emerald-600"}>
                            {diff >= 0 ? "+" : ""}{diff.toLocaleString()}
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}

                  {/* 合計予算行 */}
                  <TableRow className="bg-slate-50/50 font-bold border-t-2">
                    <TableCell className="pl-6 text-slate-800 text-sm">合計予算</TableCell>
                    <TableCell className="text-right text-slate-800 text-sm font-mono">
                      ¥{(totalBudget || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right text-blue-700 text-sm font-mono">
                      ¥{(targetTotalBudget || 0).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right pr-6 text-slate-400 text-xs font-mono">
                      {targetTotalBudget && totalBudget ? 
                        (((targetTotalBudget / totalBudget) - 1) * 100).toFixed(2) : 0}%
                    </TableCell>
                  </TableRow>

                  {/* 推計成果行 */}
                  <TableRow className="bg-blue-50/30 font-bold border-t">
                    <TableCell className="pl-6 text-blue-900 text-sm">推計成果 (CV)</TableCell>
                    <TableCell className="text-right text-slate-500 text-sm font-mono">
                      {summary?.totalInitialResponse?.toLocaleString() || "0"} CV
                    </TableCell>
                    <TableCell className="text-right text-blue-700 text-sm font-mono text-base">
                      {summary?.totalOptimizedResponse?.toLocaleString() || "0"} CV
                    </TableCell>
                    <TableCell className="text-right pr-6">
                      <span className="text-emerald-600 text-base">
                        +{summary?.totalLiftPercent?.toFixed(1) || "0.0"}%
                      </span>
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>

              <div className="p-4 border-t bg-slate-50/30 flex justify-end">
                <Button variant="ghost" size="xs" onClick={downloadCSV} className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">
                  <Download className="mr-2 h-3 w-3" /> Export CSV
                </Button>
              </div>
            </Card>
          </section>
        )}
      </div>
    </div>
  );
}