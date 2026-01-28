"use client";

import React, { useEffect, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import { getLatestAnalysisData } from './analysisApi';

export const ContributionWaterfall = ({ userId }: { userId: string }) => {
  const [loading, setLoading] = useState(true);
  const [chartData, setChartData] = useState<any>(null);

  useEffect(() => {
    async function fetchData() {
      const summary = await getLatestAnalysisData(userId);
      if (!summary || !summary.waterfall) {
        setLoading(false);
        return;
      }

      const wf = summary.waterfall;
      
      // 1. カテゴリ別にデータを整理
      const items = [
        { name: '基盤売上', value: Math.round(wf.baseline), type: 'baseline' },
      ];

      // オーガニックの合計を算出
      const organicTotal = (wf.organic || []).reduce((sum: number, o: any) => sum + o.impact, 0);
      if (organicTotal > 0) {
        items.push({ name: '自然流入', value: Math.round(organicTotal), type: 'organic' });
      }

      // 有料広告の追加
      wf.channels.forEach((c: any) => {
        items.push({ name: c.name, value: Math.round(c.impact), type: 'paid' });
      });

      const total = items.reduce((sum, item) => sum + item.value, 0);

      // 2. ウォーターフォール用の土台計算 (階段状にするための透明なバー)
      let currentBase = 0;
      const helperData = items.map((item, index) => {
        if (index === 0) return 0;
        currentBase += items[index - 1].value;
        return currentBase;
      });

      setChartData({ items, helperData, total, month: wf.targetMonth });
      setLoading(false);
    }
    fetchData();
  }, [userId]);

  if (loading) return <div className="h-[500px] flex items-center justify-center text-slate-500">分析結果を解析中...</div>;
  if (!chartData) return <div className="h-[500px] flex items-center justify-center text-slate-500">データがありません</div>;

  const option = {
    title: {
      text: `売上貢献度分解 (${chartData.month}実績)`,
      subtext: 'MMMモデルによる要因分析（ベースライン・外部要因・オーガニック・広告）',
      left: 'center',
      textStyle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' }
    },
    grid: {
      left: '5%',
      right: '5%',
      bottom: '10%',
      top: '20%',
      containLabel: true
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderColor: '#e2e8f0',
      textStyle: { color: '#1e293b' },
      formatter: (params: any) => {
        const tar = params[1];
        if (tar.name === '合計売上') {
          return `<b>${tar.name}</b><br/>総計: ¥${tar.value.toLocaleString()}`;
        }
        return `<b>${tar.name}</b><br/>売上貢献: +¥${tar.value.toLocaleString()}`;
      }
    },
    xAxis: {
      type: 'category',
      data: [...chartData.items.map((d: any) => d.name), '合計売上'],
      axisLabel: { 
        interval: 0, 
        rotate: 25,
        color: '#64748b',
        fontSize: 11
      },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: '#e2e8f0' } }
    },
    yAxis: { 
      type: 'value', 
      name: '売上金額 (円)',
      axisLabel: { 
        formatter: (v: number) => `¥${(v / 10000).toLocaleString()}万`,
        color: '#64748b'
      },
      splitLine: { lineStyle: { type: 'dashed', color: '#f1f5f9' } }
    },
    series: [
      {
        name: 'Placeholder',
        type: 'bar',
        stack: 'Total',
        itemStyle: { color: 'transparent', emphasis: { color: 'transparent' } },
        data: [...chartData.helperData, 0]
      },
      {
        name: '貢献額',
        type: 'bar',
        stack: 'Total',
        label: { 
          show: true, 
          position: 'top', 
          formatter: (p: any) => p.dataIndex === chartData.items.length ? '' : `+${(p.value / 10000).toFixed(0)}万`,
          color: '#475569',
          fontSize: 10
        },
        data: [...chartData.items.map((d: any) => d.value), chartData.total],
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: (params: any) => {
            // カテゴリ別の色分け
            const idx = params.dataIndex;
            if (idx === chartData.items.length) return '#1e293b'; // 合計
            const item = chartData.items[idx];
            if (item.type === 'baseline') return '#94a3b8'; // 基盤
            if (item.type === 'organic') return '#10b981';  // オーガニック
            return '#3b82f6'; // 有料広告
          }
        },
        // 合計バーだけ色を強調
        emphasis: {
          itemStyle: { opacity: 0.8 }
        }
      }
    ]
  };

  return (
    <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
      <ReactECharts option={option} style={{ height: '550px', width: '100%' }} opts={{ renderer: 'svg' }} />
    </div>
  );
};