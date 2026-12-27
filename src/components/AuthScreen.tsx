"use client";

import { useState } from "react";
import { KeyRound, Lock, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
import { DemoBanner } from "@/components/DemoBanner";
import { normalizeDigits } from "@/lib/persian";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import {
  clearLocalVault,
  initializeVaultAndSeed,
  type VaultMeta,
} from "@/lib/storage";

interface AuthScreenProps {
  onAuthenticated: (payload: {
    key: CryptoKey;
    meta: VaultMeta;
  }) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [email, setEmail] = useState("therapist@serr.demo");
  const [password, setPassword] = useState("demo1234");
  const [pin, setPin] = useState("1234");
  const [useSupabase, setUseSupabase] = useState(isSupabaseConfigured);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleLogin(e: React.FormEvent, forceDemo = false) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const activePin = forceDemo ? "1234" : normalizeDigits(pin.trim());
    const activeEmail = forceDemo ? "therapist@serr.demo" : email.trim();
    const mode: "demo" | "supabase" =
      !forceDemo && useSupabase && isSupabaseConfigured ? "supabase" : "demo";

    if (activePin.length < 4) {
      setError("پین‌کد / کلید رمزنگاری باید حداقل ۴ کاراکتر باشد.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "supabase") {
        const supabase = getSupabaseClient();
        if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: activeEmail,
          password,
        });
        if (authError) {
          throw new Error(`خطای احراز هویت Supabase: ${authError.message}`);
        }
      }

      const result = await initializeVaultAndSeed(
        activePin,
        activeEmail,
        mode,
        5,
        forceDemo
      );
      onAuthenticated(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "ورود با خطا مواجه شد."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleResetDemo() {
    clearLocalVault();
    setError(null);
    setPin("1234");
    setEmail("therapist@serr.demo");
    setNotice("داده‌های دمو با موفقیت بازنشانی شدند (پین پیش‌فرض: ۱۲۳۴).");
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f7f6]">
      <DemoBanner mode={useSupabase ? "supabase" : "demo"} />

      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-[#dfe7e4] bg-white p-7 shadow-sm">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf2f0] text-[#2b6763]">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-xl font-bold text-[#1c2826]">
              سِرّ | فضای کار امن تراپیست
            </h1>
            <p className="mt-1.5 text-sm text-[#526360]">
              پرونده بالینی تک‌کاربره با جداسازی هویت و رمزنگاری سمت کلاینت
            </p>
          </div>

          <form onSubmit={(e) => handleLogin(e, false)} className="space-y-4">
            {isSupabaseConfigured && (
              <div className="flex rounded-xl bg-[#eff4f2] p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setUseSupabase(true)}
                  className={`flex-1 rounded-lg py-2 transition ${
                    useSupabase
                      ? "bg-white text-[#2b6763] shadow-xs"
                      : "text-[#526360]"
                  }`}
                >
                  ورود با Supabase
                </button>
                <button
                  type="button"
                  onClick={() => setUseSupabase(false)}
                  className={`flex-1 rounded-lg py-2 transition ${
                    !useSupabase
                      ? "bg-white text-[#2b6763] shadow-xs"
                      : "text-[#526360]"
                  }`}
                >
                  حالت دمو محلی
                </button>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3b4c49]">
                ایمیل تراپیست
              </label>
              <input
                type="email"
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3.5 py-2.5 text-left text-sm outline-none transition focus:border-[#2b6763] focus:bg-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#3b4c49]">
                رمز عبور حساب
              </label>
              <input
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3.5 py-2.5 text-left text-sm outline-none transition focus:border-[#2b6763] focus:bg-white"
              />
            </div>

            <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3.5">
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#21524f]">
                <KeyRound className="h-3.5 w-3.5" />
                پین‌کد / کلید رمزنگاری یادداشت‌ها (Zero-Knowledge)
              </label>
              <input
                type="password"
                dir="ltr"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="مثلاً 1234"
                required
                className="w-full rounded-lg border border-teal-200/80 bg-white px-3 py-2 text-left text-sm outline-none focus:border-[#2b6763]"
              />
              <p className="mt-1.5 text-[11px] leading-5 text-[#49635f]">
                این کلید هرگز به سرور ارسال نمی‌شود و برای رمزنگاری{" "}
                <span dir="ltr" className="font-mono">
                  AES-GCM 256-bit
                </span>{" "}
                در مرورگر و بازگشایی قفل خودکار استفاده می‌شود.
              </p>
            </div>

            {notice && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
                {notice}
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2b6763] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#21524f] disabled:opacity-60"
            >
              <Lock className="h-4 w-4" />
              {loading ? "در حال آماده‌سازی کلید امن..." : "ورود به فضای امن"}
            </button>
          </form>

          <div className="mt-4 border-t border-[#ebf0ee] pt-4">
            <button
              type="button"
              disabled={loading}
              onClick={(e) => handleLogin(e, true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#d6e0dc] bg-[#f7faf9] px-4 py-2.5 text-xs font-medium text-[#2b6763] transition hover:bg-[#edf4f2]"
            >
              <Sparkles className="h-4 w-4" />
              ورود سریع به نسخه دمو با ۳ مراجع فرضی (پین: ۱۲۳۴)
            </button>
            <div className="mt-3 flex items-center justify-between text-[11px] text-[#6b7d79]">
              <span className="flex items-center gap-1">
                <UserCheck className="h-3.5 w-3.5" />
                حالت تک‌کاربره + قفل خودکار
              </span>
              <button
                type="button"
                onClick={handleResetDemo}
                className="text-[#2b6763] underline-offset-2 hover:underline"
              >
                بازنشانی داده‌های دمو
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
