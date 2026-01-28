"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, SlidersHorizontal, Database, Building2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import Image from "next/image";

const menuItems = [
  { name: "分析ダッシュボード", href: "/analysis", icon: BarChart3, desc: "ROI・貢献度可視化" },
  { name: "予算シミュレーター", href: "/simulator", icon: SlidersHorizontal, desc: "最適配分の算出" },
  { name: "データ管理", href: "/data", icon: Database, desc: "API連携・取込" },
];

export function Sidebar() {
  const pathname = usePathname();
  const [companyName, setCompanyName] = useState<string>("読み込み中...");

  useEffect(() => {
    const fetchCompanyName = async () => {
      const user = auth.currentUser;
      if (user) {
        try {
          const docRef = doc(db, "organizations", user.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setCompanyName(docSnap.data().companyName);
          }
        } catch (error) {
          console.error("会社名の取得に失敗:", error);
          setCompanyName("不明な組織");
        }
      }
    };
    fetchCompanyName();
  }, []);

  return (
    // 背景を中くらいのグレー (bg-slate-200) に設定
    <aside className="flex h-full w-72 flex-col border-r bg-slate-200 text-slate-700 overflow-hidden">
      
      {/* 1. 上部：ロゴエリア (左上配置) */}
      <div className="pl-6 pb-4">
        <div className="flex justify-start items-center mb-2 bg-slate-200">
          <Image 
            src="/logo.png" 
            alt="FutureCast Logo" 
            width={150} 
            height={40} 
            priority
          />
        </div>
        <p className="text-[10px] text-slate-500 uppercase tracking-[0.2em] font-bold">
          Decision Platform
        </p>
      </div>
      
      {/* 2. メインメニュー */}
      <nav className="flex-1 px-4 space-y-1 mt-4">
        {menuItems.map((item) => {
          const isActive = pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex flex-col rounded-xl px-4 py-3 transition-all",
                isActive 
                  ? "bg-white text-blue-600 shadow-sm border border-slate-300/50" 
                  : "hover:bg-slate-300/50 hover:text-slate-900"
              )}
            >
              <div className="flex items-center">
                <item.icon className={cn("mr-3 h-5 w-5", isActive ? "text-blue-600" : "text-slate-500")} />
                <span className="font-bold text-sm">{item.name}</span>
              </div>
              <span className="text-[11px] ml-8 text-slate-500 group-hover:text-slate-600">{item.desc}</span>
            </Link>
          );
        })}
      </nav>

      {/* 3. 下部：組織情報 & コピーライト (背景に馴染ませる) */}
      <div className="mt-auto p-6 space-y-4">
        
        {/* Organization情報: 背景のグレーに馴染ませる */}
        <div className="flex items-center gap-3 py-2 px-1">
          <div className="bg-slate-300/50 p-2 rounded-lg">
            <Building2 className="h-4 w-4 text-slate-600" />
          </div>
          <div className="overflow-hidden">
            <p className="text-[10px] text-slate-500 font-bold uppercase tracking-tight">Organization</p>
            <p className="text-sm font-bold text-slate-900 truncate leading-tight" title={companyName}>
              {companyName}
            </p>
          </div>
        </div>

        {/* コピーライト */}
        <div className="pt-2 border-t border-slate-300/50">
          <p className="text-[9px] text-slate-500 text-center uppercase tracking-widest">
            © 2026 FutureCast LLC.
          </p>
        </div>
      </div>
    </aside>
  );
}