"use client";

import { Info, ShieldAlert } from "lucide-react";

interface DemoBannerProps {
  mode?: "demo" | "supabase";
}

export function DemoBanner({ mode = "demo" }: DemoBannerProps) {
  return (
    <div className="border-b border-amber-200/80 bg-amber-50/90 px-4 py-2 text-xs text-amber-900">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>نسخه نمایشی (Demo):</strong> این سامانه با داده‌های فرضی برای
            ارزیابی طراحی شده است. لطفاً از وارد کردن اطلاعات واقعی مراجعان
            خودداری فرمایید.
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-amber-800/90">
          <Info className="h-3.5 w-3.5" />
          <span>
            {mode === "supabase"
              ? "متصل به Supabase (RLS فعال)"
              : "حالت دمو محلی با رمزنگاری واقعی AES-GCM"}
          </span>
        </div>
      </div>
    </div>
  );
}
