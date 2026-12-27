"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  Code2,
  Eye,
  EyeOff,
  FileLock2,
  Pencil,
  Plus,
  Printer,
  Search,
  Sparkles,
  Tag,
  Target,
  Trash2,
} from "lucide-react";
import { AiTopicSuggester } from "@/components/AiTopicSuggester";
import { formatGregorianDate } from "@/lib/jalali";
import {
  formatJalaliDate,
  formatJalaliShort,
  getPersianInitials,
  matchClientQuery,
  toPersianDigits,
} from "@/lib/persian";
import type {
  ClientIdentity,
  SessionStatus,
  SessionWithNote,
} from "@/types/clinical";

interface ClientSearchPanelProps {
  clients: ClientIdentity[];
  sessionsWithNotes: SessionWithNote[];
  selectedCode: string | null;
  onSelectCode: (code: string | null) => void;
  onNewSessionForClient: (code: string, suggestedSummary?: string) => void;
  onEditSession: (item: SessionWithNote) => void;
  onDeleteSession: (sessionId: string, clientCode: string) => Promise<void>;
  onSaveTreatmentGoals: (
    clientId: string,
    clientCode: string,
    goals: string
  ) => Promise<void>;
}

const SESSION_TYPE_LABELS: Record<string, string> = {
  in_person: "حضوری",
  online: "آنلاین",
  phone: "تلفنی",
  intake: "ارزیابی اولیه",
};

const SESSION_STATUS_BADGE: Record<
  SessionStatus,
  { label: string; className: string }
> = {
  completed: {
    label: "برگزارشده",
    className: "bg-emerald-50 text-emerald-700",
  },
  scheduled: {
    label: "رزروشده",
    className: "bg-sky-50 text-sky-700",
  },
  cancelled: {
    label: "لغو شده",
    className: "bg-rose-50 text-rose-700",
  },
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function ClientSearchPanel({
  clients,
  sessionsWithNotes,
  selectedCode,
  onSelectCode,
  onNewSessionForClient,
  onEditSession,
  onDeleteSession,
  onSaveTreatmentGoals,
}: ClientSearchPanelProps) {
  const [query, setQuery] = useState("");
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [inspectCipherIds, setInspectCipherIds] = useState<
    Record<string, boolean>
  >({});

  const matchedClients = useMemo(() => {
    return clients
      .map((client) => {
        const match = matchClientQuery(client, query);
        const clientSessions = sessionsWithNotes.filter(
          (s) => s.session.client_code === client.client_code
        );
        return {
          client,
          matchType: match.matchType,
          matched: match.matched,
          sessionCount: clientSessions.length,
          lastSessionDate: clientSessions[0]?.session.session_date ?? null,
          initials: getPersianInitials(client.full_name).spaced,
        };
      })
      .filter((item) => item.matched);
  }, [clients, sessionsWithNotes, query]);

  const activeClient = useMemo(
    () => clients.find((c) => c.client_code === selectedCode) ?? null,
    [clients, selectedCode]
  );

  const activeClientSessions = useMemo(
    () =>
      selectedCode
        ? sessionsWithNotes.filter(
            (s) => s.session.client_code === selectedCode
          )
        : [],
    [sessionsWithNotes, selectedCode]
  );

  const [goalsDraft, setGoalsDraft] = useState(
    activeClient?.treatment_goals ?? ""
  );
  const [editingGoals, setEditingGoals] = useState(false);
  const [savingGoals, setSavingGoals] = useState(false);

  useEffect(() => {
    setGoalsDraft(activeClient?.treatment_goals ?? "");
    setEditingGoals(false);
  }, [activeClient?.id, activeClient?.treatment_goals]);

  function toggleReveal(id: string) {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function toggleCipher(id: string) {
    setInspectCipherIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleSaveGoals() {
    if (!activeClient) return;
    setSavingGoals(true);
    try {
      await onSaveTreatmentGoals(
        activeClient.id,
        activeClient.client_code,
        goalsDraft.trim()
      );
      setEditingGoals(false);
    } finally {
      setSavingGoals(false);
    }
  }

  function handlePrintReferralSummary() {
    if (!activeClient) return;
    const printWin = window.open("", "_blank", "width=840,height=900");
    if (!printWin) return;

    const sessionsHtml = activeClientSessions
      .map((item) => {
        const note = item.decrypted;
        const jDate = formatJalaliDate(item.session.session_date);
        const gDate = formatGregorianDate(item.session.session_date);
        const bodyHtml =
          note?.format === "soap" && note.soap
            ? `<div class="soap">
                <p><strong>S (گزارش مراجع):</strong> ${escapeHtml(note.soap.subjective || "—")}</p>
                <p><strong>O (مشاهدات):</strong> ${escapeHtml(note.soap.objective || "—")}</p>
                <p><strong>A (ارزیابی):</strong> ${escapeHtml(note.soap.assessment || "—")}</p>
                <p><strong>P (برنامه درمان):</strong> ${escapeHtml(note.soap.plan || "—")}</p>
              </div>`
            : `<p>${escapeHtml(note?.freeText || "—")}</p>`;

        return `<section class="card">
          <div class="meta">
            <span><strong>جلسه ${toPersianDigits(item.session.session_number)}</strong> (${SESSION_TYPE_LABELS[item.session.session_type] ?? item.session.session_type})</span>
            <span>${escapeHtml(jDate)} — <span dir="ltr">${escapeHtml(gDate)}</span></span>
          </div>
          <p class="summary">${escapeHtml(note?.summary || "")}</p>
          ${bodyHtml}
          ${note?.homework ? `<p class="hw"><strong>تکلیف / اقدام بعدی:</strong> ${escapeHtml(note.homework)}</p>` : ""}
        </section>`;
      })
      .join("");

    printWin.document.write(`<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>خلاصه بالینی ناشناس — ${escapeHtml(activeClient.client_code)}</title>
  <style>
    body { font-family: Tahoma, sans-serif; color: #1c2826; padding: 28px; line-height: 1.8; }
    header { border-bottom: 2px solid #2b6763; padding-bottom: 12px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: baseline; }
    h1 { font-size: 18px; margin: 0; color: #2b6763; }
    .badge { font-size: 11px; background: #eff4f2; color: #2b6763; padding: 4px 10px; border-radius: 99px; }
    .goals { background: #f5f9f8; border: 1px solid #d6e0dc; border-radius: 10px; padding: 12px 14px; margin-bottom: 18px; font-size: 13px; }
    .card { border: 1px solid #dfe7e4; border-radius: 10px; padding: 14px; margin-bottom: 14px; page-break-inside: avoid; font-size: 12.5px; }
    .meta { display: flex; justify-content: space-between; border-bottom: 1px solid #eef3f1; padding-bottom: 6px; margin-bottom: 8px; color: #526360; }
    .summary { font-weight: bold; margin: 0 0 8px; }
    .soap p { margin: 4px 0; }
    .hw { background: #f2faf8; padding: 8px 10px; border-radius: 8px; margin-top: 8px; }
    footer { margin-top: 24px; font-size: 11px; color: #6b7d79; border-top: 1px solid #dfe7e4; padding-top: 10px; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>خلاصه بالینی ارجاع — کد پرونده: <span dir="ltr">${escapeHtml(activeClient.client_code)}</span></h1>
      <div style="font-size:11px;color:#526360;margin-top:4px;">این گزارش کاملاً بدون نام واقعی، شماره تماس و مشخصات هویتی مراجع تولید شده است.</div>
    </div>
    <span class="badge">سامانه امن سِرّ (نسخه دمو)</span>
  </header>
  <div class="goals">
    <strong>اهداف درمان و نکات کلیدی:</strong>
    <div>${escapeHtml(activeClient.treatment_goals || "ثبت نشده")}</div>
  </div>
  ${sessionsHtml || "<p>جلسه‌ای ثبت نشده است.</p>"}
  <footer>تاریخ تولید گزارش: ${escapeHtml(formatJalaliDate(new Date().toISOString()))} (${escapeHtml(formatGregorianDate(new Date().toISOString()))})</footer>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
    printWin.document.close();
  }

  return (
    <div className="space-y-6">
      {/* Search Bar Card */}
      <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#1c2826]">
              جستجوی سریع مراجع با حروف اختصاری
            </h2>
            <p className="mt-0.5 text-xs text-[#526360]">
              تطبیق حروف اختصاری به‌صورت محلی در مرورگر انجام می‌شود تا نام واقعی
              در کوئری‌های سرور ارسال نشود.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#526360]">
            <span>امتحان کنید:</span>
            {["ح ا", "س م", "CL-001"].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => setQuery(sample)}
                className="rounded-lg border border-[#d6e0dc] bg-[#f6f9f8] px-2.5 py-1 font-medium text-[#2b6763] transition hover:bg-[#e8f2ef]"
              >
                {sample}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#6b7d79]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="حروف اختصاری (مثلاً «ح ا» یا «حا») یا کد مراجع (CL-001) را بنویسید..."
            className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] py-3 pr-10 pl-4 text-sm outline-none transition focus:border-[#2b6763] focus:bg-white"
          />
        </div>

        {/* Matched Clients Grid */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between text-xs text-[#526360]">
            <span>
              نتایج منطبق: {toPersianDigits(matchedClients.length)} پرونده
              {query.trim() && matchedClients.length > 1 && (
                <span className="mr-2 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] text-amber-800">
                  چند مراجع با حروف اختصاری مشابه یافت شد — با کد یا تاریخ آخرین
                  جلسه تفکیک کنید
                </span>
              )}
            </span>
          </div>

          {matchedClients.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d6e0dc] p-6 text-center text-xs text-[#6b7d79]">
              مراجعی با عبارت «{query}» یافت نشد.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {matchedClients.map(
                ({
                  client,
                  initials,
                  sessionCount,
                  lastSessionDate,
                  matchType,
                }) => {
                  const isSelected = selectedCode === client.client_code;
                  const isRevealed = Boolean(revealedIds[client.id]);

                  return (
                    <div
                      key={client.id}
                      onClick={() => onSelectCode(client.client_code)}
                      className={`cursor-pointer rounded-xl border p-4 transition ${
                        isSelected
                          ? "border-[#2b6763] bg-[#f1f7f6] ring-1 ring-[#2b6763]/20"
                          : "border-[#dfe7e4] bg-[#fcfdfd] hover:border-[#a7c2bc] hover:bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e6f0ee] text-sm font-bold text-[#2b6763]">
                            {initials}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span
                                dir="ltr"
                                className="font-mono text-sm font-bold text-[#1c2826]"
                              >
                                {client.client_code}
                              </span>
                              {matchType === "initials" && (
                                <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[10px] font-medium text-teal-700">
                                  تطابق حروف
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[#526360]">
                              {isRevealed ? client.full_name : "هویت مخفی"}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleReveal(client.id);
                          }}
                          title={isRevealed ? "مخفی کردن نام" : "نمایش موقت نام"}
                          className="rounded-lg p-1.5 text-[#6b7d79] transition hover:bg-white hover:text-[#2b6763]"
                        >
                          {isRevealed ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-[#e8efec] pt-2.5 text-[11px] text-[#526360]">
                        <span>
                          {toPersianDigits(sessionCount)} جلسه ثبت‌شده
                        </span>
                        <span>
                          {lastSessionDate
                            ? `آخرین: ${formatJalaliShort(lastSessionDate)}`
                            : "بدون جلسه"}
                        </span>
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </div>
      </div>

      {/* Selected Client Loaded Clinical Profile */}
      {activeClient && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dfe7e4] bg-white px-5 py-4 shadow-2xs">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2b6763] text-sm font-bold text-white">
                {getPersianInitials(activeClient.full_name).spaced}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-[#1c2826]">
                    پرونده بالینی{" "}
                    <span dir="ltr" className="font-mono text-[#2b6763]">
                      {activeClient.client_code}
                    </span>
                  </h3>
                  <span className="rounded-full bg-[#eff4f2] px-2.5 py-0.5 text-[11px] text-[#2b6763]">
                    {toPersianDigits(activeClientSessions.length)} جلسه
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#526360]">
                  یادداشت‌ها با کلید مرورگر رمزگشایی شده‌اند • نام واقعی در این
                  نمای بالینی مخفی است
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintReferralSummary}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6e0dc] bg-white px-3.5 py-2 text-xs font-medium text-[#3b4c49] transition hover:bg-[#f6f9f8]"
              >
                <Printer className="h-3.5 w-3.5 text-[#2b6763]" />
                چاپ خلاصه ارجاع (بدون نام)
              </button>

              <button
                type="button"
                onClick={() => onNewSessionForClient(activeClient.client_code)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2b6763] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#21524f]"
              >
                <Plus className="h-4 w-4" />
                ثبت جلسه جدید برای {activeClient.client_code}
              </button>
            </div>
          </div>

          {/* Pinned Treatment Goals Card */}
          <div className="rounded-2xl border border-[#d7e5e1] bg-[#f8fbfa] p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#21524f]">
                <Target className="h-4 w-4 text-[#2b6763]" />
                اهداف درمان و نکات کلیدی پرونده ({activeClient.client_code})
              </div>
              {!editingGoals ? (
                <button
                  type="button"
                  onClick={() => setEditingGoals(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2b6763] hover:underline"
                >
                  <Pencil className="h-3 w-3" />
                  ویرایش اهداف
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setGoalsDraft(activeClient.treatment_goals ?? "");
                      setEditingGoals(false);
                    }}
                    className="text-[11px] text-[#6b7d79] hover:text-[#1c2826]"
                  >
                    انصراف
                  </button>
                  <button
                    type="button"
                    disabled={savingGoals}
                    onClick={handleSaveGoals}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#2b6763] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#21524f]"
                  >
                    <Check className="h-3 w-3" />
                    {savingGoals ? "ذخیره..." : "ذخیره"}
                  </button>
                </div>
              )}
            </div>

            {editingGoals ? (
              <textarea
                rows={2}
                value={goalsDraft}
                onChange={(e) => setGoalsDraft(e.target.value)}
                placeholder="رویکرد درمانی، اهداف کلیدی و نکات پیگیری این مراجع..."
                className="w-full rounded-xl border border-[#c9dbd5] bg-white p-2.5 text-xs leading-6 outline-none focus:border-[#2b6763]"
              />
            ) : (
              <p className="text-xs leading-6 text-[#344945]">
                {activeClient.treatment_goals ||
                  "هنوز هدف درمانی ثبت نشده است. برای افزودن روی «ویرایش اهداف» کلیک کنید."}
              </p>
            )}
          </div>

          {/* AI Topic Suggester */}
          <AiTopicSuggester
            key={activeClient.client_code}
            clientCode={activeClient.client_code}
            sessions={activeClientSessions}
            onApplyToNewSession={(topicTitle) =>
              onNewSessionForClient(
                activeClient.client_code,
                `محور پیشنهادی جلسه: ${topicTitle}`
              )
            }
          />

          {/* Previous Sessions Timeline */}
          <div className="space-y-3">
            <h4 className="flex items-center gap-2 text-sm font-bold text-[#1c2826]">
              <FileLock2 className="h-4 w-4 text-[#2b6763]" />
              سوابق جلسات و یادداشت‌های رمزگشایی‌شده ({activeClient.client_code})
            </h4>

            {activeClientSessions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#d6e0dc] bg-white p-8 text-center text-xs text-[#6b7d79]">
                هنوز جلسه‌ای برای این کد مراجع ثبت نشده است.
              </div>
            ) : (
              activeClientSessions.map((item) => {
                const showCipher = Boolean(inspectCipherIds[item.session.id]);
                const note = item.decrypted;
                const statusInfo = item.session.session_status
                  ? SESSION_STATUS_BADGE[item.session.session_status]
                  : null;

                return (
                  <div
                    key={item.session.id}
                    className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf2f0] pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-[#eaf2f0] px-2.5 py-1 text-xs font-bold text-[#2b6763]">
                          جلسه {toPersianDigits(item.session.session_number)}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-[#526360]">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatJalaliDate(item.session.session_date)}
                        </span>
                        <span
                          dir="ltr"
                          className="text-[11px] text-[#8ea09c]"
                        >
                          ({formatGregorianDate(item.session.session_date)})
                        </span>
                        {item.session.session_time && (
                          <span className="flex items-center gap-1 rounded-md bg-[#f5f8f7] px-2 py-0.5 text-[11px] text-[#526360]">
                            <Clock className="h-3 w-3" />
                            <span dir="ltr" className="font-mono">
                              {item.session.session_time}
                            </span>
                            {item.session.timezone_label && (
                              <span>• {item.session.timezone_label}</span>
                            )}
                          </span>
                        )}
                        {statusInfo && (
                          <span
                            className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${statusInfo.className}`}
                          >
                            {statusInfo.label}
                          </span>
                        )}
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                          {SESSION_TYPE_LABELS[item.session.session_type] ??
                            item.session.session_type}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleCipher(item.session.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d6e0dc] px-2.5 py-1 text-[11px] font-medium text-[#526360] transition hover:bg-[#f6f9f8] hover:text-[#2b6763]"
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          {showCipher ? "متن رمزگشایی‌شده" : "مشاهده Ciphertext"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditSession(item)}
                          title="ویرایش یادداشت"
                          className="rounded-lg border border-[#d6e0dc] p-1.5 text-[#526360] transition hover:bg-[#eff4f2] hover:text-[#2b6763]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (
                              window.confirm(
                                `جلسه شماره ${item.session.session_number} حذف شود؟`
                              )
                            ) {
                              await onDeleteSession(
                                item.session.id,
                                item.session.client_code
                              );
                            }
                          }}
                          title="حذف جلسه"
                          className="rounded-lg border border-[#d6e0dc] p-1.5 text-[#6b7d79] transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {showCipher ? (
                      <div
                        className="mt-3 rounded-xl bg-slate-900 p-4 text-left font-mono text-[11px] text-emerald-300"
                        dir="ltr"
                      >
                        <div className="mb-1 text-slate-400">
                          {
                            "// Stored in Supabase clinical_notes (Zero-Knowledge AES-GCM-256)"
                          }
                        </div>
                        <div>
                          <span className="text-sky-300">algorithm:</span>{" "}
                          {item.encryptedNote.encryption_version}
                        </div>
                        <div>
                          <span className="text-sky-300">iv:</span>{" "}
                          {item.encryptedNote.iv}
                        </div>
                        <div className="mt-1 break-all">
                          <span className="text-sky-300">ciphertext:</span>{" "}
                          {item.encryptedNote.ciphertext}
                        </div>
                      </div>
                    ) : note ? (
                      <div className="mt-3 space-y-3 text-xs leading-6 text-[#2c3a37]">
                        {note.summary && (
                          <p className="font-semibold text-[#1c2826]">
                            {note.summary}
                          </p>
                        )}

                        {note.format === "soap" && note.soap ? (
                          <div className="grid gap-2.5 md:grid-cols-2">
                            <div className="rounded-xl bg-[#f8fbfa] p-3">
                              <span className="mb-1 block text-[11px] font-bold text-[#2b6763]">
                                S — گزارش مراجع
                              </span>
                              <p>{note.soap.subjective || "—"}</p>
                            </div>
                            <div className="rounded-xl bg-[#f8fbfa] p-3">
                              <span className="mb-1 block text-[11px] font-bold text-[#2b6763]">
                                O — مشاهدات بالینی
                              </span>
                              <p>{note.soap.objective || "—"}</p>
                            </div>
                            <div className="rounded-xl bg-[#f8fbfa] p-3">
                              <span className="mb-1 block text-[11px] font-bold text-[#2b6763]">
                                A — ارزیابی و تحلیل
                              </span>
                              <p>{note.soap.assessment || "—"}</p>
                            </div>
                            <div className="rounded-xl bg-[#f8fbfa] p-3">
                              <span className="mb-1 block text-[11px] font-bold text-[#2b6763]">
                                P — برنامه درمان
                              </span>
                              <p>{note.soap.plan || "—"}</p>
                            </div>
                          </div>
                        ) : (
                          <div className="rounded-xl bg-[#f8fbfa] p-3.5 whitespace-pre-wrap">
                            {note.freeText}
                          </div>
                        )}

                        {note.homework && (
                          <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-3">
                            <span className="mb-1 flex items-center gap-1 text-[11px] font-bold text-[#21524f]">
                              <Sparkles className="h-3.5 w-3.5" />
                              تکلیف / اقدام بعدی:
                            </span>
                            <p>{note.homework}</p>
                          </div>
                        )}

                        {item.session.summary_tags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <Tag className="h-3.5 w-3.5 text-[#6b7d79]" />
                            {item.session.summary_tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-[#eff4f2] px-2.5 py-0.5 text-[11px] text-[#455c58]"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="mt-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
                        خطا در رمزگشایی این یادداشت با کلید فعلی.
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
