"use client";

import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { getLatestAnalysisData } from './analysisApi';

export const RoiBubbleChart = ({ userId }: { userId: string }) => {
  const [chartData, setChartData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      const summary = await getLatestAnalysisData(userId);
      if (summary?.channels) {
        // [コスト比率(CPA), 売上貢献(Impact), 投資額(Spend), 媒体名(Name), ROAS(ROI)]
        const formatted = summary.channels
          .filter((c: any) => c.spend > 0)
          .map((c: any) => [
            c.cpa,    // X軸: 1円あたりの獲得コスト
            c.impact, // Y軸: 売上貢献額
            c.spend,  // サイズ: 投資額
            c.name,   // ラベル
            c.roi     // ツールチップ用: ROAS
          ]);
        setChartData(formatted);
      }
      setLoading(false);
    }
    fetchData();
  }, [userId]);

  if (loading) return <div className="p-4 text-slate-500 text-center">分析データを抽出中...</div>;
  if (!chartData.length) return <div className="p-4 text-slate-500 text-center">広告投資データがありません</div>;

  const option = {
    title: { 
      text: '施策別 ROI・効率比較', 
      left: 'center',
      textStyle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' }
    },
    grid: {
      top: '15%',
      right: '12%', // 右軸ラベル用のスペース
      left: '8%',
      bottom: '15%',
      containLabel: true
    },
    tooltip: {
      trigger: 'item',
      padding: 12,
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderWidth: 1,
      borderColor: '#e2e8f0',
      formatter: (p: any) => `
        <div style="border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-bottom: 8px; font-weight: bold; color: #1e293b">
          ${p.data[3]}
        </div>
        <div style="display: flex; justify-content: space-between; gap: 20px; font-size: 13px;">
          <span style="color: #64748b text-align: left;">ROAS (売上倍率):</span>
          <span style="font-weight: bold; color: #3b82f6">${p.data[4].toFixed(2)}倍</span>
        </div>
        <div style="display: flex; justify-content: space-between; gap: 20px; font-size: 13px;">
          <span style="color: #64748b text-align: left;">獲得コスト比率:</span>
          <span style="font-weight: bold;">${(p.data[0] * 100).toFixed(1)}%</span>
        </div>
        <div style="display: flex; justify-content: space-between; gap: 20px; font-size: 13px; margin-top: 4px;">
          <span style="color: #64748b text-align: left;">売上貢献額:</span>
          <span style="font-weight: bold;">¥${Math.round(p.data[1]).toLocaleString()}</span>
        </div>
        <div style="display: flex; justify-content: space-between; gap: 20px; font-size: 13px;">
          <span style="color: #64748b text-align: left;">広告投資額:</span>
          <span style="font-weight: bold;">¥${Math.round(p.data[2]).toLocaleString()}</span>
        </div>
      `
    },
    xAxis: { 
      name: '獲得コスト比率', 
      nameLocation: 'middle',
      nameGap: 40,
      type: 'value', 
      inverse: true, // 左に行くほど（コスト比率が低いほど）優秀
      axisLabel: { formatter: (v: number) => `${(v * 100).toFixed(0)}%` },
      splitLine: { lineStyle: { type: 'dashed', color: '#e2e8f0' } }
    },
    yAxis: { 
      name: '売上貢献量', 
      type: 'value',
      position: 'right', // 軸を右側に
      nameLocation: 'end',
      nameTextStyle: { align: 'left', padding: [0, 0, 10, 10] },
      axisLabel: { 
        formatter: (value: number) => {
          return `${(value / 10000).toFixed(0)}万`;
        }
      },
      splitLine: { lineStyle: { type: 'dashed', color: '#e2e8f0' } }
    },
    series: [{
      type: 'scatter',
      data: chartData,
      // 投資金額に応じてバブルサイズを決定
      symbolSize: (val: any) => Math.sqrt(val[2]) / 250 + 15,
      label: { 
        show: true, 
        formatter: (p: any) => p.data[3], 
        position: 'top',
        color: '#1e293b',
        fontWeight: '500',
        fontSize: 12,
        distance: 10
      },
      itemStyle: { 
        color: '#3b82f6', 
        opacity: 0.6,
        borderColor: '#2563eb',
        borderWidth: 1.5,
        shadowBlur: 10,
        shadowColor: 'rgba(59, 130, 246, 0.2)'
      },
      emphasis: {
        itemStyle: { opacity: 0.9, borderWidth: 2 }
      }
    }]
  };

  return (
    <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
      <ReactECharts 
        option={option} 
        style={{ height: '550px', width: '100%' }} 
        opts={{ renderer: 'svg' }} // 高精細な描画のためにSVGを選択
      />
    </div>
  );
};