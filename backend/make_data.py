import pandas as pd
import numpy as np
from datetime import datetime, timedelta

# 1. 基本設定
np.random.seed(42)
days = 365
start_date = datetime(2028, 1, 1)
date_list = [start_date + timedelta(days=x) for x in range(days)]

# 2. 変数の生成
# --- Paid Media 1: TV (露出量と費用) ---
# 費用が発生する日に露出(GRP)も発生させる
ad_tv_cost = np.where(np.random.rand(days) > 0.9, np.random.randint(500000, 1000000), 0)
ad_tv_volume = (ad_tv_cost / 5000).astype(int) # 5000円で1GRPと仮定

# --- Paid Media 2: SNS (露出量と費用) ---
ad_sns_cost = np.where(np.random.rand(days) > 0.6, np.random.randint(50000, 150000), 0)
ad_sns_imp = ad_sns_cost * 20  # CPM=50円（1円で20回表示）と仮定

# --- Organic Media: Search ---
search_gen = np.random.randint(20000, 60000, days)

# --- Context Variables (Controls) ---
point_up_day = np.where(np.random.rand(days) > 0.8, 5, 1) 
competitor_sale = np.where(np.random.rand(days) > 0.9, 1, 0)
price_index = np.random.normal(100, 2, days)

# 3. 売上(Revenue)のシミュレーション
# ベース売上
revenue = 4000000 + np.random.normal(0, 100000, days)

for i in range(days):
    # 週末効果
    if date_list[i].weekday() >= 5: revenue[i] += 1000000
    # ポイント効果
    if point_up_day[i] == 5: revenue[i] *= 1.2
    # 競合効果
    if competitor_sale[i] == 1: revenue[i] *= 0.9
    
    # 広告効果
    # TV: 費用ではなくVolume(露出)が売上に貢献すると定義
    revenue[i] += ad_tv_volume[i] * 5000 * 0.5 + (ad_tv_volume[i-1] * 5000 * 0.3 if i>0 else 0)
    # SNS: 露出(Imp)が売上に貢献
    revenue[i] += ad_sns_imp[i] * 0.05 * 1.2 
    # Search: オーガニック効果
    revenue[i] += search_gen[i] * 2.5

# 4. DataFrame作成
# FastAPI側の FIXED_MAPPING と CoordToColumns に完全に一致させる
df = pd.DataFrame({
    'time': [d.strftime('%Y-%m-%d') for d in date_list],
    'revenue': revenue.astype(int),
    'revenue_per_kpi': 1.0,           # kpi_type='revenue' の時に必須の列
    'ad_tv_cost': ad_tv_cost,
    'ad_tv_volume': ad_tv_volume,
    'ad_sns_cost': ad_sns_cost,
    'ad_sns_imp': ad_sns_imp,
    'search_gen': search_gen,
    'point_up_day': point_up_day,
    'competitor_sale': competitor_sale,
    'price_index': price_index
})

# CSV保存
file_name = 'marketing_data_for_meridian_2028.csv'
df.to_csv(file_name, index=False)

print(f"✅ {file_name} を生成しました。")
print(f"--- バックエンドの構成に合わせたカラムを搭載 ---")
print(df.head())