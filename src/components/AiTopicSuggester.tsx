"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Shield,
  Sparkles,
  MessageSquareQuote,
} from "lucide-react";
import type {
  AiSuggestionResponse,
  SessionWithNote,
} from "@/types/clinical";

interface AiTopicSuggesterProps {
  clientCode: string;
  sessions: SessionWithNote[];
  onApplyToNewSession?: (topicTitle: string) => void;
}

const PRIORITY_STYLES = {
  high: "bg-teal-50 text-teal-800 border-teal-200",
  medium: "bg-slate-100 text-slate-700 border-slate-200",
  low: "bg-stone-100 text-stone-600 border-stone-200",
};

const PRIORITY_LABELS = {
  high: "اولویت بالا",
  medium: "اولویت متوسط",
  low: "پیشنهاد تکمیلی",
};

export function AiTopicSuggester({
  clientCode,
  sessions,
  onApplyToNewSession,
}: AiTopicSuggesterProps) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AiSuggestionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function requestSuggestions() {
    setError(null);
    setLoading(true);

    try {
      // Strictly de-identified payload: NO name, NO phone, NO birth date, NO client code
      const deidentified = sessions
        .filter((s) => s.decrypted)
        .slice(0, 5)
        .map((s) => ({
          sessionNumber: s.session.session_number,
          sessionType: s.session.session_type,
          tags: s.session.summary_tags,
          summary: s.decrypted?.summary ?? "",
          planOrFocus:
            s.decrypted?.format === "soap"
              ? `${s.decrypted.soap?.assessment ?? ""} ${s.decrypted.soap?.plan ?? ""}`.trim()
              : (s.decrypted?.freeText ?? "").slice(0, 260),
          homework: s.decrypted?.homework ?? "",
        }));

      if (deidentified.length === 0) {
        setError("یادداشت رمزگشایی‌شده‌ای برای تحلیل وجود ندارد.");
        setLoading(false);
        return;
      }

      const res = await fetch("/api/suggest-topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessions: deidentified }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "خطا در ارتباط با API پیشنهاد موضوع");
      }

      setResult(data as AiSuggestionResponse);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "خطای غیرمنتظره در تحلیل جلسات"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-2xl border border-teal-200/70 bg-gradient-to-l from-teal-50/60 via-white to-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2b6763] text-white">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#1c2826]">
                پیشنهاد هوشمند موضوع جلسه بعدی ({clientCode})
              </h3>
              <p className="text-xs text-[#526360]">
                بر اساس سوابق جلسات قبلی و تکالیف ثبت‌شده
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={requestSuggestions}
          disabled={loading || sessions.length === 0}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2b6763] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#21524f] disabled:opacity-50"
        >
          {loading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              در حال تحلیل خلاصه جلسات...
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" />
              {result ? "تولید مجدد پیشنهاد" : "دریافت پیشنهاد موضوع (API)"}
            </>
          )}
        </button>
      </div>

      <div className="mt-3 flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2 text-[11px] leading-5 text-slate-600">
        <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2b6763]" />
        <span>
          <strong>اصل حریم خصوصی (Opt-in):</strong> این قابلیت فقط با درخواست
          دستی شما اجرا می‌شود و صرفاً خلاصه ناشناس‌شده (بدون نام، شماره تماس یا
          کد مراجع) را به API ارسال می‌کند.
        </span>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {error}
        </div>
      )}

      {result && (
        <div className="mt-4 space-y-3">
          {result.homeworkFollowUp && (
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3 text-xs text-emerald-950">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                پیگیری تکلیف جلسه قبل:
              </div>
              <p className="leading-6">{result.homeworkFollowUp}</p>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {result.topics.map((topic, idx) => (
              <div
                key={idx}
                className="flex flex-col justify-between rounded-xl border border-[#dfe7e4] bg-white p-3.5 shadow-2xs"
              >
                <div>
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <h4 className="text-xs font-bold text-[#1c2826]">
                      {topic.title}
                    </h4>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${PRIORITY_STYLES[topic.priority]}`}
                    >
                      {PRIORITY_LABELS[topic.priority]}
                    </span>
                  </div>
                  <p className="text-xs leading-5 text-[#526360]">
                    {topic.rationale}
                  </p>
                  <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-[#f6f9f8] p-2.5 text-[11px] leading-5 text-[#2b524f]">
                    <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2b6763]" />
                    <span>«{topic.suggestedQuestion}»</span>
                  </div>
                </div>

                {onApplyToNewSession && (
                  <button
                    type="button"
                    onClick={() => onApplyToNewSession(topic.title)}
                    className="mt-3 self-end text-[11px] font-medium text-[#2b6763] hover:underline"
                  >
                    استفاده در یادداشت جلسه جدید ←
                  </button>
                )}
              </div>
            ))}
          </div>

          <p className="text-[11px] text-[#6b7d79]">{result.privacyNote}</p>
        </div>
      )}
    </div>
  );
}
