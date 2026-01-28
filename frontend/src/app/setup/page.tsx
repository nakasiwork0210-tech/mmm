"use client";

import React, { useState } from "react";
import Image from "next/image"; // ロゴ表示用のインポート
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { 
  Plus, Trash2, Database, Settings2, Save, 
  ChevronRight, BarChart3, Upload, ArrowLeft, Globe, Search, Filter,
  X, CheckCircle2, Info, AlertCircle, Clock, JapaneseYen, Layers
} from "lucide-react";
import { auth, db } from "@/lib/firebase";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { cn } from "@/lib/utils";

// --- 型定義 ---
interface MediaMapping {
  id: string;
  name: string;
  spend: string;
  volume: string;
  priorRoi: number;
  confidence: "high" | "medium" | "low";
  adstock: "geometric" | "binomial";
}

interface OrganicMapping {
  id: string;
  name: string;
  volume: string;
  confidence: "high" | "medium" | "low";
  adstock: "geometric" | "binomial";
}

type SelectionTarget = {
  type: 'media' | 'organic' | 'kpi' | 'time';
  id?: string;
  field?: 'spend' | 'volume';
} | null;

export default function SetupPage() {
  const [step, setStep] = useState(1);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [activeTarget, setActiveTarget] = useState<SelectionTarget>(null);
  const [showErrors, setShowErrors] = useState(false);

  const [mapping, setMapping] = useState({
    time: "",
    kpi: "",
    revenuePerKpi: 1,
    media: [] as MediaMapping[],
    organic: [] as OrganicMapping[],
    controls: [] as string[]
  });
  const [file, setFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFile(file);

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;
      const headers = content.split(/\r?\n/)[0].split(',').map(h => h.trim().replace(/^["']|["']$/g, ''));
      setCsvHeaders(headers);
    };
    reader.readAsText(file);
  };

  const handleStartSampling = async () => {
    if (!file) return;
    const user = auth.currentUser;
    if (!user) {
      alert("セッションが切れました。再度ログインしてください。");
      return;
    }

    setIsLoading(true);
    
    try {
      const orgRef = doc(db, "organizations", user.uid);
      
      await setDoc(orgRef, {
        setupCompleted: true,
        updatedAt: serverTimestamp(),
        mmmConfig: {
          timeColumn: mapping.time,
          kpiColumn: mapping.kpi,
          revenuePerKpi: mapping.revenuePerKpi,
          media: mapping.media,
          organic: mapping.organic,
          controls: mapping.controls,
        }
      }, { merge: true });

      const formData = new FormData();
      formData.append("file", file);
      formData.append("mapping", JSON.stringify(mapping));
      formData.append("user_id", user.uid); 

      const response = await fetch("http://127.0.0.1:8000/api/v1/model/train", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("計算サーバーへの送信に失敗しました");
      await response.json();
      
      alert("サンプリングを開始しました。バックグラウンドで計算を実行します。");
    } catch (error) {
      console.error("Error:", error);
      alert("エラーが発生しました。設定は保存されましたが、計算の開始に失敗しました。");
    } finally {
      setIsLoading(false);
    }
  };

  const validateStep1 = () => {
    const hasTime = !!mapping.time;
    const hasKpi = !!mapping.kpi;
    const mediaValid = mapping.media.length > 0 && mapping.media.every(m => m.name && m.spend && m.volume);
    const organicValid = mapping.organic.every(o => o.name && o.volume);
    const hasControls = mapping.controls.length > 0;
    return hasTime && hasKpi && mediaValid && organicValid && hasControls;
  };

  const handleNextStep = () => {
    if (validateStep1()) {
      setShowErrors(false);
      setStep(2);
    } else {
      setShowErrors(true);
    }
  };

  const openSelection = (target: SelectionTarget) => {
    setActiveTarget(target);
    setIsPanelOpen(true);
  };

  const handleSelectHeader = (header: string) => {
    if (!activeTarget) return;
    const { type, id, field } = activeTarget;
    setMapping(prev => {
      if (type === 'time') return { ...prev, time: header };
      if (type === 'kpi') return { ...prev, kpi: header };
      if (type === 'media' && id && field) {
        return { ...prev, media: prev.media.map(m => m.id === id ? { ...m, [field]: header } : m) };
      }
      if (type === 'organic' && id) {
        return { ...prev, organic: prev.organic.map(o => o.id === id ? { ...o, volume: header } : o) };
      }
      return prev;
    });
    setIsPanelOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-slate-50 overflow-hidden">
      <div className={cn("flex-1 p-8 space-y-8 transition-all duration-500 ease-in-out pb-24", isPanelOpen ? "mr-[350px]" : "mr-0")}>
        
        {/* ロゴを含むページヘッダー */}
        <header className="max-w-5xl mx-auto border-b pb-6 space-y-6">
          <div className="flex items-center justify-start">
            <Image 
              src="/logo.png" 
              alt="CastMix Logo" 
              width={250} 
              height={40} 
              className="h-auto w-auto"
              priority
            />
          </div>
          <div className="space-y-1">
            <h1 className="text-3xl font-bold text-slate-900">CastMix Setup</h1>
            <p className="text-slate-500">データの役割を定義し、AdstockやPriorを詳細に設定します。</p>
          </div>
        </header>

        <div className="max-w-5xl mx-auto">
          {csvHeaders.length === 0 ? (
            <Card className="border-dashed border-2 border-slate-200 bg-white p-24 text-center cursor-pointer" onClick={() => document.getElementById('csv-upload')?.click()}>
              <Upload className="h-16 w-16 text-slate-300 mx-auto mb-4" />
              <p className="text-xl font-semibold text-slate-800">学習データをアップロード</p>
              <Input type="file" className="hidden" id="csv-upload" onChange={handleFileUpload} accept=".csv" />
            </Card>
          ) : step === 1 ? (
            /* STEP 1: マッピング設定 */
            <div className="space-y-8 animate-in slide-in-from-bottom-6 duration-500">
              {showErrors && (
                <div className="bg-red-50 border border-red-200 p-4 rounded-xl flex items-center gap-3 text-red-600 font-semibold">
                  <AlertCircle className="h-5 w-5" /> 入力が不完全です。赤枠の箇所をすべて埋めてください。
                </div>
              )}
              <Card className="border-none shadow-xl bg-white p-8 space-y-12">
                <header className="flex justify-between items-center border-b pb-6">
                  <h2 className="font-bold text-2xl text-slate-900 flex items-center gap-3">
                    <Database className="h-6 w-6 text-blue-500" /> ステップ 1: データの役割定義
                  </h2>
                  <Button 
                    variant="ghost" 
                    onClick={() => {
                      setCsvHeaders([]);
                      setFile(null);
                    }} 
                    className="font-semibold text-slate-400 hover:text-slate-600 underline underline-offset-4"
                  >
                    リセット
                  </Button>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-3 border-l-4 border-slate-900 pl-6">
                    <h3 className="text-xs font-semibold text-slate-400 flex items-center gap-2"><Clock className="h-3 w-3" /> 時間軸</h3>
                    <div onClick={() => openSelection({ type: 'time' })} className={cn("h-14 rounded-xl border-2 flex items-center px-4 cursor-pointer font-semibold transition-all", showErrors && !mapping.time ? "border-red-500 bg-red-50" : mapping.time ? "border-slate-900 bg-slate-50" : "border-dashed border-slate-200 text-slate-300")}>{mapping.time || "日付カラムを選択"}</div>
                  </div>
                  <div className="space-y-3 border-l-4 border-blue-600 pl-6">
                    <h3 className="text-xs font-semibold text-slate-400 flex items-center gap-2"><JapaneseYen className="h-3 w-3" /> KPI設定</h3>
                    <div className="flex gap-2">
                      <div onClick={() => openSelection({ type: 'kpi' })} className={cn("flex-[2] h-14 rounded-xl border-2 flex items-center px-4 cursor-pointer font-semibold transition-all", showErrors && !mapping.kpi ? "border-red-500 bg-red-50" : mapping.kpi ? "border-blue-600 bg-blue-50 text-blue-700" : "border-dashed border-slate-200 text-slate-300")}>{mapping.kpi || "KPIを選択"}</div>
                      <div className="flex-1 h-14 bg-slate-50 border rounded-xl flex items-center px-3 gap-1">
                        <Input type="number" value={mapping.revenuePerKpi} onChange={(e) => setMapping({...mapping, revenuePerKpi: Number(e.target.value)})} className="border-none bg-transparent font-bold text-right shadow-none focus-visible:ring-0" />
                        <span className="text-xs font-semibold text-slate-400">円</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 有料メディア設定 */}
                <div className="space-y-4 border-l-4 border-emerald-600 pl-6">
                  <div className="flex justify-between items-end border-b pb-2">
                    <h3 className="font-bold text-xs text-emerald-600 flex items-center gap-2"><Globe className="h-4 w-4" /> 有料広告 (Paid Media)</h3>
                    <Button onClick={() => setMapping(p => ({...p, media: [...p.media, {id: crypto.randomUUID(), name: "", spend: "", volume: "", priorRoi: 1.5, confidence: "medium", adstock: "geometric"}]}))} variant="outline" size="sm" className="font-semibold border-emerald-100 bg-emerald-50 text-emerald-700">+ 追加</Button>
                  </div>
                  <Table>
                    <TableBody>{mapping.media.map((m) => (
                      <TableRow key={m.id} className="h-16">
                        <TableCell className="w-1/3"><Input value={m.name} onChange={(e) => setMapping(p => ({...p, media: p.media.map(i => i.id === m.id ? {...i, name: e.target.value} : i)}))} className={cn("font-semibold", showErrors && !m.name && "border-red-500 bg-red-50")} placeholder="媒体名" /></TableCell>
                        <TableCell><div onClick={() => openSelection({ type: 'media', id: m.id, field: 'spend' })} className={cn("p-2 rounded-xl border-2 text-center cursor-pointer text-xs font-bold", showErrors && !m.spend ? "border-red-500 bg-red-50 text-red-500" : m.spend ? "bg-emerald-50 border-emerald-500 text-emerald-700" : "bg-white border-slate-100 text-slate-300")}>{m.spend || "コスト"}</div></TableCell>
                        <TableCell><div onClick={() => openSelection({ type: 'media', id: m.id, field: 'volume' })} className={cn("p-2 rounded-xl border-2 text-center cursor-pointer text-xs font-bold", showErrors && !m.volume ? "border-red-500 bg-red-50 text-red-500" : m.volume ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-100 text-slate-300")}>{m.volume || "量"}</div></TableCell>
                        <TableCell><Button onClick={() => setMapping(p => ({...p, media: p.media.filter(i => i.id !== m.id)}))} variant="ghost" size="icon" className="text-slate-300 hover:text-red-500"><Trash2 className="h-4 w-4" /></Button></TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </div>

                {/* オーガニックメディア設定 */}
                <div className="space-y-4 border-l-4 border-orange-500 pl-6">
                  <div className="flex justify-between items-end border-b pb-2">
                    <h3 className="font-bold text-xs text-orange-500 flex items-center gap-2"><Search className="h-4 w-4" /> オーガニックメディア</h3>
                    <Button onClick={() => setMapping(p => ({...p, organic: [...p.organic, {id: crypto.randomUUID(), name: "", volume: "", confidence: "medium", adstock: "geometric"}]}))} variant="outline" size="sm" className="font-semibold border-orange-100 bg-orange-50 text-orange-700">+ 追加</Button>
                  </div>
                  <Table>
                    <TableBody>{mapping.organic.map((o) => (
                      <TableRow key={o.id} className="h-16">
                        <TableCell className="w-1/2"><Input value={o.name} onChange={(e) => setMapping(p => ({...p, organic: p.organic.map(i => i.id === o.id ? {...i, name: e.target.value} : i)}))} className={cn("font-semibold", showErrors && !o.name && "border-red-500 bg-red-50")} placeholder="施策名" /></TableCell>
                        <TableCell><div onClick={() => openSelection({ type: 'organic', id: o.id })} className={cn("p-2 rounded-xl border-2 text-center cursor-pointer text-xs font-bold", showErrors && !o.volume ? "border-red-500 bg-red-50 text-red-500" : o.volume ? "bg-orange-50 border-orange-500 text-orange-700" : "bg-white border-slate-100 text-slate-300")}>{o.volume || "量"}</div></TableCell>
                        <TableCell><Button onClick={() => setMapping(p => ({...p, organic: p.organic.filter(i => i.id !== o.id)}))} variant="ghost" size="icon" className="text-slate-300 hover:text-red-500"><Trash2 className="h-4 w-4" /></Button></TableCell>
                      </TableRow>
                    ))}</TableBody>
                  </Table>
                </div>

                {/* 外部要因設定 */}
                <div className="space-y-4 border-l-4 border-slate-400 pl-6">
                  <h3 className="font-bold text-xs text-slate-400 flex items-center gap-2"><Filter className="h-4 w-4" /> コントロール変数</h3>
                  <div className={cn("flex flex-wrap gap-2 p-4 rounded-xl border-2 transition-all", showErrors && mapping.controls.length === 0 ? "border-red-500 bg-red-50" : "border-slate-50")}>
                    {csvHeaders.map(h => (
                      <Button key={h} variant={mapping.controls.includes(h) ? "default" : "outline"} size="sm" onClick={() => {
                        const newC = mapping.controls.includes(h) ? mapping.controls.filter(c => c !== h) : [...mapping.controls, h];
                        setMapping({...mapping, controls: newC});
                      }} className={cn("text-xs px-3 font-semibold", mapping.controls.includes(h) ? "bg-slate-900 text-white" : "text-slate-400 border-slate-200")}>{h}</Button>
                    ))}
                  </div>
                </div>

                <Button className="w-full text-white bg-slate-900 hover:bg-slate-800 h-16 text-xl font-bold rounded-2xl shadow-lg transition-all" onClick={handleNextStep}>次へ進む<ChevronRight className="ml-2 h-6 w-6" /></Button>
              </Card>
            </div>
          ) : (
            /* STEP 2: パラメータ・Adstock設定 */
            <div className="animate-in slide-in-from-right-10 duration-500 space-y-8">
              <Card className="border-none shadow-xl bg-white p-8 space-y-12">
                <header className="flex justify-between items-center border-b pb-6">
                  <h2 className="font-bold text-2xl text-slate-900 flex items-center gap-3"><Settings2 className="h-6 w-6 text-blue-500" /> ステップ 2: ROIとAdstockの設定</h2>
                  <Button variant="ghost" onClick={() => setStep(1)} className="font-semibold text-slate-400 hover:text-slate-600 underline underline-offset-4">戻る</Button>
                </header>

                <div className="space-y-6">
                  <h3 className="text-lg font-bold text-emerald-600 border-l-4 border-emerald-500 pl-4">有料広告</h3>
                  <div className="space-y-4">
                    {mapping.media.map((m, i) => (
                      <div key={m.id} className="flex flex-col gap-4 p-6 rounded-2xl border border-slate-100 bg-white hover:border-emerald-200 transition-all">
                        <div className="flex items-center justify-between">
                          <div className="font-bold text-lg text-slate-800">{m.name}</div>
                          <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                            {['high', 'medium', 'low'].map((opt) => (
                              <button key={opt} onClick={() => { const nm = [...mapping.media]; nm[i].confidence = opt as any; setMapping({...mapping, media: nm}); }} className={cn("px-4 py-1.5 rounded-lg text-xs font-semibold transition-all", m.confidence === opt ? "bg-white text-blue-600 shadow-sm" : "text-slate-400")}> {opt === 'high' ? '高' : opt === 'low' ? '低' : '中'} </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex gap-4">
                          <div className="flex-1 flex items-center justify-end gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
                            <span className="text-xs font-semibold text-slate-400">想定ROI</span>
                            <Input type="number" step="0.1" value={m.priorRoi} className="w-16 text-right font-bold text-2xl border-none bg-transparent shadow-none focus-visible:ring-0" onChange={(e) => { const nm = [...mapping.media]; nm[i].priorRoi = Number(e.target.value); setMapping({...mapping, media: nm}); }} />
                          </div>
                          <div className="flex-[1.5] flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-100 px-6">
                            <span className="text-xs font-semibold text-slate-400 flex items-center gap-2"><Layers className="h-3 w-3" /> Adstock</span>
                            <div className="flex gap-2">
                              {['geometric', 'binomial'].map((type) => (
                                <button key={type} onClick={() => { const nm = [...mapping.media]; nm[i].adstock = type as any; setMapping({...mapping, media: nm}); }} className={cn("px-6 py-2 rounded-lg text-xs font-semibold transition-all border", m.adstock === type ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-400 border-slate-200")}>{type}</button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {mapping.organic.length > 0 && (
                  <div className="space-y-6">
                    <h3 className="text-lg font-bold text-orange-600 border-l-4 border-orange-500 pl-4">オーガニック</h3>
                    <div className="space-y-4">
                      {mapping.organic.map((o, i) => (
                        <div key={o.id} className="flex items-center justify-between gap-6 p-6 rounded-2xl border border-slate-100 bg-white">
                          <div className="w-1/4 font-bold text-lg text-slate-800">{o.name}</div>
                          <div className="flex-1 flex items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-100 px-8">
                            <span className="text-xs font-semibold text-slate-400 flex items-center gap-2"><Layers className="h-3 w-3" /> Adstock設定</span>
                            <div className="flex gap-2">
                              {['geometric', 'binomial'].map((type) => (
                                <button key={type} onClick={() => { const no = [...mapping.organic]; no[i].adstock = type as any; setMapping({...mapping, organic: no}); }} className={cn("px-8 py-2 rounded-lg text-xs font-semibold transition-all border", o.adstock === type ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-400 border-slate-200")}>{type}</button>
                              ))}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <Button 
                  className="w-full bg-slate-900 hover:bg-black h-20 text-xl font-bold rounded-2xl shadow-xl transition-all text-white mt-8"
                  onClick={handleStartSampling}
                  disabled={isLoading}
                >
                  {isLoading ? "処理中..." : "モデル構築を開始する"}
                </Button>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* 右側サイドパネル */}
      <div className={cn("fixed top-0 right-0 h-full w-[350px] bg-white border-l shadow-2xl transition-transform duration-500 ease-out z-50 flex flex-col", isPanelOpen ? "translate-x-0" : "translate-x-full")}>
        <div className="p-8 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-blue-400">データ選択</p>
            <h2 className="font-bold text-xl">カラムを指定</h2>
          </div>
          <button onClick={() => setIsPanelOpen(false)} className="bg-white/10 p-2 rounded-full hover:bg-white/20 transition-all"> <X className="h-6 w-6" /> </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-3 bg-white">
          {csvHeaders.map((header) => {
            const isUsed = mapping.time === header || mapping.kpi === header || mapping.media.some(m => m.spend === header || m.volume === header) || mapping.organic.some(o => o.volume === header) || mapping.controls.includes(header);
            return (
              <div key={header} onClick={() => handleSelectHeader(header)} className={cn("group relative p-4 rounded-xl cursor-pointer transition-all border", isUsed ? "bg-blue-50 border-blue-200 text-blue-700" : "bg-white border-slate-100 hover:border-blue-100 text-slate-600")}>
                <span className="font-semibold text-sm block pr-6">{header}</span>
                {isUsed && <CheckCircle2 className="absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-blue-500" />}
              </div>
            );
          })}
        </div>
      </div>
      {isPanelOpen && <div onClick={() => setIsPanelOpen(false)} className="fixed inset-0 bg-slate-900/20 backdrop-blur-sm z-40" />}
    </div>
  );
}