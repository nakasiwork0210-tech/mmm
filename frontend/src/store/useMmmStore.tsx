import { create } from 'zustand';
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, onSnapshot } from "firebase/firestore";

// --- 型定義 ---
export interface MediaChannel {
  id: string;
  columnName: string; 
  name: string;       
  category: 'オンライン広告' | 'オフライン広告';
  stage: '刺激' | '反応' | '成果';
  beforeBudget: number;  // 【確定値】表の左側に表示される基準予算
  draftBudget?: number;  // 【下書き】入力欄でユーザーが動かす数字
  afterBudget: number;   // AI推奨配分
  adstock: 'geometric' | 'binomial'; 
  priorRoi: number;
  confidence: 'high' | 'medium' | 'low';
  impact: number;        // 最適化後の予測成果
  beforeImpact?: number; // 最適化前の予測成果
}

export interface ModelSummary {
  totalInitialResponse: number;
  totalOptimizedResponse: number;
  totalLiftPercent: number;
  totalOptimizedSpend: number;
}

export interface UploadHistory {
  id: string;
  fileName: string;
  status: '最新' | '検証失敗' | '再学習待ち' | '再学習中';
  createdAt: string;
  recordCount: number;
}

export interface ApiService {
  id: string;
  name: string;
  status: 'connected' | 'disconnected' | 'loading';
  lastSynced?: string;
}

interface MmmState {
  totalBudget: number;
  targetTotalBudget: number;
  channels: MediaChannel[];
  summary: ModelSummary | null;
  history: UploadHistory[];
  apiServices: ApiService[];
  isOptimized: boolean;
  modelStatus: 'idle' | 'training' | 'ready' | 'error';
  isLoading: boolean;

  // アクション
  initSubscription: () => () => void;
  fetchInitialData: () => Promise<void>;
  setTargetTotalBudget: (amount: number) => void;
  updateBudget: (id: string, amount: number) => void;
  runOptimization: () => Promise<void>;
  processFileUpload: (file: File) => Promise<void>;
  updateChannelMapping: (id: string, newName: string) => Promise<void>;
  toggleApiConnection: (id: string) => Promise<void>;
}

const API_BASE_URL = 'http://localhost:8000/api/v1';

export const useMmmStore = create<MmmState>((set, get) => ({
  totalBudget: 0,
  targetTotalBudget: 0,
  summary: null,
  isOptimized: false,
  modelStatus: 'idle',
  isLoading: false,
  history: [],
  channels: [],
  apiServices: [],

  // 1. Firestoreのリアルタイム監視を開始するアクション
  initSubscription: () => {
    const user = auth.currentUser;
    if (!user) return () => {};
    const unsub = onSnapshot(doc(db, "organizations", user.uid), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        const analysis = data.latestAnalysis || {};
        const newStatus = analysis.status || 'idle';
        if (newStatus === 'ready' && get().modelStatus === 'training') {
          get().fetchInitialData();
        }
        set({ 
          modelStatus: newStatus,
          isLoading: newStatus === 'training' ? true : get().isLoading 
        });
      }
    });
    return unsub;
  },

  fetchInitialData: async () => {
    const user = auth.currentUser;
    if (!user) return;
    set({ isLoading: true });
    try {
      const docSnap = await getDoc(doc(db, "organizations", user.uid));
      if (docSnap.exists()) {
        const data = docSnap.data();
        const config = data.mmmConfig || {};
        
        // 取得した beforeBudget を draftBudget の初期値にもセットする
        const initialChannels = (config.media || []).map((c: any) => ({
          ...c,
          draftBudget: c.beforeBudget || 0
        }));

        set({
          channels: initialChannels,
          totalBudget: data.total_budget || 0,
          targetTotalBudget: data.total_budget || 0,
          modelStatus: data.latestAnalysis?.status || 'idle',
          history: data.history || [],
          apiServices: data.apiServices || [],
          isLoading: false
        });
      }
    } catch (e) {
      set({ isLoading: false, modelStatus: 'error' });
    }
  },

  setTargetTotalBudget: (amount) => set({ targetTotalBudget: amount, isOptimized: false }),

  updateBudget: (id, amount) => set((state) => ({
    channels: state.channels.map(c => 
      c.id === id ? { ...c, draftBudget: amount } : c
    )
    // ここで totalBudget や beforeBudget は一切触らない
  })),

  // 3. ファイルアップロード（学習開始リクエスト）
  // useMmmStore.ts 内の定義
  processFileUpload: async (file: File) => {
    const user = auth.currentUser;
    if (!user) return;

    // UIを即座に「計算中」にロック
    set({ modelStatus: 'training' });

    const formData = new FormData();
    formData.append('file', file);
    formData.append('user_id', user.uid); // 過去モデル特定のために必須

    try {
      // ✅ エンドポイントを /train から /retrain へ変更
      const response = await fetch(`${API_BASE_URL}/model/retrain`, {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Upload failed");
      }
      
      // 成功時、Firestoreのリアルタイム更新（onSnapshot）が
      // 自動的にステータスを ready に変えるのを待ちます
    } catch (e) {
      console.error("Upload Error:", e);
      set({ modelStatus: 'error' });
      alert("再学習の開始に失敗しました。CSVの形式を確認してください。");
    }
  },

  // 4. 予算最適化（シミュレーター用）
  // src/store/useMmmStore.ts の runOptimization 内

  runOptimization: async () => {
    const user = auth.currentUser;
    if (!user) return;

    const { channels } = get();
    
    // 送信用：ユーザーが入力した「目標」の合計予算
    const currentDraftTotal = channels.reduce((sum, c) => sum + (c.draftBudget || 0), 0);

    set({ isOptimized: false, isLoading: true });

    const currentBudgets = Object.fromEntries(
      channels.map(c => [c.name, c.draftBudget || 0])
    );

    try {
      const response = await fetch(`${API_BASE_URL}/model/optimize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          total_budget: currentDraftTotal, 
          current_budgets: currentBudgets,
          user_id: user.uid
        }),
      });

      const data = await response.json();

      if (data.status === 'success') {
        const updatedChannels = channels.map(c => {
          const opt = data.results.find((r: any) => 
            r.Channel.toLowerCase() === c.name.toLowerCase()
          );

          if (opt) {
            return { 
              ...c, 
              beforeBudget: opt.BeforeSpend, 
              draftBudget: opt.BeforeSpend,
              beforeImpact: opt.BeforeResp,
              afterBudget: opt.AfterSpend, 
              impact: opt.AfterResp 
            };
          }
          return { ...c, afterBudget: 0, impact: 0 };
        });

        set({
          isOptimized: true,
          channels: updatedChannels,
          isLoading: false,
          // ✅ 修正：入力値ではなく、バックエンドから返った「純粋な合計値」を表示に使う
          totalBudget: currentDraftTotal,
          targetTotalBudget: data.total_optimized_spend,
          summary: {
            totalInitialResponse: data.total_before,
            totalOptimizedResponse: data.total_after,
            totalOptimizedSpend: data.total_optimized_spend, //
            totalLiftPercent: data.total_before > 0 
              ? ((data.total_after / data.total_before) - 1) * 100 
              : 0
          }
        });
      }
    } catch (e) {
      console.error("Optimization Error:", e);
      set({ isLoading: false, modelStatus: 'error' });
    }
  },

  updateChannelMapping: async (id, newName) => {
    set((state) => ({ channels: state.channels.map(c => c.id === id ? { ...c, name: newName } : c) }));
    // 必要に応じて Firestore の organizations/{uid} の mapping を更新する処理を追加
  },

  toggleApiConnection: async (id) => {
    // 既存のコネクタ処理
  }
}));