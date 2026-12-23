"use client";

import { useState } from "react";
import { KeyRound, Lock, LogOut } from "lucide-react";
import { unlockVaultWithPin } from "@/lib/storage";

interface AutoLockOverlayProps {
  reason: "inactivity" | "manual";
  onUnlock: (key: CryptoKey) => void;
  onLogout: () => void;
}

export function AutoLockOverlay({
  reason,
  onUnlock,
  onLogout,
}: AutoLockOverlayProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { key } = await unlockVaultWithPin(pin.trim());
      setPin("");
      onUnlock(key);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "پین‌کد نادرست است."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 px-4 backdrop-blur-md">
      <div className="w-full max-w-sm rounded-2xl border border-[#dfe7e4] bg-white p-6 shadow-xl">
        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf2f0] text-[#2b6763]">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-[#1c2826]">صفحه قفل شده است</h2>
          <p className="mt-1 text-xs leading-5 text-[#526360]">
            {reason === "inactivity"
              ? "به‌دلیل عدم فعالیت، کلید رمزنگاری از حافظه پاک شد. برای ادامه پین‌کد خود را وارد کنید."
              : "صفحه به‌صورت دستی قفل شد و داده‌های بالینی از دید پنهان شدند."}
          </p>
        </div>

        <form onSubmit={handleUnlock} className="space-y-3.5">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#3b4c49]">
              <KeyRound className="h-3.5 w-3.5" />
              پین‌کد بازگشایی (در دمو: ۱۲۳۴)
            </label>
            <input
              type="password"
              dir="ltr"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3.5 py-2.5 text-center text-base tracking-widest outline-none focus:border-[#2b6763] focus:bg-white"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !pin.trim()}
            className="w-full rounded-xl bg-[#2b6763] py-2.5 text-sm font-semibold text-white transition hover:bg-[#21524f] disabled:opacity-60"
          >
            {loading ? "در حال بررسی کلید..." : "بازگشایی پرونده‌ها"}
          </button>
        </form>

        <button
          type="button"
          onClick={onLogout}
          className="mt-4 flex w-full items-center justify-center gap-1.5 text-xs text-[#6b7d79] transition hover:text-rose-600"
        >
          <LogOut className="h-3.5 w-3.5" />
          خروج کامل از حساب
        </button>
      </div>
    </div>
  );
}
