"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Clock,
  Code2,
  FileLock2,
  Filter,
  LayoutDashboard,
  Lock,
  LogOut,
  Pencil,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AuthScreen } from "@/components/AuthScreen";
import { AutoLockOverlay } from "@/components/AutoLockOverlay";
import { BackupSecurityView } from "@/components/BackupSecurityView";
import { ClientSearchPanel } from "@/components/ClientSearchPanel";
import { DemoBanner } from "@/components/DemoBanner";
import { IdentityVaultView } from "@/components/IdentityVaultView";
import { JalaliCalendarView } from "@/components/JalaliCalendarView";
import { JalaliDatePicker } from "@/components/JalaliDatePicker";
import {
  SessionEditorModal,
  type SessionSaveInput,
} from "@/components/SessionEditorModal";
import { formatGregorianDate } from "@/lib/jalali";
import {
  formatJalaliDate,
  isThisWeek,
  isToday,
  toPersianDigits,
} from "@/lib/persian";
import {
  addClientRecord,
  changeVaultPinAndReencrypt,
  deleteClientRecord,
  deleteSessionAndNote,
  fetchAllData,
  restoreFromDecryptedBackup,
  saveSessionWithEncryptedNote,
  saveVaultMeta,
  updateClientRecord,
  updateClientStatus,
  updateSessionWithEncryptedNote,
  type VaultMeta,
} from "@/lib/storage";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  AuditLogEntry,
  ClientIdentity,
  ClientStatus,
  ClinicalSession,
  DecryptedNotePayload,
  SessionStatus,
  SessionType,
  SessionWithNote,
} from "@/types/clinical";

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

type TabKey =
  | "dashboard"
  | "calendar"
  | "search"
  | "sessions"
  | "identity"
  | "security";

const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  in_person: "حضوری",
  online: "آنلاین",
  phone: "تلفنی",
  intake: "ارزیابی اولیه",
};

export function SerrApp() {
  const [vaultKey, setVaultKey] = useState<CryptoKey | null>(null);
  const [vaultMeta, setVaultMeta] = useState<VaultMeta | null>(null);
  const [lockedReason, setLockedReason] = useState<
    "inactivity" | "manual" | null
  >(null);

  const [activeTab, setActiveTab] = useState<TabKey>("dashboard");
  const [clients, setClients] = useState<ClientIdentity[]>([]);
  const [sessionsWithNotes, setSessionsWithNotes] = useState<SessionWithNote[]>(
    []
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedClientCode, setSelectedClientCode] = useState<string | null>(
    "CL-001"
  );
  const [editorState, setEditorState] = useState<{
    open: boolean;
    editingItem?: SessionWithNote | null;
    clientCode?: string | null;
    summary?: string;
    date?: string;
  }>({ open: false });
  const [showDemoChecklist, setShowDemoChecklist] = useState(true);

  // Sessions filter state
  const [filterCode, setFilterCode] = useState("");
  const [filterDateFrom, setFilterDateFrom] = useState("");
  const [filterDateTo, setFilterDateTo] = useState("");
  const [inspectCipherIds, setInspectCipherIds] = useState<
    Record<string, boolean>
  >({});

  const inactivityTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshData = useCallback(
    async (mode: "demo" | "supabase", key: CryptoKey) => {
      setLoadingData(true);
      try {
        const data = await fetchAllData(mode, key);
        setClients(data.clients);
        setSessionsWithNotes(data.sessionsWithNotes);
        setAuditLogs(data.auditLogs);
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  // Trigger lock & clear ALL sensitive clinical + identity state from memory/DOM
  const lockWorkspace = useCallback((reason: "inactivity" | "manual") => {
    setVaultKey(null);
    setClients([]);
    setSessionsWithNotes([]);
    setAuditLogs([]);
    setEditorState({ open: false });
    setLockedReason(reason);
  }, []);

  const openSessionEditor = useCallback(
    (opts: {
      editingItem?: SessionWithNote | null;
      clientCode?: string | null;
      summary?: string;
      date?: string;
    }) => {
      if (clients.length === 0) {
        window.alert(
          "ابتدا یک مراجع در بخش «خزانه هویت مراجعان» ثبت کنید و سپس یادداشت جلسه بسازید."
        );
        setActiveTab("identity");
        return;
      }
      setEditorState({ open: true, ...opts });
    },
    [clients.length]
  );

  // Auto-Lock inactivity tracker
  useEffect(() => {
    if (!vaultKey || !vaultMeta || lockedReason) return;

    const timeoutMs = Math.max(1, vaultMeta.autoLockMinutes) * 60 * 1000;

    const resetTimer = () => {
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }
      inactivityTimerRef.current = setTimeout(() => {
        lockWorkspace("inactivity");
      }, timeoutMs);
    };

    const events: Array<keyof WindowEventMap> = [
      "mousemove",
      "keydown",
      "mousedown",
      "touchstart",
      "scroll",
    ];
    events.forEach((ev) =>
      window.addEventListener(ev, resetTimer, { passive: true })
    );
    resetTimer();

    return () => {
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
      }
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [vaultKey, vaultMeta, lockedReason, lockWorkspace]);

  async function handleAuthenticated(payload: {
    key: CryptoKey;
    meta: VaultMeta;
  }) {
    setVaultKey(payload.key);
    setVaultMeta(payload.meta);
    setLockedReason(null);
    await refreshData(payload.meta.mode, payload.key);
  }

  async function handleUnlock(key: CryptoKey) {
    if (!vaultMeta) return;
    setVaultKey(key);
    setLockedReason(null);
    await refreshData(vaultMeta.mode, key);
  }

  async function handleLogout() {
    if (vaultMeta?.mode === "supabase") {
      const supabase = getSupabaseClient();
      if (supabase) await supabase.auth.signOut();
    }
    setVaultKey(null);
    setVaultMeta(null);
    setLockedReason(null);
    setClients([]);
    setSessionsWithNotes([]);
  }

  async function handleAddClient(
    client: Omit<ClientIdentity, "id" | "created_at">
  ) {
    if (!vaultMeta || !vaultKey) return;
    await addClientRecord(vaultMeta.mode, client);
    await refreshData(vaultMeta.mode, vaultKey);
  }

  async function handleUpdateClientStatus(
    clientId: string,
    clientCode: string,
    status: ClientStatus
  ) {
    if (!vaultMeta || !vaultKey) return;
    await updateClientStatus(vaultMeta.mode, clientId, clientCode, status);
    await refreshData(vaultMeta.mode, vaultKey);
  }

  async function handleUpdateClient(
    clientId: string,
    clientCode: string,
    updates: Partial<
      Pick<
        ClientIdentity,
        "full_name" | "phone" | "birth_date" | "status" | "treatment_goals"
      >
    >
  ) {
    if (!vaultMeta || !vaultKey) return;
    await updateClientRecord(vaultMeta.mode, clientId, clientCode, updates);
    await refreshData(vaultMeta.mode, vaultKey);
  }

  async function handleDeleteClient(clientId: string, clientCode: string) {
    if (!vaultMeta || !vaultKey) return;
    await deleteClientRecord(vaultMeta.mode, clientId, clientCode);
    if (selectedClientCode === clientCode) {
      setSelectedClientCode(null);
    }
    await refreshData(vaultMeta.mode, vaultKey);
  }

  async function handleSaveTreatmentGoals(
    clientId: string,
    clientCode: string,
    goals: string
  ) {
    if (!vaultMeta || !vaultKey) return;
    await updateClientRecord(vaultMeta.mode, clientId, clientCode, {
      treatment_goals: goals,
    });
    await refreshData(vaultMeta.mode, vaultKey);
  }

  async function handleSaveSession(
    sessionInput: SessionSaveInput,
    payload: DecryptedNotePayload,
    editingSessionId?: string
  ) {
    if (!vaultMeta || !vaultKey) return;
    if (editingSessionId) {
      await updateSessionWithEncryptedNote(
        vaultMeta.mode,
        vaultKey,
        editingSessionId,
        sessionInput,
        payload
      );
    } else {
      await saveSessionWithEncryptedNote(
        vaultMeta.mode,
        vaultKey,
        sessionInput,
        payload
      );
    }
    await refreshData(vaultMeta.mode, vaultKey);
  }

  async function handleDeleteSession(sessionId: string, clientCode: string) {
    if (!vaultMeta || !vaultKey) return;
    await deleteSessionAndNote(vaultMeta.mode, sessionId, clientCode);
    await refreshData(vaultMeta.mode, vaultKey);
  }

  async function handleChangePin(currentPin: string, newPin: string) {
    if (!vaultMeta) return;
    const { key, meta } = await changeVaultPinAndReencrypt(
      vaultMeta.mode,
      currentPin,
      newPin,
      sessionsWithNotes
    );
    setVaultKey(key);
    setVaultMeta(meta);
    await refreshData(meta.mode, key);
  }

  async function handleRestoreBackup(data: {
    clients: ClientIdentity[];
    sessions: Array<{
      session: ClinicalSession;
      payload: DecryptedNotePayload;
    }>;
  }) {
    if (!vaultMeta || !vaultKey) return;
    await restoreFromDecryptedBackup(vaultMeta.mode, vaultKey, data);
    await refreshData(vaultMeta.mode, vaultKey);
  }

  function handleChangeAutoLock(minutes: number) {
    if (!vaultMeta) return;
    const updated: VaultMeta = { ...vaultMeta, autoLockMinutes: minutes };
    saveVaultMeta(updated);
    setVaultMeta(updated);
  }

  // Dashboard metrics
  const stats = useMemo(() => {
    const activeClients = clients.filter((c) => c.status === "active").length;
    const todaySessions = sessionsWithNotes.filter((s) =>
      isToday(s.session.session_date)
    ).length;
    const weekSessions = sessionsWithNotes.filter((s) =>
      isThisWeek(s.session.session_date)
    ).length;
    return {
      activeClients,
      todaySessions,
      weekSessions,
      totalNotes: sessionsWithNotes.length,
    };
  }, [clients, sessionsWithNotes]);

  // Filtered sessions list (never uses or displays real names)
  const filteredSessions = useMemo(() => {
    return sessionsWithNotes.filter(({ session }) => {
      if (
        filterCode.trim() &&
        !session.client_code
          .toLowerCase()
          .includes(filterCode.trim().toLowerCase())
      ) {
        return false;
      }
      if (filterDateFrom) {
        const [y, m, d] = filterDateFrom.split("-").map(Number);
        const startLocal = new Date(y, m - 1, d, 0, 0, 0, 0);
        if (new Date(session.session_date) < startLocal) {
          return false;
        }
      }
      if (filterDateTo) {
        const [y, m, d] = filterDateTo.split("-").map(Number);
        const endLocal = new Date(y, m - 1, d, 23, 59, 59, 999);
        if (new Date(session.session_date) > endLocal) {
          return false;
        }
      }
      return true;
    });
  }, [sessionsWithNotes, filterCode, filterDateFrom, filterDateTo]);

  if (!vaultMeta) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const navItems: Array<{
    key: TabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: "dashboard", label: "داشبورد", icon: LayoutDashboard },
    { key: "calendar", label: "تقویم (شمسی / میلادی)", icon: CalendarDays },
    { key: "search", label: "جستجوی حروف اختصاری", icon: Search },
    { key: "sessions", label: "جلسات و یادداشت‌ها", icon: FileLock2 },
    { key: "identity", label: "خزانه هویت مراجعان", icon: Users },
    { key: "security", label: "بکاپ و امنیت", icon: Shield },
  ];

  return (
    <div className="min-h-screen bg-[#f6f8f7] text-[#1c2826]">
      <DemoBanner mode={vaultMeta.mode} />

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#dfe7e4] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2b6763] text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-[#1c2826]">
                سِرّ | پرونده بالینی امن
              </h1>
              <p className="text-[11px] text-[#526360]">
                رمزنگاری AES-GCM فعال • قفل خودکار{" "}
                {toPersianDigits(vaultMeta.autoLockMinutes)} دقیقه‌ای
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                openSessionEditor({ clientCode: selectedClientCode })
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2b6763] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#21524f]"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">ثبت یادداشت جلسه جدید</span>
              <span className="sm:hidden">جلسه جدید</span>
            </button>

            <button
              type="button"
              onClick={() => lockWorkspace("manual")}
              title="قفل فوری صفحه"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-xs font-medium text-[#3b4c49] transition hover:bg-[#f4f7f6]"
            >
              <Lock className="h-3.5 w-3.5 text-[#2b6763]" />
              <span className="hidden md:inline">قفل صفحه</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="خروج از حساب"
              className="rounded-xl border border-[#e3ebe8] p-2 text-[#6b7d79] transition hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-6xl overflow-x-auto px-4">
          <nav className="flex gap-1 border-t border-[#eff4f2] py-1.5">
            {navItems.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveTab(key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-[#eaf2f0] font-semibold text-[#2b6763]"
                      : "text-[#526360] hover:bg-[#f4f7f6] hover:text-[#1c2826]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6">
        {loadingData && (
          <div className="mb-4 rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-2.5 text-xs text-[#2b6763]">
            در حال بارگذاری و رمزگشایی محلی یادداشت‌ها...
          </div>
        )}

        {activeTab === "dashboard" && (
          <div className="space-y-6">
            {/* Interactive Demo Checklist Card */}
            {showDemoChecklist && (
              <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-l from-teal-50/70 via-white to-white p-4 shadow-2xs">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#21524f]">
                    <Sparkles className="h-4 w-4 text-[#2b6763]" />
                    راهنمای تست سریع امکانات نسخه دمو
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDemoChecklist(false)}
                    className="rounded-lg p-1 text-[#6b7d79] hover:bg-[#eff4f2]"
                    title="بستن راهنما"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab("search")}
                    className="rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-right text-[11px] text-[#3b4c49] transition hover:border-[#2b6763] hover:bg-[#f4f9f8]"
                  >
                    <strong className="block text-[#2b6763]">
                      ۱. جستجوی «ح ا»
                    </strong>
                    تفکیک دو مراجع هم‌حرف و لود سوابق
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("sessions")}
                    className="rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-right text-[11px] text-[#3b4c49] transition hover:border-[#2b6763] hover:bg-[#f4f9f8]"
                  >
                    <strong className="block text-[#2b6763]">
                      ۲. مشاهده Ciphertext
                    </strong>
                    بررسی متن رمزنگاری‌شده AES-GCM
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab("calendar")}
                    className="rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-right text-[11px] text-[#3b4c49] transition hover:border-[#2b6763] hover:bg-[#f4f9f8]"
                  >
                    <strong className="block text-[#2b6763]">
                      ۳. تقویم شمسی و میلادی
                    </strong>
                    جلسات رزروشده و منطقه زمانی
                  </button>
                  <button
                    type="button"
                    onClick={() => lockWorkspace("manual")}
                    className="rounded-xl border border-[#d6e0dc] bg-white px-3 py-2 text-right text-[11px] text-[#3b4c49] transition hover:border-[#2b6763] hover:bg-[#f4f9f8]"
                  >
                    <strong className="block text-[#2b6763]">
                      ۴. تست قفل صفحه
                    </strong>
                    پاک‌سازی کلید و بازگشایی با پین ۱۲۳۴
                  </button>
                </div>
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#526360]">
                  <span>مراجعان فعال</span>
                  <Users className="h-4 w-4 text-[#2b6763]" />
                </div>
                <div className="mt-2 text-2xl font-bold text-[#1c2826]">
                  {toPersianDigits(stats.activeClients)}
                </div>
                <p className="mt-1 text-[11px] text-[#6b7d79]">
                  از مجموع {toPersianDigits(clients.length)} پرونده
                </p>
              </div>

              <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#526360]">
                  <span>جلسات امروز</span>
                  <CalendarDays className="h-4 w-4 text-[#2b6763]" />
                </div>
                <div className="mt-2 text-2xl font-bold text-[#1c2826]">
                  {toPersianDigits(stats.todaySessions)}
                </div>
                <p className="mt-1 text-[11px] text-[#6b7d79]">
                  ثبت‌شده در تاریخ امروز
                </p>
              </div>

              <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#526360]">
                  <span>جلسات هفته جاری</span>
                  <CalendarDays className="h-4 w-4 text-teal-600" />
                </div>
                <div className="mt-2 text-2xl font-bold text-[#1c2826]">
                  {toPersianDigits(stats.weekSessions)}
                </div>
                <p className="mt-1 text-[11px] text-[#6b7d79]">
                  در ۷ روز اخیر
                </p>
              </div>

              <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
                <div className="flex items-center justify-between text-xs text-[#526360]">
                  <span>یادداشت‌های رمزنگاری‌شده</span>
                  <FileLock2 className="h-4 w-4 text-[#2b6763]" />
                </div>
                <div className="mt-2 text-2xl font-bold text-[#1c2826]">
                  {toPersianDigits(stats.totalNotes)}
                </div>
                <p className="mt-1 text-[11px] text-[#6b7d79]">
                  AES-GCM 256-bit در مرورگر
                </p>
              </div>
            </div>

            {/* Quick Initials Search + Recent Sessions */}
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs lg:col-span-2">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-[#1c2826]">
                      آخرین جلسات بالینی (فقط با کد مراجع)
                    </h2>
                    <p className="mt-0.5 text-xs text-[#526360]">
                      نام واقعی مراجعان در لیست یادداشت‌ها نمایش داده نمی‌شود.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("sessions")}
                    className="text-xs font-medium text-[#2b6763] hover:underline"
                  >
                    مشاهده همه ←
                  </button>
                </div>

                <div className="divide-y divide-[#eff4f2]">
                  {sessionsWithNotes.slice(0, 5).map((item) => (
                    <div
                      key={item.session.id}
                      onClick={() => {
                        setSelectedClientCode(item.session.client_code);
                        setActiveTab("search");
                      }}
                      className="flex cursor-pointer flex-wrap items-center justify-between gap-2 py-3.5 transition hover:bg-[#fafcfb]"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            dir="ltr"
                            className="rounded-lg bg-[#eaf2f0] px-2.5 py-0.5 font-mono text-xs font-bold text-[#2b6763]"
                          >
                            {item.session.client_code}
                          </span>
                          <span className="text-xs font-semibold text-[#1c2826]">
                            جلسه {toPersianDigits(item.session.session_number)}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {SESSION_TYPE_LABELS[item.session.session_type]}
                          </span>
                        </div>
                        <p className="text-xs text-[#526360]">
                          {item.decrypted?.summary ?? "یادداشت رمزنگاری‌شده"}
                        </p>
                      </div>
                      <div className="text-left">
                        <span className="block text-[11px] text-[#526360]">
                          {formatJalaliDate(item.session.session_date)}
                        </span>
                        <span
                          dir="ltr"
                          className="block text-[10px] text-[#8ea09c]"
                        >
                          {formatGregorianDate(item.session.session_date)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Actions Card */}
              <div className="flex flex-col justify-between rounded-2xl border border-teal-200/70 bg-gradient-to-b from-teal-50/50 to-white p-5 shadow-2xs">
                <div>
                  <h2 className="text-sm font-bold text-[#1c2826]">
                    دسترسی سریع پیش از شروع جلسه
                  </h2>
                  <p className="mt-1.5 text-xs leading-6 text-[#526360]">
                    حروف اختصاری مراجع (مثلاً «ح ا») را جستجو کنید تا پرونده‌های
                    منطبق، سوابق رمزگشایی‌شده و پیشنهاد هوشمند موضوع جلسه بعدی
                    آماده شود.
                  </p>
                </div>

                <div className="mt-5 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("search")}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2b6763] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#21524f]"
                  >
                    <Search className="h-4 w-4" />
                    جستجو با حروف اختصاری (مثل «ح ا»)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openSessionEditor({
                        clientCode: selectedClientCode,
                      })
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#2b6763] bg-white px-4 py-2.5 text-xs font-semibold text-[#2b6763] transition hover:bg-[#eaf2f0]"
                  >
                    <Plus className="h-4 w-4" />
                    ثبت یادداشت جلسه جدید
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "calendar" && (
          <JalaliCalendarView
            sessionsWithNotes={sessionsWithNotes}
            onNewSessionOnDate={(isoYmd) =>
              openSessionEditor({
                clientCode: selectedClientCode,
                date: isoYmd,
              })
            }
            onOpenClientProfile={(code) => {
              setSelectedClientCode(code);
              setActiveTab("search");
            }}
          />
        )}

        {activeTab === "search" && (
          <ClientSearchPanel
            clients={clients}
            sessionsWithNotes={sessionsWithNotes}
            selectedCode={selectedClientCode}
            onSelectCode={setSelectedClientCode}
            onNewSessionForClient={(code, suggestedSummary) =>
              openSessionEditor({
                editingItem: null,
                clientCode: code,
                summary: suggestedSummary,
              })
            }
            onEditSession={(item) =>
              openSessionEditor({
                editingItem: item,
              })
            }
            onDeleteSession={handleDeleteSession}
            onSaveTreatmentGoals={handleSaveTreatmentGoals}
          />
        )}

        {activeTab === "sessions" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Filter className="h-4 w-4 text-[#2b6763]" />
                  <h2 className="text-sm font-bold text-[#1c2826]">
                    جستجو و فیلتر جلسات بالینی (فقط بر اساس کد مراجع و تاریخ)
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openSessionEditor({
                      clientCode: filterCode || selectedClientCode,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2b6763] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#21524f]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  یادداشت جدید
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#526360]">
                    کد مراجع (مثلاً CL-001)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={filterCode}
                    onChange={(e) => setFilterCode(e.target.value)}
                    placeholder="CL-001"
                    className="w-full rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-left font-mono text-xs outline-none focus:border-[#2b6763]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#526360]">
                    از تاریخ (شمسی)
                  </label>
                  <JalaliDatePicker
                    value={filterDateFrom}
                    onChange={setFilterDateFrom}
                    valueFormat="iso"
                    placeholder="انتخاب تاریخ شروع..."
                    clearable
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#526360]">
                    تا تاریخ (شمسی)
                  </label>
                  <JalaliDatePicker
                    value={filterDateTo}
                    onChange={setFilterDateTo}
                    valueFormat="iso"
                    placeholder="انتخاب تاریخ پایان..."
                    clearable
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {filteredSessions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#d6e0dc] bg-white p-10 text-center text-xs text-[#6b7d79]">
                  جلسه‌ای با فیلتر انتخاب‌شده یافت نشد.
                </div>
              ) : (
                filteredSessions.map((item) => {
                  const showCipher = Boolean(inspectCipherIds[item.session.id]);
                  const note = item.decrypted;

                  return (
                    <div
                      key={item.session.id}
                      className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf2f0] pb-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            dir="ltr"
                            className="rounded-lg bg-[#2b6763] px-2.5 py-1 font-mono text-xs font-bold text-white"
                          >
                            {item.session.client_code}
                          </span>
                          <span className="text-xs font-bold text-[#1c2826]">
                            جلسه {toPersianDigits(item.session.session_number)}
                          </span>
                          <span className="text-xs text-[#526360]">
                            {formatJalaliDate(item.session.session_date)}
                          </span>
                          <span
                            dir="ltr"
                            className="text-[11px] text-[#8ea09c]"
                          >
                            ({formatGregorianDate(item.session.session_date)})
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            {SESSION_TYPE_LABELS[item.session.session_type]}
                          </span>
                          {item.session.session_time && (
                            <span className="flex items-center gap-1 rounded-md bg-[#f5f8f7] px-2 py-0.5 text-[11px] text-[#526360]">
                              <Clock className="h-3 w-3" />
                              <span dir="ltr" className="font-mono">
                                {item.session.session_time}
                              </span>
                            </span>
                          )}
                          {item.session.session_status && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${SESSION_STATUS_BADGE[item.session.session_status].className}`}
                            >
                              {
                                SESSION_STATUS_BADGE[
                                  item.session.session_status
                                ].label
                              }
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setInspectCipherIds((prev) => ({
                                ...prev,
                                [item.session.id]: !prev[item.session.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d6e0dc] px-2.5 py-1 text-[11px] text-[#526360] hover:bg-[#f6f9f8]"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            {showCipher
                              ? "نمایش رمزگشایی‌شده"
                              : "مشاهده Ciphertext"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setEditorState({ open: true, editingItem: item })
                            }
                            title="ویرایش یادداشت"
                            className="rounded-lg border border-[#d6e0dc] p-1.5 text-[#526360] hover:bg-[#eff4f2] hover:text-[#2b6763]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (
                                window.confirm(
                                  `جلسه شماره ${item.session.session_number} (${item.session.client_code}) حذف شود؟`
                                )
                              ) {
                                await handleDeleteSession(
                                  item.session.id,
                                  item.session.client_code
                                );
                              }
                            }}
                            title="حذف جلسه"
                            className="rounded-lg border border-[#d6e0dc] p-1.5 text-[#6b7d79] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {showCipher ? (
                        <div
                          dir="ltr"
                          className="mt-3 rounded-xl bg-slate-900 p-4 text-left font-mono text-[11px] text-emerald-300"
                        >
                          <div className="text-slate-400">
                            {"// AES-GCM-256 Encrypted Payload in Database"}
                          </div>
                          <div>iv: {item.encryptedNote.iv}</div>
                          <div className="mt-1 break-all">
                            ciphertext: {item.encryptedNote.ciphertext}
                          </div>
                        </div>
                      ) : note ? (
                        <div className="mt-3 space-y-2.5 text-xs leading-6 text-[#2c3a37]">
                          <p className="font-semibold text-[#1c2826]">
                            {note.summary}
                          </p>
                          {note.format === "soap" && note.soap ? (
                            <div className="grid gap-2 sm:grid-cols-2">
                              <div className="rounded-xl bg-[#f8fbfa] p-3">
                                <strong className="text-[#2b6763]">S: </strong>
                                {note.soap.subjective || "—"}
                              </div>
                              <div className="rounded-xl bg-[#f8fbfa] p-3">
                                <strong className="text-[#2b6763]">O: </strong>
                                {note.soap.objective || "—"}
                              </div>
                              <div className="rounded-xl bg-[#f8fbfa] p-3">
                                <strong className="text-[#2b6763]">A: </strong>
                                {note.soap.assessment || "—"}
                              </div>
                              <div className="rounded-xl bg-[#f8fbfa] p-3">
                                <strong className="text-[#2b6763]">P: </strong>
                                {note.soap.plan || "—"}
                              </div>
                            </div>
                          ) : (
                            <p className="rounded-xl bg-[#f8fbfa] p-3 whitespace-pre-wrap">
                              {note.freeText}
                            </p>
                          )}
                          {note.homework && (
                            <div className="rounded-xl bg-teal-50/50 p-3 text-[#21524f]">
                              <strong>تکلیف بعدی: </strong>
                              {note.homework}
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-rose-600">
                          خطا در رمزگشایی یادداشت.
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {activeTab === "identity" && (
          <IdentityVaultView
            clients={clients}
            onAddClient={handleAddClient}
            onUpdateClient={handleUpdateClient}
            onDeleteClient={handleDeleteClient}
            onUpdateStatus={handleUpdateClientStatus}
            onOpenClinicalProfile={(code) => {
              setSelectedClientCode(code);
              setActiveTab("search");
            }}
          />
        )}

        {activeTab === "security" && (
          <BackupSecurityView
            clients={clients}
            sessionsWithNotes={sessionsWithNotes}
            auditLogs={auditLogs}
            autoLockMinutes={vaultMeta.autoLockMinutes}
            onChangeAutoLockMinutes={handleChangeAutoLock}
            onLockNow={() => lockWorkspace("manual")}
            onChangePin={handleChangePin}
            onRestoreBackup={handleRestoreBackup}
          />
        )}
      </main>

      {editorState.open && (
        <SessionEditorModal
          clients={clients}
          existingSessions={sessionsWithNotes}
          editingItem={editorState.editingItem}
          initialClientCode={editorState.clientCode}
          initialSummary={editorState.summary}
          initialDate={editorState.date}
          onClose={() => setEditorState({ open: false })}
          onSave={handleSaveSession}
        />
      )}

      {lockedReason && (
        <AutoLockOverlay
          reason={lockedReason}
          onUnlock={handleUnlock}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
}
