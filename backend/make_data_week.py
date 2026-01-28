import pandas as pd
import numpy as np
from datetime import datetime, timedelta

# 1. 基本設定
np.random.seed(42)
weeks = 5  # 2年間 (104週)
start_date = datetime(2029, 12, 30)  # 2028年最初の月曜日付近
date_list = [start_date + timedelta(weeks=x) for x in range(weeks)]

# 2. 変数の生成
# --- Paid Media: TV (GRP) ---
# 月に一度程度のスポット放映を想定
ad_tv_cost = np.where(np.random.rand(weeks) > 0.7, np.random.randint(2000000, 5000000), 0)
ad_tv_volume = (ad_tv_cost / 5000).astype(int)

# --- Paid Media: Twitter (Imp) ---
# 頻度は高いが単価は低め
ad_tw_cost = np.where(np.random.rand(weeks) > 0.3, np.random.randint(100000, 400000), 0)
ad_tw_imp = ad_tw_cost * 25  # CPM 40円

# --- Paid Media: Instagram (Imp) ---
# 継続的な出稿を想定
ad_ig_cost = np.where(np.random.rand(weeks) > 0.2, np.random.randint(200000, 600000), 0)
ad_ig_imp = ad_ig_cost * 20  # CPM 50円

# --- Paid Media: YouTube (Views) ---
# 制作費含め単価が高めの動画広告
ad_yt_cost = np.where(np.random.rand(weeks) > 0.6, np.random.randint(500000, 1500000), 0)
ad_yt_vol = (ad_yt_cost * 1.5).astype(int) # 1円で1.5視聴

# --- Organic Media: Search (Organic Clicks) ---
search_gen = np.random.randint(30000, 80000, weeks)

# --- Context Variables (Controls) ---
point_up_week = np.where(np.random.rand(weeks) > 0.8, 1, 0) # 特定の週にポイントアップ
competitor_sale = np.where(np.random.rand(weeks) > 0.9, 1, 0)
price_index = np.random.normal(100, 1.5, weeks)
# 季節性 (夏に売れる商品と仮定: 7-8月に山を作る)
seasonality = [1.0 + 0.3 * np.sin(2 * np.pi * (d.timetuple().tm_yday) / 365) for d in date_list]

# 3. 売上(Revenue)のシミュレーション
# ベース売上 (週次なので日次より大きく設定)
revenue = 25000000 * np.array(seasonality) + np.random.normal(0, 500000, weeks)

for i in range(weeks):
    # ポイントアップ効果
    if point_up_week[i] == 1: revenue[i] *= 1.25
    # 競合セール効果
    if competitor_sale[i] == 1: revenue[i] *= 0.85
    # 価格変動効果
    revenue[i] *= (100 / price_index[i])
    
    # 各メディアの貢献 (アドストック効果: 先週の残存を簡易的に 30% 加算)
    # TV (GRP * 単価換算 * 貢献係数)
    revenue[i] += ad_tv_volume[i] * 5000 * 0.4 + (ad_tv_volume[i-1] * 5000 * 0.2 if i>0 else 0)
    # Twitter
    revenue[i] += ad_tw_imp[i] * 0.08
    # Instagram
    revenue[i] += ad_ig_imp[i] * 0.12
    # YouTube
    revenue[i] += ad_yt_vol[i] * 5.5 + (ad_yt_vol[i-1] * 2.0 if i>0 else 0)
    # Search
    revenue[i] += search_gen[i] * 5.0

# 4. DataFrame作成
df = pd.DataFrame({
    'week_start': [d.strftime('%Y-%m-%d') for d in date_list],
    'revenue': revenue.astype(int),
    'revenue_per_kpi': 1.0,
    'ad_tv_cost': ad_tv_cost,
    'ad_tv_grp': ad_tv_volume,
    'ad_tw_cost': ad_tw_cost,
    'ad_tw_imp': ad_tw_imp,
    'ad_ig_cost': ad_ig_cost,
    'ad_ig_imp': ad_ig_imp,
    'ad_yt_cost': ad_yt_cost,
    'ad_yt_vol': ad_yt_vol,
    'search_organic': search_gen,
    'is_point_up': point_up_week,
    'competitor_event': competitor_sale,
    'price_index': price_index
})

# CSV保存
file_name = 'castmix_weekly_demo_data.csv'
df.to_csv(file_name, index=False)

print(f"✅ {file_name} を生成しました。 (全 {weeks} 週間)")
print(df.head())