# ==========================================
# 1. 標準ライブラリ (Standard Libraries)
# ==========================================
import os
import io
import json
import uuid
import pickle
import time
import traceback
from datetime import datetime
from typing import Dict, Optional, List, Literal

# ==========================================
# 2. データサイエンス & 数値計算 (Numerical & Data Science)
# ==========================================
import pandas as pd
import numpy as np
import jax.numpy as jnp
import tensorflow as tf
import tensorflow_probability as tfp

# ==========================================
# 3. FastAPI & Web関連 (FastAPI & Web Infrastructure)
# ==========================================
from fastapi import FastAPI, UploadFile, File, BackgroundTasks, HTTPException, Form, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ==========================================
# 4. Google Cloud & Firebase (Cloud Infrastructure)
# ==========================================
import firebase_admin
from firebase_admin import credentials, firestore, storage as firebase_storage

# ==========================================
# 5. Google Meridian MMM (Meridian Core)
# ==========================================
from meridian import constants
from meridian.model import model, prior_distribution, spec
from meridian.data import data_frame_input_data_builder
from meridian.analysis import summarizer
from meridian.analysis import analyzer
from meridian.analysis import optimizer as meridian_optimizer
# よく使うクラスを直接インポート
from meridian.analysis.analyzer import Analyzer, DataTensors

app = FastAPI()

# Firebase Admin SDK の初期化
# すでに初期化されている場合の重複エラーを防ぐため、チェックを入れます
if not firebase_admin._apps:
    # ダウンロードした JSON ファイルへのパスを指定
    cred = credentials.Certificate("secret_key.json") 
    firebase_admin.initialize_app(cred, {
        'storageBucket': 'marketingmixmodeling-9ee88.firebasestorage.app'
    })

# --- 1. CORS設定 (フロントエンド 3000番ポートからの通信を許可) ---
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_FILE = "db.json"
MODEL_FILE_PATH = "meridian_model.pkl"

# --- 2. 永続化（DB）ロジック ---
def load_db():
    if os.path.exists(DB_FILE):
        with open(DB_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return {
        "status": "idle",
        "channels": ["TV_Ads", "SNS_Ads"], # モデル上のカラム名
        "channels_data": [
            {"id": "1", "columnName": "TV_Ads", "name": "テレビCM", "category": "オフライン広告", "stage": "刺激", "beforeBudget": 80000000, "afterBudget": 0, "adStockRate": 0.6, "saturationPoint": 0, "impact": 0},
            {"id": "2", "columnName": "SNS_Ads", "name": "SNS広告", "category": "オンライン広告", "stage": "刺激", "beforeBudget": 20000000, "afterBudget": 0, "adStockRate": 0.2, "saturationPoint": 0, "impact": 0},
        ],
        "history": [],
        "api_services": [
            {"id": "google", "name": "Google Ads", "status": "disconnected"},
            {"id": "meta", "name": "Meta Ads", "status": "disconnected"},
        ],
        "total_budget": 100000000
    }

def save_db():
    temp_db = model_db.copy()
    if "model_object" in temp_db: del temp_db["model_object"]
    with open(DB_FILE, "w", encoding="utf-8") as f:
        json.dump(temp_db, f, ensure_ascii=False, indent=2)

# グローバル状態の初期化
model_db = load_db()
model_db["model_object"] = None
class MediaMapping(BaseModel):
    id: str
    name: str
    spend: str
    volume: str
    priorRoi: float
    confidence: Literal["high", "medium", "low"]
    adstock: Literal["geometric", "binomial"]

class OrganicMapping(BaseModel):
    id: str
    name: str
    volume: str
    confidence: Literal["high", "medium", "low"]
    adstock: Literal["geometric", "binomial"]

class MMMConfig(BaseModel):
    time: str
    kpi: str
    revenuePerKpi: float
    media: List[MediaMapping]
    organic: List[OrganicMapping]
    controls: List[str]


class OptimizationRequest(BaseModel):
    user_id: str             # 必須：GCSやFirestoreのキーとして使用
    total_budget: float
    current_budgets: Dict[str, float] 
    channel_constraints: Optional[Dict[str, Dict[str, float]]] = None

# ==========================================
# 3. 学習プロセス (Background Task)
# ==========================================
def run_meridian_retraining(df_new: pd.DataFrame, history_id: str, user_id: str):
    """
    既存モデルの事後分布を事前分布として引き継ぎ、新規データを加えて再学習を行います。
    """
    db = firestore.client()
    org_ref = db.collection("organizations").document(user_id)

    try:
        # --- 0. ステータス更新 ---
        org_ref.update({"latestAnalysis.status": "training"})

        # --- 1. 旧モデルと旧データのロード ---
        bucket = firebase_storage.bucket()
        model_blob = bucket.blob(f"models/{user_id}/latest_model.pkl")
        data_blob = bucket.blob(f"models/{user_id}/latest_data.csv")
        
        if not model_blob.exists() or not data_blob.exists():
            raise Exception("過去のモデルまたはデータが見つかりません。初回学習を先に行ってください。")
        
        old_mmm = pickle.loads(model_blob.download_as_bytes())
        df_old = pd.read_csv(io.StringIO(data_blob.download_as_text()))
        
        # 組織設定（mmmConfig）の取得
        doc = org_ref.get()
        mmm_config = doc.to_dict().get('mmmConfig', {})
        
        # --- 2. カラム名の標準化とデータ結合 ---
        # Sampling関数と同様の rename_map を作成
        rename_map = { 
            mmm_config.get('timeColumn', 'time'): 'time', 
            mmm_config.get('kpiColumn', 'revenue'): 'kpi' 
        }
        for m in mmm_config['media']:
            rename_map[m['spend']] = f"spend_{m['name']}"
            rename_map[m['volume']] = f"volume_{m['name']}"
        for o in mmm_config.get('organic', []):
            rename_map[o['volume']] = f"organic_{o['name']}"

        # 新旧データをリネームして結合
        df_new_clean = df_new.rename(columns=rename_map)
        # df_old は既に標準化名で保存されているはずだが、念のため再適用
        df_old_clean = df_old.rename(columns=rename_map)

        df_combined = pd.concat([df_old_clean, df_new_clean], ignore_index=True)
        # 時間で重複を排除（もしあれば）してソート
        df_combined['time'] = pd.to_datetime(df_combined['time'])
        df_combined = df_combined.groupby('time', as_index=False).sum(numeric_only=True)
        df_combined = df_combined.sort_values('time').reset_index(drop=True)

        # 数値型調整
        standard_numeric_cols = ['kpi'] + \
                                [f"spend_{m['name']}" for m in mmm_config['media']] + \
                                [f"volume_{m['name']}" for m in mmm_config['media']] + \
                                ([f"organic_{o['name']}" for o in mmm_config.get('organic', [])]) + \
                                (mmm_config.get('controls', []))
        
        for col in standard_numeric_cols:
            if col in df_combined.columns:
                df_combined[col] = df_combined[col].astype(np.float32)

        # --- 3. 事後分布からPrior（事前分布）を生成 ---
        # 旧モデルの成果(ROI)の分布を抽出
        old_roi_samples = old_mmm.inference_data.posterior['roi_m'].values
        roi_mu = np.mean(np.log(old_roi_samples), axis=(0, 1))
        roi_sigma = np.std(np.log(old_roi_samples), axis=(0, 1))

        new_prior = prior_distribution.PriorDistribution(
            roi_m=tfp.distributions.LogNormal(
                loc=np.float32(roi_mu), 
                scale=np.float32(roi_sigma), 
                name=constants.ROI_M
            )
        )

        # --- 4. InputData 構築 ---
        builder = data_frame_input_data_builder.DataFrameInputDataBuilder(
            kpi_type='revenue',
            default_kpi_column='kpi',
            default_time_column='time',
            default_revenue_per_kpi_column='revenue_per_kpi'
        )
        
        if 'revenue_per_kpi' not in df_combined.columns:
            df_combined['revenue_per_kpi'] = np.float32(mmm_config.get('revenuePerKpi', 1.0))

        builder = builder.with_kpi(df_combined).with_revenue_per_kpi(df_combined)
        
        if mmm_config.get('controls'):
            builder = builder.with_controls(df_combined, control_cols=mmm_config['controls'])

        builder = builder.with_media(
            df_combined,
            media_cols=[f"volume_{m['name']}" for m in mmm_config['media']],
            media_spend_cols=[f"spend_{m['name']}" for m in mmm_config['media']],
            media_channels=[m['name'] for m in mmm_config['media']]
        )

        if mmm_config.get('organic'):
            builder = builder.with_organic_media(
                df_combined,
                organic_media_cols=[f"organic_{o['name']}" for o in mmm_config['organic']],
                organic_media_channels=[o['name'] for o in mmm_config['organic']]
            )

        input_data = builder.build()

        # --- 5. 再学習実行 ---
        adstock_spec = {m['name']: m['adstock'] for m in mmm_config['media']}
        for o in mmm_config.get('organic', []):
            adstock_spec[o['name']] = o['adstock']

        model_spec = spec.ModelSpec(
            prior=new_prior, 
            enable_aks=False, # 再学習時はAKSを無効（事前分布を優先）
            knots=max(3, len(df_combined) // 50),
            adstock_decay_spec=adstock_spec
        )

        new_mmm = model.Meridian(input_data=input_data, model_spec=model_spec)
        new_mmm.sample_posterior(n_chains=1, n_adapt=50, n_burnin=20, n_keep=50, seed=0)

        # --- 6. 最新1ヶ月の分析結果抽出 ---
        mmm_analyzer = analyzer.Analyzer(new_mmm)
        all_times = pd.to_datetime(input_data.time.values)
        latest_date = all_times.max() 
        latest_month_mask = (all_times.month == latest_date.month) & (all_times.year == latest_date.year)
        latest_indices = np.where(latest_month_mask)[0]

        outcomes = mmm_analyzer.incremental_outcome(
            selected_times=latest_month_mask.tolist(), 
            media_selected_times=latest_month_mask.tolist(),
            aggregate_geos=True,
            aggregate_times=True,
            include_non_paid_channels=True
        )
        outcomes_np = outcomes.numpy()
        
        n_paid = len(mmm_config['media'])
        n_organic = len(mmm_config.get('organic', []))

        # A. 有料メディア
        detailed_channels = []
        paid_impact_total = 0.0
        for i in range(n_paid):
            month_spend = float(input_data.media_spend.values[0, latest_indices, i].sum())
            month_impact = float(outcomes_np[0, :, i].mean())
            paid_impact_total += month_impact
            detailed_channels.append({
                "name": mmm_config['media'][i]['name'],
                "spend": round(month_spend, 2),
                "impact": round(month_impact, 2),
                "roi": round(month_impact / month_spend, 3) if month_spend > 0 else 0,
                "cpa": round(month_spend / month_impact, 2) if month_impact > 0 else 0
            })

        # B. オーガニック
        organic_details = []
        organic_impact_total = 0.0
        for i in range(n_paid, n_paid + n_organic):
            impact = float(outcomes_np[0, :, i].mean())
            organic_impact_total += impact
            organic_details.append({
                "name": mmm_config['organic'][i - n_paid]['name'], 
                "impact": round(impact, 2)
            })

        # ★ 修正ポイント：C. 引き算によるベースライン算出（外部要因込み）
        total_kpi_month = float(input_data.kpi.values[0, latest_indices].sum())
        baseline_and_external = total_kpi_month - (paid_impact_total + organic_impact_total)

        # --- 7. 保存と更新 ---
        timestamp = datetime.now().strftime("%Y%m%d_%H%M")
        
        model_buffer = io.BytesIO()
        pickle.dump(new_mmm, model_buffer)
        model_buffer.seek(0)
        
        csv_buffer = io.StringIO()
        df_combined.to_csv(csv_buffer, index=False)

        # 履歴保存
        bucket.blob(f"models/{user_id}/history/model_{timestamp}_{history_id}.pkl").upload_from_file(model_buffer, content_type='application/octet-stream')
        bucket.blob(f"models/{user_id}/history/data_{timestamp}_{history_id}.csv").upload_from_string(csv_buffer.getvalue(), content_type='text/csv')

        # 最新モデルを上書き（シミュレーター等が参照する用）
        model_buffer.seek(0)
        model_blob.upload_from_file(model_buffer, content_type='application/octet-stream')
        data_blob.upload_from_string(csv_buffer.getvalue(), content_type='text/csv')

        # Firestore 更新
        org_ref.update({
            "latestAnalysis.status": "ready",
            "latestAnalysis.summary_data": {
                "total_roi": round(paid_impact_total / sum([c['spend'] for c in detailed_channels]), 3) if detailed_channels else 0,
                "channels": detailed_channels,
                "waterfall": {
                    "targetMonth": latest_date.strftime("%Y-%m"),
                    "baseline": round(baseline_and_external, 2),
                    "external": 0, # 分離しない
                    "organic": organic_details,
                    "channels": [{"name": c["name"], "impact": c["impact"]} for c in detailed_channels]
                }
            }
        })
        print(f"✅ Success: Retraining & Analysis ({latest_date.strftime('%Y-%m')})")

    except Exception as e:
        org_ref.update({"latestAnalysis.status": "error"})
        import traceback
        traceback.print_exc()
        raise e


def run_meridian_sampling(df: pd.DataFrame, config: any, user_id: str, history_id: str):
    db = firestore.client()
    org_ref = db.collection("organizations").document(user_id)

    try:
        # --- 0. ステータス更新 ---
        org_ref.update({"latestAnalysis.status": "training"})
        
        # カラム名の標準化
        rename_map = { config.time: 'time', config.kpi: 'kpi' }
        for m in config.media:
            rename_map[m.spend] = f"spend_{m.name}"
            rename_map[m.volume] = f"volume_{m.name}"
        if config.organic:
            for o in config.organic:
                rename_map[o.volume] = f"organic_{o.name}"

        df_clean = df.rename(columns=rename_map)

        # 数値型クリーニング
        standard_numeric_cols = ['kpi'] + \
                                [f"spend_{m.name}" for m in config.media] + \
                                [f"volume_{m.name}" for m in config.media] + \
                                ([f"organic_{o.name}" for o in config.organic] if config.organic else []) + \
                                (config.controls or [])
        
        for col in standard_numeric_cols:
            if col in df_clean.columns:
                df_clean[col] = pd.to_numeric(df_clean[col], errors='coerce').fillna(0).astype(np.float32)

        df_clean['time'] = pd.to_datetime(df_clean['time'])
        df_clean = df_clean.sort_values('time').reset_index(drop=True)
        df_clean["revenue_per_kpi_col"] = np.float32(config.revenuePerKpi)

        # --- 1. Priorの設定 ---
        roi_mu_list = [np.float32(m.priorRoi) for m in config.media]
        roi_sigma_list = [np.float32({"high": 0.2, "medium": 0.5, "low": 0.9}[m.confidence]) for m in config.media]

        prior = prior_distribution.PriorDistribution(
            roi_m=tfp.distributions.LogNormal(
                loc=np.array(roi_mu_list, dtype=np.float32), 
                scale=np.array(roi_sigma_list, dtype=np.float32), 
                name=constants.ROI_M
            )
        )

        # --- 2. InputData 構築 ---
        builder = data_frame_input_data_builder.DataFrameInputDataBuilder(
            kpi_type='revenue', default_kpi_column='kpi',
            default_time_column='time', default_revenue_per_kpi_column='revenue_per_kpi_col'
        )
        builder = builder.with_kpi(df_clean).with_revenue_per_kpi(df_clean)
        if config.controls:
            builder = builder.with_controls(df_clean, control_cols=config.controls)

        builder = builder.with_media(
            df_clean,
            media_cols=[f"volume_{m.name}" for m in config.media],
            media_spend_cols=[f"spend_{m.name}" for m in config.media],
            media_channels=[m.name for m in config.media]
        )

        if config.organic:
            builder = builder.with_organic_media(
                df_clean,
                organic_media_cols=[f"organic_{o.name}" for o in config.organic],
                organic_media_channels=[o.name for o in config.organic]
            )

        input_data = builder.build()

        # --- 3. モデル学習 ---
        adstock_spec = {m.name: m.adstock for m in config.media}
        if config.organic:
            for o in config.organic: adstock_spec[o.name] = o.adstock

        model_spec = spec.ModelSpec(prior=prior, enable_aks=True, adstock_decay_spec=adstock_spec)
        mmm = model.Meridian(input_data=input_data, model_spec=model_spec)
        mmm.sample_posterior(n_chains=1, n_adapt=50, n_burnin=20, n_keep=50, seed=123)

        # --- 4. 最新1ヶ月の貢献度抽出 ---
        mmm_analyzer = analyzer.Analyzer(mmm)
        all_times = pd.to_datetime(input_data.time.values)
        latest_date = all_times.max()
        latest_month_mask = (all_times.month == latest_date.month) & (all_times.year == latest_date.year)
        latest_indices = np.where(latest_month_mask)[0]

        outcomes = mmm_analyzer.incremental_outcome(
            selected_times=latest_month_mask.tolist(),
            media_selected_times=latest_month_mask.tolist(),
            aggregate_geos=True,
            aggregate_times=True,
            include_non_paid_channels=True
        )
        outcomes_np = outcomes.numpy()
        
        n_paid = len(config.media)
        n_organic = len(config.organic or [])

        # A. 有料メディア集計 (インデックス 0 ～ n_paid-1)
        detailed_channels = []
        paid_impact_total = 0.0
        for i in range(n_paid):
            month_spend = float(input_data.media_spend.values[0, latest_indices, i].sum())
            month_impact = float(outcomes_np[0, :, i].mean())
            paid_impact_total += month_impact
            detailed_channels.append({
                "name": config.media[i].name,
                "spend": round(month_spend, 2),
                "impact": round(month_impact, 2),
                "roi": round(month_impact / month_spend, 3) if month_spend > 0 else 0,
                "cpa": round(month_spend / month_impact, 2) if month_impact > 0 else 0
            })

        # B. オーガニック集計 (インデックス n_paid ～ n_paid + n_organic-1)
        organic_details = []
        organic_impact_total = 0.0
        for i in range(n_paid, n_paid + n_organic):
            impact = float(outcomes_np[0, :, i].mean())
            organic_impact_total += impact
            organic_details.append({"name": config.organic[i - n_paid].name, "impact": round(impact, 2)})

        # ★ 修正ポイント：C. 外部要因ループを廃止し、引き算で算出
        total_kpi_month = float(input_data.kpi.values[0, latest_indices].sum())
        # 売上合計から広告とオーガニックを引いた残り全てを「地力（ベースライン＋外部要因）」とする
        baseline_and_external = total_kpi_month - (paid_impact_total + organic_impact_total)

        # --- 5. GCSへの保存 ---
        bucket = firebase_storage.bucket()
        timestamp = datetime.now().strftime("%Y%m%d_%H%M")
        
        model_buffer = io.BytesIO()
        pickle.dump(mmm, model_buffer)
        model_buffer.seek(0)
        
        csv_buffer = io.StringIO()
        df.to_csv(csv_buffer, index=False)

        bucket.blob(f"models/{user_id}/latest_model.pkl").upload_from_file(model_buffer, content_type='application/octet-stream')
        bucket.blob(f"models/{user_id}/latest_data.csv").upload_from_string(csv_buffer.getvalue(), content_type='text/csv')
        bucket.blob(f"models/{user_id}/history/model_{timestamp}_{history_id}.pkl").upload_from_string(model_buffer.getvalue(), content_type='application/octet-stream')
        bucket.blob(f"models/{user_id}/history/data_{timestamp}_{history_id}.csv").upload_from_string(csv_buffer.getvalue(), content_type='text/csv')

        # --- 6. Firestore 更新 ---
        org_ref.update({
            "latestAnalysis.status": "ready",
            "latestAnalysis.summary_data": {
                "total_roi": round(paid_impact_total / sum([c['spend'] for c in detailed_channels]), 3) if detailed_channels else 0,
                "channels": detailed_channels,
                "waterfall": {
                    "targetMonth": latest_date.strftime("%Y-%m"),
                    "baseline": round(baseline_and_external, 2), # 外部要因込みのベースライン
                    "external": 0, # 分離しないので0固定
                    "organic": organic_details,
                    "channels": [{"name": c["name"], "impact": c["impact"]} for c in detailed_channels]
                }
            }
        })
        print(f"✅ Success: Initial Training & Analysis ({latest_date.strftime('%Y-%m')})")

    except Exception as e:
        org_ref.update({"latestAnalysis.status": "error"})
        import traceback
        traceback.print_exc()
        raise e
# ==========================================
# 4. 最適化ロジック (BudgetOptimizer)
# ==========================================

def run_meridian_optimization(
    user_id: str, 
    total_budget: float, 
    current_budgets: Dict[str, float], 
    constraints_dict: Dict
):
    """
    GCSからユーザー固有のモデルをロードし、予算最適化を実行します。
    """
    try:
        # 1. Firestoreから組織設定（チャネル名の順序）を取得
        db = firestore.client()
        org_doc = db.collection("organizations").document(user_id).get()
        if not org_doc.exists:
            raise HTTPException(status_code=404, detail="Organization not found")
        
        org_data = org_doc.to_dict()
        # setupPageで定義した「表示名（name）」がMeridian内のチャネルラベルになります
        channels = [m['name'] for m in org_data.get('mmmConfig', {}).get('media', [])]
        
        # 2. GCSから学習済みモデル(.pkl)をロード
        bucket = firebase_storage.bucket()
        blob = bucket.blob(f"models/{user_id}/latest_model.pkl")
        
        if not blob.exists():
            raise HTTPException(status_code=404, detail="Trained model not found in GCS")

        buffer = io.BytesIO()
        blob.download_to_file(buffer)
        buffer.seek(0)
        mmm = pickle.load(buffer)

        # 3. 最適化エンジンの準備
        budget_opt = meridian_optimizer.BudgetOptimizer(mmm)
        
        # 入力予算から比率を算出
        # current_budgets のキーは frontend の mapping (name) と一致させている想定です
        current_values = [current_budgets.get(c, 0.0) for c in channels]
        total_current_input = sum(current_values)
        
        current_pct = None
        if total_current_input > 0:
            current_pct = [v / total_current_input for v in current_values]

        # 4. 最適化の実行
        opt_result = budget_opt.optimize(
            budget=total_budget,
            pct_of_spend=current_pct,
            fixed_budget=True,
            # 制約（下限・上限比率）を適用。デフォルトは 0.7倍〜3.0倍など
            spend_constraint_lower=[constraints_dict.get(c, {}).get("low_ratio", 0.7) for c in channels],
            spend_constraint_upper=[constraints_dict.get(c, {}).get("up_ratio", 3.0) for c in channels],
            use_posterior=True
        )

        # 5. 結果の抽出と整形
        non_opt_ds = opt_result._nonoptimized_data
        opt_ds = opt_result._optimized_data
        n_times = mmm.input_data.media_spend.shape[1]

        total_before = float(non_opt_ds.attrs['total_incremental_outcome']) / n_times
        total_after = float(opt_ds.attrs['total_incremental_outcome']) / n_times

        results = []
        actual_total_after_spend = 0.0
        for chan_name in channels:
            b_spend = float(non_opt_ds.spend.sel(channel=chan_name).values)
            b_resp = float(non_opt_ds.incremental_outcome.sel(channel=chan_name, metric='mean').values) / n_times
            
            a_spend = float(opt_ds.spend.sel(channel=chan_name).values)
            a_resp = float(opt_ds.incremental_outcome.sel(channel=chan_name, metric='mean').values) / n_times

            actual_total_after_spend += a_spend

            results.append({
                "Channel": chan_name,
                "BeforeSpend": b_spend,
                "BeforeResp": b_resp,
                "AfterSpend": a_spend,
                "AfterResp": a_resp
            })

        return results, total_before, total_after, actual_total_after_spend

    except Exception as e:
        print(f"❌ Optimization Failed for {user_id}: {str(e)}")
        traceback.print_exc()
        raise e

# ==========================================
# 5. API Endpoints
# ==========================================
@app.post("/api/v1/model/train")
async def train_model(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    mapping: str = Form(...),
    user_id: str = Form(...) 
):
    # 1. マッピングデータのパース
    config_dict = json.loads(mapping)
    config = MMMConfig(**config_dict)

    # 2. CSVを読み込み
    df = pd.read_csv(file.file)

    # 3. history_id の生成
    # GCSの履歴保存用に使用します
    history_id = str(uuid.uuid4())[:8]

    # 4. バックグラウンドタスクの起動
    # 重要: 関数の定義 (df, config, user_id, history_id) と順番を完全に一致させます
    background_tasks.add_task(
        run_meridian_sampling, 
        df, 
        config, 
        user_id, 
        history_id
    )

    return {
        "status": "accepted",
        "message": "FutureCast MMM engine has started sampling.",
        "job_id": f"job_{user_id}_{int(time.time())}",
        "history_id": history_id,
        "gcs_path": f"gs://marketingmixmodeling-9ee88.firebasestorage.app/models/{user_id}/latest_model.pkl"
    }

@app.get("/api/v1/model/config")
async def get_config():
    return {
        "channels": model_db["channels_data"],
        "history": model_db["history"],
        "apiServices": model_db["api_services"],
        "total_budget": model_db["total_budget"],
        "model_status": model_db["status"]
    }

@app.get("/api/v1/model/status/{user_id}")
async def get_status(user_id: str):
    db = firestore.client()
    doc = db.collection("organizations").document(user_id).get()
    if not doc.exists:
        return {"status": "idle"}
    
    data = doc.to_dict()
    # ネストされた latestAnalysis.status を安全に取得
    status = data.get("latestAnalysis", {}).get("status", "idle")
    return {"status": status}

@app.post("/api/v1/model/retrain")
async def retrain(
    background_tasks: BackgroundTasks, 
    file: UploadFile = File(...),
    user_id: str = Form(...)  # フロントエンドから渡されるユーザー識別子
):
    """
    新しいデータをアップロードし、過去モデルの知見を引き継いだ
    ベイズ更新（再学習）をバックグラウンドで実行します。
    """
    try:
        # 1. 新しいCSVデータの読み込み
        contents = await file.read()
        df_new = pd.read_csv(io.BytesIO(contents))
        
        # 2. 学習履歴エントリーの作成
        history_id = str(uuid.uuid4())[:8]
        new_entry = {
            "id": history_id,
            "fileName": file.filename,
            "status": "再学習中",
            "createdAt": datetime.now().strftime("%Y/%m/%d %H:%M"),
            "recordCount": len(df_new),
            "type": "sequential_update" # ベイズ更新であることを記録
        }

        # 3. Firestore の学習履歴を更新
        db = firestore.client()
        org_ref = db.collection("organizations").document(user_id)
        
        # history 配列の先頭に新しい履歴を追加し、全体のステータスを training に
        org_ref.update({
            "history": firestore.ArrayUnion([new_entry]),
            "latestAnalysis.status": "training",
            "updatedAt": firestore.SERVER_TIMESTAMP
        })

        # 4. バックグラウンドで再学習プロセス（ベイズ更新）を開始
        # 前回のモデルをロードするために user_id が必須となります
        background_tasks.add_task(run_meridian_retraining, df_new, history_id, user_id)

        return {
            "status": "accepted", 
            "id": history_id,
            "message": "Sequential retraining has started using past model priors."
        }

    except Exception as e:
        print(f"❌ Retrain Endpoint Error: {str(e)}")
        raise HTTPException(status_code=500, detail="再学習の受け付け中にエラーが発生しました")

@app.post("/api/v1/model/optimize")
async def optimize(request: OptimizationRequest):
    """
    特定ユーザーの最新モデルをロードし、予算の最適化計算を実行します。
    """
    try:
        # 1. 最適化ロジックの実行
        # 先ほど修正した run_meridian_optimization を呼び出します。
        # 内部で GCS からのロードと Firestore からの設定取得が行われます。
        results, total_before, total_after, actual_total_after_spend = run_meridian_optimization(
            user_id=request.user_id,
            total_budget=request.total_budget,
            current_budgets=request.current_budgets,
            constraints_dict=request.channel_constraints or {}
        )

        # デバッグログ：サーバー側のコンソールで推移を確認
        print(f"--- Optimization Report: {request.user_id} ---")
        for r in results:
            print(f"Channel: {r['Channel']}")
            print(f"  Budget: ¥{r['BeforeSpend']:,.0f} -> ¥{r['AfterSpend']:,.0f}")
            print(f"  Response: {r['BeforeResp']:,.2f} -> {r['AfterResp']:,.2f}")

        # 向上率（リフト）の計算
        lift = ((total_after / total_before) - 1) * 100 if total_before > 0 else 0
        print(f"Total Lift: {lift:.2f}%")
        print("-" * 40)

        # 2. フロントエンドへレスポンスを返却
        return {
            "status": "success",
            "results": results,
            "total_before": total_before,
            "total_after": total_after,
            "total_optimized_spend": actual_total_after_spend
        }
    
    except HTTPException as he:
        # 404エラー（モデルが見つからない等）をそのままフロントに返す
        raise he
    except Exception as e:
        import traceback
        print(f"❌ Optimizer Error for {request.user_id}: {str(e)}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail="最適化計算中に予期せぬエラーが発生しました")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)