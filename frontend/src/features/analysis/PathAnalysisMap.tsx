"use client";

import React from "react";
import { useMmmStore } from "@/store/useMmmStore";
import { ArrowRight, Info } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

export const PathAnalysisMap = () => {
  // 1. ストアから最新のチャネル情報を取得
  const { channels } = useMmmStore();

  // 2. データをステージごとにグループ化
  // ストアの '刺激' | '反応' | '成果' をマップの列に変換
  const stages = [
    { key: '刺激', label: '刺激 (Stimulus)' },
    { key: '反応', label: '反応 (Reaction)' },
    { key: '成果', label: '成果 (Outcome)' }
  ];

  // 各ステージに属するチャネルを抽出
  const getChannelsByStage = (stageName: string) => {
    return channels.filter(c => c.stage === stageName);
  };

  // 寄与度(impact)に応じた色の強度を計算する関数
  const getIntensityClass = (impact: number) => {
    if (impact > 3000) return 'bg-blue-600 text-white border-blue-700 shadow-md';
    if (impact > 1000) return 'bg-blue-400 text-white border-blue-500';
    if (impact > 0) return 'bg-blue-50 text-blue-700 border-blue-200';
    return 'bg-slate-50 text-slate-400 border-slate-200';
  };

  return (
    <div className="bg-slate-50 p-8 rounded-xl border border-slate-200 overflow-x-auto">
      <div className="flex justify-between items-stretch min-w-[800px] gap-2">
        
        <TooltipProvider>
          {stages.map((stage, idx) => (
            <React.Fragment key={stage.key}>
              {/* ステージカラム */}
              <div className="flex flex-col gap-4 w-56">
                <div className="text-center py-2 bg-slate-800 text-white text-[10px] font-black rounded-t-lg uppercase tracking-[0.2em]">
                  {stage.label}
                </div>
                
                <div className="bg-white/50 backdrop-blur-sm border-x border-b rounded-b-lg p-4 space-y-3 min-h-[350px] shadow-inner flex flex-col">
                  {getChannelsByStage(stage.key).length > 0 ? (
                    getChannelsByStage(stage.key).map((channel) => (
                      <Tooltip key={channel.id}>
                        <TooltipTrigger asChild>
                          <div className={`
                            p-3 text-[11px] border rounded-lg text-center transition-all cursor-pointer relative group
                            ${getIntensityClass(channel.impact)}
                            hover:scale-105 hover:z-10
                          `}>
                            <div className="font-bold">{channel.name}</div>
                            <div className="text-[9px] opacity-80 mt-1 font-mono">
                              Impact: {Math.round(channel.impact).toLocaleString()}
                            </div>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          <p className="text-xs font-bold">{channel.name}</p>
                          <p className="text-[10px]">元カラム: {channel.columnName}</p>
                          <p className="text-[10px] text-blue-500 font-bold">推定貢献: {channel.impact.toFixed(1)}</p>
                        </TooltipContent>
                      </Tooltip>
                    ))
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-[10px] text-slate-300 italic">
                      設定なし
                    </div>
                  )}
                </div>
              </div>

              {/* ステージ間の矢印 */}
              {idx < stages.length - 1 && (
                <div className="flex flex-col justify-center items-center px-2">
                  <div className="h-[2px] w-8 bg-slate-300 relative">
                    <ArrowRight className="absolute -right-2 -top-[11px] text-slate-300 w-6 h-6" />
                  </div>
                </div>
              )}
            </React.Fragment>
          ))}
        </TooltipProvider>

      </div>
      
      <div className="mt-6 flex items-center gap-4 justify-center text-[10px] text-slate-500 font-medium">
        <div className="flex items-center gap-1"><span className="w-3 h-3 bg-blue-600 rounded"></span> 高貢献</div>
        <div className="flex items-center gap-1"><span className="w-3 h-3 bg-blue-400 rounded"></span> 中貢献</div>
        <div className="flex items-center gap-1"><span className="w-3 h-3 bg-blue-50 border border-blue-200 rounded"></span> 低貢献/未学習</div>
      </div>
    </div>
  );
};