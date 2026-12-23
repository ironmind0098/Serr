"use client";

import { useState } from "react";
import {
  Clock,
  Download,
  FileJson,
  History,
  KeyRound,
  Lock,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { createEncryptedBackup, openEncryptedBackup } from "@/lib/crypto";
import { formatJalaliDate, toPersianDigits } from "@/lib/persian";
import type {
  AuditLogEntry,
  ClientIdentity,
  ClinicalSession,
  DecryptedNotePayload,
  EncryptedBackupFile,
  SessionWithNote,
} from "@/types/clinical";

interface BackupSecurityViewProps {
  clients: ClientIdentity[];
  sessionsWithNotes: SessionWithNote[];
  auditLogs: AuditLogEntry[];
  autoLockMinutes: number;
  onChangeAutoLockMinutes: (minutes: number) => void;
  onLockNow: () => void;
  onChangePin: (currentPin: string, newPin: string) => Promise<void>;
  onRestoreBackup: (data: {
    clients: ClientIdentity[];
    sessions: Array<{
      session: ClinicalSession;
      payload: DecryptedNotePayload;
    }>;
  }) => Promise<void>;
}

export function BackupSecurityView({
  clients,
  sessionsWithNotes,
  auditLogs,
  autoLockMinutes,
  onChangeAutoLockMinutes,
  onLockNow,
  onChangePin,
  onRestoreBackup,
}: BackupSecurityViewProps) {
  const [exportPass, setExportPass] = useState("");
  const [importPass, setImportPass] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [pinErr, setPinErr] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handlePinChange(e: React.FormEvent) {
    e.preventDefault();
    setPinMsg(null);
    setPinErr(null);
    if (newPin.trim().length < 4) {
      setPinErr("پین‌کد جدید باید حداقل ۴ کاراکتر باشد.");
      return;
    }
    setBusy(true);
    try {
      await onChangePin(currentPin.trim(), newPin.trim());
      setPinMsg(
        `پین‌کد با موفقیت تغییر یافت و ${toPersianDigits(sessionsWithNotes.length)} یادداشت با کلید AES-GCM جدید بازرمزنگاری شد.`
      );
      setCurrentPin("");
      setNewPin("");
    } catch (err) {
      setPinErr(
        err instanceof Error ? err.message : "خطا در تغییر پین‌کد"
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleExport() {
    setStatusMsg(null);
    setErrorMsg(null);
    if (exportPass.trim().length < 4) {
      setErrorMsg("برای رمزنگاری فایل بکاپ، رمزی با حداقل ۴ کاراکتر وارد کنید.");
      return;
    }

    setBusy(true);
    try {
      const payload = {
        clients,
        sessions: sessionsWithNotes
          .filter((s) => s.decrypted)
          .map((s) => ({
            session: s.session,
            payload: s.decrypted as DecryptedNotePayload,
          })),
      };

      const encrypted = await createEncryptedBackup(payload, exportPass.trim());
      const blob = new Blob([JSON.stringify(encrypted, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `serr-backup-${new Date().toISOString().slice(0, 10)}.enc.json`;
      a.click();
      URL.revokeObjectURL(url);

      setStatusMsg(
        "فایل پشتیبان رمزنگاری‌شده (AES-GCM 256-bit) با موفقیت دانلود شد."
      );
      setExportPass("");
    } catch {
      setErrorMsg("خطا در ساخت فایل پشتیبان رمزنگاری‌شده.");
    } finally {
      setBusy(false);
    }
  }

  async function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setStatusMsg(null);
    setErrorMsg(null);
    if (importPass.trim().length < 4) {
      setErrorMsg("ابتدا رمز فایل پشتیبان را وارد کنید و سپس فایل را انتخاب کنید.");
      return;
    }

    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as EncryptedBackupFile;
      const decrypted = await openEncryptedBackup<{
        clients: ClientIdentity[];
        sessions: Array<{
          session: ClinicalSession;
          payload: DecryptedNotePayload;
        }>;
      }>(parsed, importPass.trim());

      await onRestoreBackup(decrypted);
      setStatusMsg(
        `بازیابی موفق: ${toPersianDigits(decrypted.clients.length)} مراجع و ${toPersianDigits(decrypted.sessions.length)} جلسه با موفقیت وارد شدند.`
      );
      setImportPass("");
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "رمز فایل نادرست است یا ساختار فایل پشتیبان آسیب دیده."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Auto-Lock & Encryption Controls */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#2b6763]" />
            <h3 className="text-sm font-bold text-[#1c2826]">
              قفل خودکار صفحه (Auto-Lock)
            </h3>
          </div>
          <p className="text-xs leading-6 text-[#526360]">
            در صورت عدم فعالیت، کلید رمزنگاری از حافظه مرورگر پاک شده و صفحه با
            پین‌کد قفل می‌شود.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {[1, 3, 5, 10].map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => onChangeAutoLockMinutes(min)}
                className={`rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                  autoLockMinutes === min
                    ? "border-[#2b6763] bg-[#eaf2f0] text-[#2b6763]"
                    : "border-[#d6e0dc] text-[#526360] hover:bg-[#f6f9f8]"
                }`}
              >
                {toPersianDigits(min)} دقیقه
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onLockNow}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[#2b6763] px-4 py-2 text-xs font-semibold text-[#2b6763] transition hover:bg-[#eaf2f0]"
          >
            <Lock className="h-3.5 w-3.5" />
            تست قفل فوری صفحه
          </button>
        </div>

        <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
          <div className="mb-3 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#2b6763]" />
            <h3 className="text-sm font-bold text-[#1c2826]">
              وضعیت امنیت Zero-Knowledge
            </h3>
          </div>
          <ul className="space-y-2 text-xs leading-6 text-[#526360]">
            <li>
              • الگوریتم رمزنگاری:{" "}
              <span dir="ltr" className="font-mono font-semibold text-[#1c2826]">
                Web Crypto AES-GCM 256-bit
              </span>
            </li>
            <li>
              • اشتقاق کلید:{" "}
              <span dir="ltr" className="font-mono font-semibold text-[#1c2826]">
                PBKDF2-SHA256 (150,000 iterations)
              </span>
            </li>
            <li>
              • سیاست RLS دیتابیس:{" "}
              <span dir="ltr" className="font-mono font-semibold text-[#1c2826]">
                auth.uid() = user_id
              </span>
            </li>
            <li>• جداسازی کامل جدول هویت از یادداشت‌های بالینی</li>
          </ul>
        </div>
      </div>

      {/* Change PIN & Re-encrypt All Notes */}
      <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
        <div className="mb-3 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[#2b6763]" />
          <div>
            <h3 className="text-sm font-bold text-[#1c2826]">
              تغییر پین‌کد و بازرمزنگاری خودکار یادداشت‌ها
            </h3>
            <p className="text-xs text-[#526360]">
              پس از تغییر پین‌کد، کلید جدید با Salt تازه ساخته شده و تمامی
              یادداشت‌های بالینی به‌طور خودکار در مرورگر بازرمزنگاری می‌شوند.
            </p>
          </div>
        </div>

        {pinMsg && (
          <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs text-emerald-800">
            {pinMsg}
          </div>
        )}
        {pinErr && (
          <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
            {pinErr}
          </div>
        )}

        <form
          onSubmit={handlePinChange}
          className="grid gap-3 sm:grid-cols-3"
        >
          <input
            type="password"
            dir="ltr"
            required
            value={currentPin}
            onChange={(e) => setCurrentPin(e.target.value)}
            placeholder="پین‌کد فعلی (دمو: 1234)"
            className="rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-left text-xs outline-none focus:border-[#2b6763] focus:bg-white"
          />
          <input
            type="password"
            dir="ltr"
            required
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="پین‌کد جدید (حداقل ۴ کاراکتر)"
            className="rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-left text-xs outline-none focus:border-[#2b6763] focus:bg-white"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-[#2b6763] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#21524f] disabled:opacity-50"
          >
            تغییر پین و بازرمزنگاری
          </button>
        </form>
      </div>

      {/* Encrypted Backup Export / Import */}
      <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
        <div className="mb-4 flex items-center gap-2">
          <FileJson className="h-5 w-5 text-[#2b6763]" />
          <div>
            <h3 className="text-sm font-bold text-[#1c2826]">
              پشتیبان‌گیری و بازیابی امن (JSON رمزنگاری‌شده)
            </h3>
            <p className="text-xs text-[#526360]">
              مالکیت کامل داده‌ها و عدم وابستگی به سرور: کل پایگاه داده در یک
              فایل JSON رمزنگاری‌شده ذخیره یا بازیابی می‌شود.
            </p>
          </div>
        </div>

        {statusMsg && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
            {errorMsg}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#e3ebe8] bg-[#f9fbfa] p-4">
            <h4 className="mb-2 text-xs font-bold text-[#1c2826]">
              دانلود نسخه پشتیبان رمزنگاری‌شده (Export)
            </h4>
            <input
              type="password"
              dir="ltr"
              value={exportPass}
              onChange={(e) => setExportPass(e.target.value)}
              placeholder="رمز اختصاصی فایل بکاپ..."
              className="mb-3 w-full rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-left text-xs outline-none focus:border-[#2b6763]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleExport}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2b6763] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#21524f] disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              دانلود فایل بکاپ (.enc.json)
            </button>
          </div>

          <div className="rounded-xl border border-[#e3ebe8] bg-[#f9fbfa] p-4">
            <h4 className="mb-2 text-xs font-bold text-[#1c2826]">
              بازیابی از فایل پشتیبان (Import)
            </h4>
            <input
              type="password"
              dir="ltr"
              value={importPass}
              onChange={(e) => setImportPass(e.target.value)}
              placeholder="رمز فایل پشتیبان..."
              className="mb-3 w-full rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-left text-xs outline-none focus:border-[#2b6763]"
            />
            <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#2b6763] bg-white px-4 py-2.5 text-xs font-semibold text-[#2b6763] transition hover:bg-[#eaf2f0]">
              <Upload className="h-4 w-4" />
              انتخاب فایل پشتیبان برای بازیابی
              <input
                type="file"
                accept=".json"
                onChange={handleImportFile}
                disabled={busy}
                className="hidden"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Audit Logs */}
      <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
        <div className="mb-3 flex items-center gap-2">
          <History className="h-4 w-4 text-[#2b6763]" />
          <h3 className="text-sm font-bold text-[#1c2826]">
            گزارش رویدادهای امنیتی (Audit Logs - بدون اطلاعات هویتی)
          </h3>
        </div>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-[#6b7d79]">رویدادی ثبت نشده است.</p>
        ) : (
          <div className="divide-y divide-[#eff4f2] text-xs">
            {auditLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="flex items-center gap-2">
                  <span
                    dir="ltr"
                    className="rounded-md bg-[#eff4f2] px-2 py-0.5 font-mono text-[11px] text-[#2b6763]"
                  >
                    {log.action}
                  </span>
                  {log.entity_ref && (
                    <span dir="ltr" className="font-mono text-[#526360]">
                      {log.entity_ref}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-[#6b7d79]">
                  {formatJalaliDate(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
