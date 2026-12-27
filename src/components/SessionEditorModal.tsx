"use client";

import { useState } from "react";
import { Lock, ShieldCheck, X } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { formatGregorianYmd } from "@/lib/jalali";
import { localYmdToIsoNoon } from "@/lib/persian";
import type {
  ClientIdentity,
  DecryptedNotePayload,
  NoteFormat,
  SessionStatus,
  SessionType,
  SessionWithNote,
} from "@/types/clinical";

export interface SessionSaveInput {
  client_code: string;
  session_number: number;
  session_date: string;
  session_time: string;
  timezone_label: string;
  session_status: SessionStatus;
  session_type: SessionType;
  summary_tags: string[];
}

interface SessionEditorModalProps {
  clients: ClientIdentity[];
  existingSessions: SessionWithNote[];
  editingItem?: SessionWithNote | null;
  initialClientCode?: string | null;
  initialSummary?: string;
  initialDate?: string;
  onClose: () => void;
  onSave: (
    sessionInput: SessionSaveInput,
    payload: DecryptedNotePayload,
    editingSessionId?: string
  ) => Promise<void>;
}

const TIMEZONE_OPTIONS = [
  "تهران (IRST)",
  "اروپا مرکزی (CET)",
  "لندن (GMT/BST)",
  "شرق آمریکا (EST/EDT)",
  "غرب آمریکا (PST/PDT)",
  "تورنتو (EST/EDT)",
  "استرالیا (AEST)",
];

export function SessionEditorModal({
  clients,
  existingSessions,
  editingItem,
  initialClientCode,
  initialSummary = "",
  initialDate,
  onClose,
  onSave,
}: SessionEditorModalProps) {
  const isEditing = Boolean(editingItem);
  const defaultCode =
    editingItem?.session.client_code ||
    initialClientCode ||
    clients[0]?.client_code ||
    "CL-001";

  const [clientCode, setClientCode] = useState(defaultCode);
  const [sessionDate, setSessionDate] = useState(() => {
    if (editingItem) {
      const d = new Date(editingItem.session.session_date);
      return formatGregorianYmd(d.getFullYear(), d.getMonth() + 1, d.getDate());
    }
    if (initialDate) return initialDate;
    const now = new Date();
    return formatGregorianYmd(
      now.getFullYear(),
      now.getMonth() + 1,
      now.getDate()
    );
  });
  const [sessionTime, setSessionTime] = useState(
    editingItem?.session.session_time || "16:00"
  );
  const [timezoneLabel, setTimezoneLabel] = useState(
    editingItem?.session.timezone_label || "تهران (IRST)"
  );
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>(
    editingItem?.session.session_status || "completed"
  );
  const [sessionType, setSessionType] = useState<SessionType>(
    editingItem?.session.session_type || "in_person"
  );
  const [format, setFormat] = useState<NoteFormat>(
    editingItem?.decrypted?.format || "soap"
  );
  const [summary, setSummary] = useState(
    editingItem?.decrypted?.summary || initialSummary
  );
  const [tagsInput, setTagsInput] = useState(
    editingItem?.session.summary_tags.join("، ") || ""
  );
  const [subjective, setSubjective] = useState(
    editingItem?.decrypted?.soap?.subjective || ""
  );
  const [objective, setObjective] = useState(
    editingItem?.decrypted?.soap?.objective || ""
  );
  const [assessment, setAssessment] = useState(
    editingItem?.decrypted?.soap?.assessment || ""
  );
  const [plan, setPlan] = useState(editingItem?.decrypted?.soap?.plan || "");
  const [freeText, setFreeText] = useState(
    editingItem?.decrypted?.freeText || ""
  );
  const [homework, setHomework] = useState(
    editingItem?.decrypted?.homework || ""
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sessionNumber = isEditing
    ? editingItem!.session.session_number
    : existingSessions
        .filter((s) => s.session.client_code === clientCode)
        .reduce((max, s) => Math.max(max, s.session.session_number), 0) + 1;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!summary.trim()) {
      setError("لطفاً یک خلاصه کوتاه برای جلسه وارد کنید.");
      return;
    }

    const tags = tagsInput
      .split(/[،,]/)
      .map((t) => t.trim())
      .filter(Boolean);

    const payload: DecryptedNotePayload =
      format === "soap"
        ? {
            format: "soap",
            summary: summary.trim(),
            soap: {
              subjective: subjective.trim(),
              objective: objective.trim(),
              assessment: assessment.trim(),
              plan: plan.trim(),
            },
            homework: homework.trim(),
          }
        : {
            format: "free",
            summary: summary.trim(),
            freeText: freeText.trim(),
            homework: homework.trim(),
          };

    setSaving(true);
    try {
      await onSave(
        {
          client_code: clientCode,
          session_number: sessionNumber,
          session_date: localYmdToIsoNoon(sessionDate),
          session_time: sessionTime,
          timezone_label: timezoneLabel,
          session_status: sessionStatus,
          session_type: sessionType,
          summary_tags: tags,
        },
        payload,
        editingItem?.session.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "خطا در ذخیره‌سازی یادداشت"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#dfe7e4] bg-white p-6 shadow-xl">
        <div className="mb-5 flex items-center justify-between border-b border-[#edf2f0] pb-4">
          <div>
            <h2 className="text-base font-bold text-[#1c2826]">
              {isEditing
                ? `ویرایش یادداشت جلسه ${sessionNumber} (${clientCode})`
                : "ثبت یادداشت جلسه بالینی جدید"}
            </h2>
            <p className="mt-0.5 text-xs text-[#526360]">
              فقط با کد مراجع لینک می‌شود و پیش از ذخیره با AES-GCM رمزنگاری
              می‌گردد.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-[#6b7d79] transition hover:bg-[#f4f7f6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                کد مراجع (بدون نام واقعی)
              </label>
              <select
                value={clientCode}
                disabled={isEditing}
                onChange={(e) => setClientCode(e.target.value)}
                dir="ltr"
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 font-mono text-sm outline-none focus:border-[#2b6763] disabled:opacity-60"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.client_code}>
                    {c.client_code}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                تاریخ جلسه (شمسی / میلادی)
              </label>
              <JalaliDatePicker
                value={sessionDate}
                onChange={setSessionDate}
                valueFormat="iso"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                ساعت جلسه
              </label>
              <input
                type="time"
                dir="ltr"
                value={sessionTime}
                onChange={(e) => setSessionTime(e.target.value)}
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-center text-xs outline-none focus:border-[#2b6763]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                نوع جلسه (شماره {sessionNumber})
              </label>
              <select
                value={sessionType}
                onChange={(e) => setSessionType(e.target.value as SessionType)}
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-xs outline-none focus:border-[#2b6763]"
              >
                <option value="in_person">حضوری</option>
                <option value="online">آنلاین</option>
                <option value="phone">تلفنی</option>
                <option value="intake">ارزیابی اولیه</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                وضعیت جلسه
              </label>
              <select
                value={sessionStatus}
                onChange={(e) =>
                  setSessionStatus(e.target.value as SessionStatus)
                }
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-xs outline-none focus:border-[#2b6763]"
              >
                <option value="completed">برگزارشده</option>
                <option value="scheduled">رزروشده (آینده)</option>
                <option value="cancelled">لغو شده</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                منطقه زمانی (مراجع داخل/خارج)
              </label>
              <select
                value={timezoneLabel}
                onChange={(e) => setTimezoneLabel(e.target.value)}
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-xs outline-none focus:border-[#2b6763]"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
              خلاصه موضوع جلسه
            </label>
            <input
              type="text"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="مثلاً: مرور تمرین اضطراب و شروع مهارت مرزبندی..."
              required
              className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3.5 py-2.5 text-sm outline-none focus:border-[#2b6763] focus:bg-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
              برچسب‌های غیرهویتی (با ویرگول جدا کنید)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="مثلاً: اضطراب شغلی، بهداشت خواب، CBT"
              className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3.5 py-2 text-xs outline-none focus:border-[#2b6763] focus:bg-white"
            />
          </div>

          {/* Format Toggle */}
          <div className="flex rounded-xl bg-[#eff4f2] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setFormat("soap")}
              className={`flex-1 rounded-lg py-2 transition ${
                format === "soap"
                  ? "bg-white text-[#2b6763] shadow-2xs"
                  : "text-[#526360]"
              }`}
            >
              قالب ساختاریافته SOAP
            </button>
            <button
              type="button"
              onClick={() => setFormat("free")}
              className={`flex-1 rounded-lg py-2 transition ${
                format === "free"
                  ? "bg-white text-[#2b6763] shadow-2xs"
                  : "text-[#526360]"
              }`}
            >
              یادداشت متن آزاد
            </button>
          </div>

          {format === "soap" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#2b6763]">
                  S — گزارش مراجع (Subjective)
                </label>
                <textarea
                  rows={3}
                  value={subjective}
                  onChange={(e) => setSubjective(e.target.value)}
                  placeholder="احساسات، شکایات و نقل‌قول‌های کلیدی..."
                  className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] p-3 text-xs leading-6 outline-none focus:border-[#2b6763] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#2b6763]">
                  O — مشاهدات بالینی (Objective)
                </label>
                <textarea
                  rows={3}
                  value={objective}
                  onChange={(e) => setObjective(e.target.value)}
                  placeholder="وضعیت ظاهر، خلق، لحن گفتار، تعامل..."
                  className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] p-3 text-xs leading-6 outline-none focus:border-[#2b6763] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#2b6763]">
                  A — ارزیابی (Assessment)
                </label>
                <textarea
                  rows={3}
                  value={assessment}
                  onChange={(e) => setAssessment(e.target.value)}
                  placeholder="تحلیل بالینی، الگوهای شناسایی‌شده، روند پیشرفت..."
                  className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] p-3 text-xs leading-6 outline-none focus:border-[#2b6763] focus:bg-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#2b6763]">
                  P — برنامه درمان (Plan)
                </label>
                <textarea
                  rows={3}
                  value={plan}
                  onChange={(e) => setPlan(e.target.value)}
                  placeholder="مداخلات جلسه بعد، تکنیک‌های پیشنهادی..."
                  className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] p-3 text-xs leading-6 outline-none focus:border-[#2b6763] focus:bg-white"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#2b6763]">
                متن یادداشت بالینی
              </label>
              <textarea
                rows={6}
                value={freeText}
                onChange={(e) => setFreeText(e.target.value)}
                placeholder="یادداشت کامل جلسه را اینجا بنویسید..."
                className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] p-3.5 text-xs leading-6 outline-none focus:border-[#2b6763] focus:bg-white"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
              تکالیف و اقدامات بعدی
            </label>
            <textarea
              rows={2}
              value={homework}
              onChange={(e) => setHomework(e.target.value)}
              placeholder="تمرین‌ها یا مواردی که مراجع تا جلسه بعد انجام می‌دهد..."
              className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] p-3 text-xs leading-6 outline-none focus:border-[#2b6763] focus:bg-white"
            />
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-teal-50/70 px-3.5 py-2.5 text-[11px] text-[#21524f]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              متن این یادداشت پیش از ذخیره با{" "}
              <span dir="ltr" className="font-mono font-semibold">
                Web Crypto AES-GCM 256-bit
              </span>{" "}
              و IV جدید در مرورگر رمزنگاری می‌شود.
            </span>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#d6e0dc] px-4 py-2.5 text-xs font-medium text-[#526360] hover:bg-[#f6f9f8]"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2b6763] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#21524f] disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" />
              {saving
                ? "در حال رمزنگاری و ذخیره..."
                : isEditing
                  ? "ذخیره تغییرات و بازرمزنگاری"
                  : "رمزنگاری و ذخیره یادداشت"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
