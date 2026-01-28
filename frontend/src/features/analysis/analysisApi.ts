import { db } from "@/lib/firebase"; // Firebase初期化ファイルのパスに合わせて調整してください
import { doc, getDoc } from "firebase/firestore";

/**
 * Firestoreから指定したユーザーの最新の分析サマリーデータを取得する
 */
export async function getLatestAnalysisData(userId: string) {
  try {
    const docRef = doc(db, "organizations", userId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const data = docSnap.data();
      // Python側で最新1ヶ月分として保存した summary_data を返す
      return data.latestAnalysis?.summary_data || null;
    }
    return null;
  } catch (error) {
    console.error("データ取得エラー:", error);
    return null;
  }
}