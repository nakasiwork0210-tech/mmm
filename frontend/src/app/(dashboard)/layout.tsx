// src/app/(dashboard)/layout.tsx
import { Sidebar } from "@/components/layout/Sidebar";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#f8fafc]">
      {/* サイドバーはここでのみ呼び出す */}
      <Sidebar />
      
      <main className="flex-1 overflow-y-auto">
        {/* 元々のレイアウトにあった余白や最大幅の設定を維持 */}
        <div className="mx-auto max-w-[1400px] px-12 py-10 space-y-8">
          {children}
        </div>
      </main>
    </div>
  );
}