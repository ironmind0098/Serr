"use client";

import { useState } from "react";
import { Eye, EyeOff, Pencil, Shield, Trash2, UserPlus } from "lucide-react";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import { getPersianInitials } from "@/lib/persian";
import type { ClientIdentity, ClientStatus } from "@/types/clinical";

interface IdentityVaultViewProps {
  clients: ClientIdentity[];
  onAddClient: (
    client: Omit<ClientIdentity, "id" | "created_at">
  ) => Promise<void>;
  onUpdateClient: (
    clientId: string,
    clientCode: string,
    updates: Partial<
      Pick<
        ClientIdentity,
        "full_name" | "phone" | "birth_date" | "status" | "treatment_goals"
      >
    >
  ) => Promise<void>;
  onDeleteClient: (clientId: string, clientCode: string) => Promise<void>;
  onUpdateStatus: (
    clientId: string,
    clientCode: string,
    status: ClientStatus
  ) => Promise<void>;
  onOpenClinicalProfile: (clientCode: string) => void;
}

const STATUS_LABELS: Record<ClientStatus, string> = {
  active: "فعال",
  paused: "متوقف موقت",
  archived: "بایگانی",
};

const STATUS_COLORS: Record<ClientStatus, string> = {
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  paused: "bg-amber-50 text-amber-700 border-amber-200",
  archived: "bg-slate-100 text-slate-600 border-slate-200",
};

export function IdentityVaultView({
  clients,
  onAddClient,
  onUpdateClient,
  onDeleteClient,
  onUpdateStatus,
  onOpenClinicalProfile,
}: IdentityVaultViewProps) {
  const [revealAll, setRevealAll] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientIdentity | null>(
    null
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [status, setStatus] = useState<ClientStatus>("active");
  const [treatmentGoals, setTreatmentGoals] = useState("");
  const [saving, setSaving] = useState(false);

  const nextNum =
    clients.reduce((max, c) => {
      const m = Number(c.client_code.replace(/\D/g, ""));
      return Number.isNaN(m) ? max : Math.max(max, m);
    }, 0) + 1;
  const nextCode = `CL-${String(nextNum).padStart(3, "0")}`;

  function openAddForm() {
    setEditingClient(null);
    setFullName("");
    setPhone("");
    setBirthDate("");
    setStatus("active");
    setTreatmentGoals("");
    setShowForm(true);
  }

  function openEditForm(client: ClientIdentity) {
    setEditingClient(client);
    setFullName(client.full_name);
    setPhone(client.phone);
    setBirthDate(client.birth_date);
    setStatus(client.status);
    setTreatmentGoals(client.treatment_goals ?? "");
    setShowForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    setSaving(true);
    try {
      if (editingClient) {
        await onUpdateClient(editingClient.id, editingClient.client_code, {
          full_name: fullName.trim(),
          phone: phone.trim(),
          birth_date: birthDate.trim(),
          status,
          treatment_goals: treatmentGoals.trim(),
        });
      } else {
        await onAddClient({
          client_code: nextCode,
          full_name: fullName.trim(),
          phone: phone.trim(),
          birth_date: birthDate.trim(),
          status,
          treatment_goals: treatmentGoals.trim(),
        });
      }
      setShowForm(false);
      setEditingClient(null);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(client: ClientIdentity) {
    const ok = window.confirm(
      `آیا از حذف کامل پرونده ${client.client_code} و تمام جلسات مرتبط با آن مطمئن هستید؟`
    );
    if (!ok) return;
    await onDeleteClient(client.id, client.client_code);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-[#2b6763]" />
            <h2 className="text-base font-bold text-[#1c2826]">
              خزانه هویت مراجعان (جداسازی‌شده از پرونده بالینی)
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#526360]">
            اطلاعات هویتی در جدول مجزای{" "}
            <span dir="ltr" className="font-mono text-[#2b6763]">
              clients_identity
            </span>{" "}
            نگهداری می‌شود و یادداشت‌های بالینی صرفاً به کد یکتا متصل هستند.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRevealAll((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6e0dc] px-3.5 py-2 text-xs font-medium text-[#3b4c49] hover:bg-[#f6f9f8]"
          >
            {revealAll ? (
              <>
                <EyeOff className="h-4 w-4" />
                مخفی‌سازی اطلاعات هویتی
              </>
            ) : (
              <>
                <Eye className="h-4 w-4" />
                نمایش اطلاعات هویتی
              </>
            )}
          </button>

          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2b6763] px-4 py-2 text-xs font-semibold text-white hover:bg-[#21524f]"
          >
            <UserPlus className="h-4 w-4" />
            مراجع جدید
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-teal-200 bg-teal-50/30 p-5"
        >
          <h3 className="mb-3 text-sm font-bold text-[#1c2826]">
            {editingClient
              ? `ویرایش مشخصات مراجع (${editingClient.client_code})`
              : `ثبت مراجع جدید (کد یکتا: ${nextCode})`}
          </h3>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                نام و نام خانوادگی (فرضی)
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="مثلاً: مریم کریمی"
                className="w-full rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-xs outline-none focus:border-[#2b6763]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                شماره تماس
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="۰۹۱۲..."
                className="w-full rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-xs outline-none focus:border-[#2b6763]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                تاریخ تولد (شمسی / میلادی)
              </label>
              <JalaliDatePicker
                value={birthDate}
                onChange={setBirthDate}
                valueFormat="jalali"
                placeholder="انتخاب تاریخ تولد..."
                clearable
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
                وضعیت پرونده
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ClientStatus)}
                className="w-full rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-xs outline-none focus:border-[#2b6763]"
              >
                <option value="active">فعال</option>
                <option value="paused">متوقف موقت</option>
                <option value="archived">بایگانی</option>
              </select>
            </div>
          </div>

          <div className="mt-3">
            <label className="mb-1 block text-xs font-medium text-[#3b4c49]">
              اهداف درمان و نکات کلیدی پرونده (قابل مشاهده بالای پرونده بالینی)
            </label>
            <input
              type="text"
              value={treatmentGoals}
              onChange={(e) => setTreatmentGoals(e.target.value)}
              placeholder="مثلاً: رویکرد CBT، تمرکز بر کاهش اضطراب و مهارت مرزبندی..."
              className="w-full rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-xs outline-none focus:border-[#2b6763]"
            />
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingClient(null);
              }}
              className="rounded-xl border border-[#d6e0dc] bg-white px-4 py-2 text-xs text-[#526360]"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#2b6763] px-5 py-2 text-xs font-semibold text-white hover:bg-[#21524f]"
            >
              {saving
                ? "در حال ذخیره..."
                : editingClient
                  ? "ذخیره تغییرات"
                  : "ثبت در خزانه هویت"}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-[#dfe7e4] bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-[#edf2f0] bg-[#f7faf9] text-[#526360]">
              <tr>
                <th className="px-4 py-3 font-semibold">کد یکتا</th>
                <th className="px-4 py-3 font-semibold">حروف اختصاری</th>
                <th className="px-4 py-3 font-semibold">نام واقعی</th>
                <th className="px-4 py-3 font-semibold">شماره تماس</th>
                <th className="px-4 py-3 font-semibold">تاریخ تولد</th>
                <th className="px-4 py-3 font-semibold">وضعیت</th>
                <th className="px-4 py-3 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eef3f1]">
              {clients.map((client) => (
                <tr key={client.id} className="hover:bg-[#fafcfb]">
                  <td
                    dir="ltr"
                    className="px-4 py-3.5 text-right font-mono font-bold text-[#2b6763]"
                  >
                    {client.client_code}
                  </td>
                  <td className="px-4 py-3.5 font-semibold text-[#1c2826]">
                    {getPersianInitials(client.full_name).spaced}
                  </td>
                  <td className="px-4 py-3.5 text-[#1c2826]">
                    {revealAll ? client.full_name : "••••••••••"}
                  </td>
                  <td className="px-4 py-3.5 text-[#526360]">
                    {revealAll ? client.phone || "—" : "•••••••••••"}
                  </td>
                  <td className="px-4 py-3.5 text-[#526360]">
                    {revealAll ? client.birth_date || "—" : "••••/••/••"}
                  </td>
                  <td className="px-4 py-3.5">
                    <select
                      value={client.status}
                      onChange={(e) =>
                        onUpdateStatus(
                          client.id,
                          client.client_code,
                          e.target.value as ClientStatus
                        )
                      }
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium outline-none ${STATUS_COLORS[client.status]}`}
                    >
                      {(Object.keys(STATUS_LABELS) as ClientStatus[]).map(
                        (st) => (
                          <option key={st} value={st}>
                            {STATUS_LABELS[st]}
                          </option>
                        )
                      )}
                    </select>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenClinicalProfile(client.client_code)
                        }
                        className="font-medium text-[#2b6763] hover:underline"
                      >
                        پرونده ←
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(client)}
                        title="ویرایش مشخصات"
                        className="rounded-lg p-1.5 text-[#526360] hover:bg-[#eff4f2] hover:text-[#2b6763]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(client)}
                        title="حذف پرونده"
                        className="rounded-lg p-1.5 text-[#6b7d79] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
