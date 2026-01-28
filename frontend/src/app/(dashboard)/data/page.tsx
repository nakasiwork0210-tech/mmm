"use client";

import React, { useRef, useEffect } from "react";
import { useMmmStore } from "@/store/useMmmStore";
import { auth } from "@/lib/firebase";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { 
  Upload, RefreshCw, Database, Loader2 
} from "lucide-react";
import { cn } from "@/lib/utils"; // パスはプロジェクトの構造に合わせて調整してください

export default function DataManagementPage() {
  const { 
    channels, history, modelStatus, isLoading,
    fetchInitialData, processFileUpload 
  } = useMmmStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const user = auth.currentUser;
    if (file && user) {
      try {
        await processFileUpload(file);
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    }
  };

  const isTraining = modelStatus === 'training';

  if (isLoading && channels.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-slate-500">
        <Loader2 className="h-10 w-10 animate-spin mb-4 text-blue-500" />
        <p className="font-medium">最新の分析設定を読み込み中...</p>
      </div>
    );
  }

  return (
    // 分析画面と同じ max-w-[1200px] と余白設定を適用
    <div className="max-w-[1200px] mx-auto space-y-12 py-8">
      
      {/* ページヘッダー：分析画面とデザインを統一 */}
      <header className="px-2 flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">データ管理</h1>
          <p className="text-slate-500 mt-1 text-sm">
            CastMixへのデータ投入とモデルの更新を行います。
          </p>
        </div>
        
        {/* アクションボタン：ヘッダーの右側に配置 */}
        <Button 
          size="sm" 
          disabled={isTraining || isLoading}
          onClick={() => fileInputRef.current?.click()}
          className={`${isTraining ? "bg-slate-400" : "bg-blue-600 hover:bg-blue-700"} px-6 shadow-sm`}
        >
          {isTraining ? (
            <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> 計算中...</>
          ) : (
            <><RefreshCw className="mr-2 h-4 w-4" /> 再学習を開始</>
          )}
        </Button>
      </header>

      <div className="space-y-16">
        {/* セクション 1: データ投入 */}
        <section className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            
            {/* アップロードエリア */}
            <Card 
              className={`md:col-span-1 border-dashed border-2 flex flex-col items-center justify-center p-10 cursor-pointer transition-colors ${isTraining ? 'bg-slate-50 opacity-60' : 'hover:border-blue-400 bg-white'}`} 
              onClick={() => !isTraining && fileInputRef.current?.click()}
            >
              <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileSelect} accept=".csv" />
              <div className="p-3 bg-slate-50 rounded-full border border-slate-100">
                {isTraining ? (
                  <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
                ) : (
                  <Upload className="h-6 w-6 text-blue-500" />
                )}
              </div>
              <p className="mt-4 font-bold text-slate-800 text-sm">月次CSVを投入</p>
              <p className="text-[11px] text-slate-400 mt-2 text-center leading-relaxed">
                前回の学習結果を引き継ぎ<br />増分データを解析します
              </p>
            </Card>

            {/* 取込履歴：カードの装飾を分析画面のスタイルに合わせる */}
            <Card className="md:col-span-2 border border-slate-200 shadow-sm overflow-hidden bg-white rounded-xl">
              <CardHeader className="bg-slate-50/50 border-b py-4">
                <CardTitle className="text-sm font-bold flex items-center gap-2 text-slate-700">
                  <Database className="h-4 w-4 text-slate-400" /> 取込履歴
                </CardTitle>
              </CardHeader>
              <Table>
                <TableHeader className="bg-slate-50/30">
                  <TableRow>
                    <TableHead className="pl-6 text-xs uppercase tracking-wider">ファイル名</TableHead>
                    <TableHead className="text-xs uppercase tracking-wider">ステータス</TableHead>
                    <TableHead className="text-right pr-6 text-xs uppercase tracking-wider">取込日時</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center py-12 text-slate-400 text-sm">
                        取込履歴はありません。
                      </TableCell>
                    </TableRow>
                  ) : (
                    history.map((h) => (
                      <TableRow key={h.id} className="hover:bg-slate-50/50 transition-colors">
                        <TableCell className="pl-6 font-medium text-slate-700 text-sm">{h.fileName}</TableCell>
                        <TableCell>
                          <Badge 
                            variant={h.status === '検証失敗' ? 'destructive' : 'secondary'}
                            className={cn(
                              "text-[10px] font-bold px-2 py-0.5",
                              h.status === '再学習中' ? 'animate-pulse bg-blue-50 text-blue-600 border-blue-100' : 'bg-slate-100 text-slate-600 border-transparent'
                            )}
                          >
                            {h.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right pr-6 text-[11px] text-slate-400 font-mono">
                          {h.createdAt}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </div>
        </section>
      </div>
    </div>
  );
}