"use client";

import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileLock2,
  Globe,
  Plus,
} from "lucide-react";
import {
  GREGORIAN_MONTH_NAMES,
  GREGORIAN_MONTH_SHORT,
  GREGORIAN_WEEKDAYS_SHORT,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS_FULL,
  formatGregorianYmd,
  formatJalaliSlash,
  getGregorianMonthLength,
  getGregorianMonthStartWeekday,
  getJalaliMonthLength,
  getJalaliMonthStartWeekday,
  getTodayJalali,
  gregorianToJalali,
  jalaliToGregorian,
  jalaliToIsoYmd,
} from "@/lib/jalali";
import { toPersianDigits } from "@/lib/persian";
import type { SessionStatus, SessionType, SessionWithNote } from "@/types/clinical";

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

type CalendarSystem = "jalali" | "gregorian";

interface JalaliCalendarViewProps {
  sessionsWithNotes: SessionWithNote[];
  onNewSessionOnDate: (isoYmd: string) => void;
  onOpenClientProfile: (clientCode: string) => void;
}

const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  in_person: "حضوری",
  online: "آنلاین",
  phone: "تلفنی",
  intake: "ارزیابی اولیه",
};

export function JalaliCalendarView({
  sessionsWithNotes,
  onNewSessionOnDate,
  onOpenClientProfile,
}: JalaliCalendarViewProps) {
  const now = new Date();
  const todayG = {
    gy: now.getFullYear(),
    gm: now.getMonth() + 1,
    gd: now.getDate(),
  };
  const todayJ = getTodayJalali();
  const todayIso = formatGregorianYmd(todayG.gy, todayG.gm, todayG.gd);

  const [calSystem, setCalSystem] = useState<CalendarSystem>("jalali");
  const [viewJYear, setViewJYear] = useState(todayJ.jy);
  const [viewJMonth, setViewJMonth] = useState(todayJ.jm);
  const [viewGYear, setViewGYear] = useState(todayG.gy);
  const [viewGMonth, setViewGMonth] = useState(todayG.gm);
  const [selectedIso, setSelectedIso] = useState<string>(todayIso);

  // Map ISO "YYYY-MM-DD" -> sessions on that day (works identically for both calendars)
  const sessionsByIso = useMemo(() => {
    const map = new Map<string, SessionWithNote[]>();
    for (const item of sessionsWithNotes) {
      const d = new Date(item.session.session_date);
      const key = formatGregorianYmd(
        d.getFullYear(),
        d.getMonth() + 1,
        d.getDate()
      );
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return map;
  }, [sessionsWithNotes]);

  const selectedParts = selectedIso.split("-").map(Number);
  const selectedG = {
    gy: selectedParts[0],
    gm: selectedParts[1],
    gd: selectedParts[2],
  };
  const selectedJ = gregorianToJalali(selectedG.gy, selectedG.gm, selectedG.gd);
  const selectedSessions = sessionsByIso.get(selectedIso) ?? [];

  const jalaliDaysInMonth = getJalaliMonthLength(viewJYear, viewJMonth);
  const jalaliStartWeekday = getJalaliMonthStartWeekday(viewJYear, viewJMonth);

  const gregDaysInMonth = getGregorianMonthLength(viewGYear, viewGMonth);
  const gregStartWeekday = getGregorianMonthStartWeekday(viewGYear, viewGMonth);

  const monthSessionCount = useMemo(() => {
    let count = 0;
    if (calSystem === "jalali") {
      for (let d = 1; d <= jalaliDaysInMonth; d++) {
        const iso = jalaliToIsoYmd(viewJYear, viewJMonth, d);
        count += sessionsByIso.get(iso)?.length ?? 0;
      }
    } else {
      for (let d = 1; d <= gregDaysInMonth; d++) {
        const iso = formatGregorianYmd(viewGYear, viewGMonth, d);
        count += sessionsByIso.get(iso)?.length ?? 0;
      }
    }
    return count;
  }, [
    calSystem,
    sessionsByIso,
    viewJYear,
    viewJMonth,
    jalaliDaysInMonth,
    viewGYear,
    viewGMonth,
    gregDaysInMonth,
  ]);

  function switchSystem(next: CalendarSystem) {
    setCalSystem(next);
    if (next === "gregorian") {
      setViewGYear(selectedG.gy);
      setViewGMonth(selectedG.gm);
    } else {
      setViewJYear(selectedJ.jy);
      setViewJMonth(selectedJ.jm);
    }
  }

  function jumpToToday() {
    setViewJYear(todayJ.jy);
    setViewJMonth(todayJ.jm);
    setViewGYear(todayG.gy);
    setViewGMonth(todayG.gm);
    setSelectedIso(todayIso);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* Monthly Dual Calendar Grid */}
      <div className="rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs lg:col-span-2">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#eff4f2] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eaf2f0] text-[#2b6763]">
              {calSystem === "jalali" ? (
                <CalendarDays className="h-5 w-5" />
              ) : (
                <Globe className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="text-base font-bold text-[#1c2826]">
                {calSystem === "jalali"
                  ? `${JALALI_MONTH_NAMES[viewJMonth - 1]} ${toPersianDigits(viewJYear)}`
                  : `${GREGORIAN_MONTH_NAMES[viewGMonth - 1]} ${viewGYear}`}
              </h2>
              <p className="text-xs text-[#526360]">
                {toPersianDigits(monthSessionCount)} جلسه ثبت‌شده در این ماه •
                نمایش همزمان تاریخ شمسی و میلادی
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Dual System Switch */}
            <div className="flex rounded-xl bg-[#eff4f2] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => switchSystem("jalali")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  calSystem === "jalali"
                    ? "bg-white text-[#2b6763] shadow-2xs"
                    : "text-[#526360]"
                }`}
              >
                شمسی
              </button>
              <button
                type="button"
                onClick={() => switchSystem("gregorian")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  calSystem === "gregorian"
                    ? "bg-white text-[#2b6763] shadow-2xs"
                    : "text-[#526360]"
                }`}
              >
                میلادی
              </button>
            </div>

            <button
              type="button"
              onClick={jumpToToday}
              className="rounded-xl border border-[#d6e0dc] px-3 py-1.5 text-xs font-medium text-[#2b6763] hover:bg-[#eaf2f0]"
            >
              امروز
            </button>

            {calSystem === "jalali" ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (viewJMonth === 1) {
                      setViewJMonth(12);
                      setViewJYear((y) => y - 1);
                    } else {
                      setViewJMonth((m) => m - 1);
                    }
                  }}
                  title="ماه قبل"
                  className="rounded-xl border border-[#d6e0dc] p-2 text-[#526360] hover:bg-[#f6f9f8]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (viewJMonth === 12) {
                      setViewJMonth(1);
                      setViewJYear((y) => y + 1);
                    } else {
                      setViewJMonth((m) => m + 1);
                    }
                  }}
                  title="ماه بعد"
                  className="rounded-xl border border-[#d6e0dc] p-2 text-[#526360] hover:bg-[#f6f9f8]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    if (viewGMonth === 1) {
                      setViewGMonth(12);
                      setViewGYear((y) => y - 1);
                    } else {
                      setViewGMonth((m) => m - 1);
                    }
                  }}
                  title="ماه قبل"
                  className="rounded-xl border border-[#d6e0dc] p-2 text-[#526360] hover:bg-[#f6f9f8]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (viewGMonth === 12) {
                      setViewGMonth(1);
                      setViewGYear((y) => y + 1);
                    } else {
                      setViewGMonth((m) => m + 1);
                    }
                  }}
                  title="ماه بعد"
                  className="rounded-xl border border-[#d6e0dc] p-2 text-[#526360] hover:bg-[#f6f9f8]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </>
            )}
          </div>
        </div>

        {calSystem === "jalali" ? (
          <>
            <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[#526360]">
              {JALALI_WEEKDAYS_FULL.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`py-1.5 ${idx === 6 ? "text-rose-600/80" : ""}`}
                >
                  <span className="hidden sm:inline">{dayName}</span>
                  <span className="sm:hidden">{dayName[0]}</span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: jalaliStartWeekday }).map((_, i) => (
                <div
                  key={`j-empty-${i}`}
                  className="h-18 rounded-xl bg-[#fafcfb] sm:h-20"
                />
              ))}

              {Array.from({ length: jalaliDaysInMonth }, (_, i) => i + 1).map(
                (day) => {
                  const iso = jalaliToIsoYmd(viewJYear, viewJMonth, day);
                  const eqG = jalaliToGregorian(viewJYear, viewJMonth, day);
                  const daySessions = sessionsByIso.get(iso) ?? [];
                  const isSelected = selectedIso === iso;
                  const isTodayCell = todayIso === iso;
                  const weekdayIndex = (jalaliStartWeekday + day - 1) % 7;
                  const isFriday = weekdayIndex === 6;

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedIso(iso)}
                      className={`flex h-18 flex-col items-start justify-between rounded-xl border p-2 text-right transition sm:h-20 ${
                        isSelected
                          ? "border-[#2b6763] bg-[#eaf2f0] ring-1 ring-[#2b6763]/20"
                          : isTodayCell
                            ? "border-teal-300 bg-teal-50/40"
                            : "border-[#eef3f1] bg-white hover:border-[#b9cfc9] hover:bg-[#fafcfb]"
                      }`}
                    >
                      <div className="flex w-full items-start justify-between gap-1">
                        <span
                          className={`text-xs font-bold ${
                            isSelected
                              ? "text-[#2b6763]"
                              : isFriday
                                ? "text-rose-600/80"
                                : "text-[#1c2826]"
                          }`}
                        >
                          {toPersianDigits(day)}
                        </span>
                        <span
                          dir="ltr"
                          className="text-[9px] text-[#8ea09c]"
                        >
                          {eqG.gd === 1
                            ? `${eqG.gd} ${GREGORIAN_MONTH_SHORT[eqG.gm - 1]}`
                            : eqG.gd}
                        </span>
                      </div>

                      {daySessions.length > 0 && (
                        <span className="rounded-md bg-[#2b6763] px-1.5 py-0.5 text-[10px] font-medium text-white">
                          {toPersianDigits(daySessions.length)} جلسه
                        </span>
                      )}
                    </button>
                  );
                }
              )}
            </div>
          </>
        ) : (
          <div dir="ltr">
            <div className="mb-2 grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[#526360]">
              {GREGORIAN_WEEKDAYS_SHORT.map((dayName, idx) => (
                <div
                  key={dayName}
                  className={`py-1.5 ${idx >= 5 ? "text-slate-400" : ""}`}
                >
                  {dayName}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: gregStartWeekday }).map((_, i) => (
                <div
                  key={`g-empty-${i}`}
                  className="h-18 rounded-xl bg-[#fafcfb] sm:h-20"
                />
              ))}

              {Array.from({ length: gregDaysInMonth }, (_, i) => i + 1).map(
                (day) => {
                  const iso = formatGregorianYmd(viewGYear, viewGMonth, day);
                  const eqJ = gregorianToJalali(viewGYear, viewGMonth, day);
                  const daySessions = sessionsByIso.get(iso) ?? [];
                  const isSelected = selectedIso === iso;
                  const isTodayCell = todayIso === iso;

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedIso(iso)}
                      className={`flex h-18 flex-col items-start justify-between rounded-xl border p-2 text-left transition sm:h-20 ${
                        isSelected
                          ? "border-[#2b6763] bg-[#eaf2f0] ring-1 ring-[#2b6763]/20"
                          : isTodayCell
                            ? "border-teal-300 bg-teal-50/40"
                            : "border-[#eef3f1] bg-white hover:border-[#b9cfc9] hover:bg-[#fafcfb]"
                      }`}
                    >
                      <div className="flex w-full items-start justify-between gap-1">
                        <span
                          className={`text-xs font-bold ${
                            isSelected ? "text-[#2b6763]" : "text-[#1c2826]"
                          }`}
                        >
                          {day}
                        </span>
                        <span
                          dir="rtl"
                          className="text-[9px] text-[#8ea09c]"
                        >
                          {eqJ.jd === 1
                            ? `${toPersianDigits(eqJ.jd)} ${JALALI_MONTH_NAMES[eqJ.jm - 1]}`
                            : toPersianDigits(eqJ.jd)}
                        </span>
                      </div>

                      {daySessions.length > 0 && (
                        <span
                          dir="rtl"
                          className="rounded-md bg-[#2b6763] px-1.5 py-0.5 text-[10px] font-medium text-white"
                        >
                          {toPersianDigits(daySessions.length)} جلسه
                        </span>
                      )}
                    </button>
                  );
                }
              )}
            </div>
          </div>
        )}
      </div>

      {/* Selected Day Agenda Panel (Shows Both Jalali & Gregorian) */}
      <div className="flex flex-col justify-between rounded-2xl border border-[#dfe7e4] bg-white p-5 shadow-2xs">
        <div>
          <div className="mb-4 border-b border-[#eff4f2] pb-3">
            <h3 className="text-sm font-bold text-[#1c2826]">
              جلسات {toPersianDigits(selectedJ.jd)}{" "}
              {JALALI_MONTH_NAMES[selectedJ.jm - 1]}{" "}
              {toPersianDigits(selectedJ.jy)}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#526360]">
              <span dir="ltr" className="rounded-md bg-[#eff4f2] px-2 py-0.5 font-mono text-[#2b6763]">
                {selectedG.gd} {GREGORIAN_MONTH_SHORT[selectedG.gm - 1]}{" "}
                {selectedG.gy}
              </span>
              <span>•</span>
              <span dir="ltr" className="font-mono">
                {toPersianDigits(formatJalaliSlash(selectedJ))}
              </span>
            </div>
          </div>

          {selectedSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#d6e0dc] bg-[#fafcfb] p-6 text-center">
              <FileLock2 className="mx-auto mb-2 h-6 w-6 text-[#9ab0aa]" />
              <p className="text-xs text-[#526360]">
                در این روز جلسه‌ای ثبت نشده است.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {selectedSessions.map((item) => (
                <div
                  key={item.session.id}
                  onClick={() => onOpenClientProfile(item.session.client_code)}
                  className="cursor-pointer rounded-xl border border-[#e3ebe8] bg-[#fafcfb] p-3.5 transition hover:border-[#2b6763] hover:bg-white"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      dir="ltr"
                      className="rounded-md bg-[#2b6763] px-2 py-0.5 font-mono text-[11px] font-bold text-white"
                    >
                      {item.session.client_code}
                    </span>
                    <div className="flex items-center gap-1">
                      {item.session.session_status && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${SESSION_STATUS_BADGE[item.session.session_status].className}`}
                        >
                          {SESSION_STATUS_BADGE[item.session.session_status].label}
                        </span>
                      )}
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600">
                        {SESSION_TYPE_LABELS[item.session.session_type]} • جلسه{" "}
                        {toPersianDigits(item.session.session_number)}
                      </span>
                    </div>
                  </div>
                  {(item.session.session_time || item.session.timezone_label) && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] text-[#526360]">
                      <Clock className="h-3 w-3 text-[#2b6763]" />
                      {item.session.session_time && (
                        <span dir="ltr" className="font-mono font-semibold">
                          {item.session.session_time}
                        </span>
                      )}
                      {item.session.timezone_label && (
                        <span>• {item.session.timezone_label}</span>
                      )}
                    </div>
                  )}
                  <p className="text-xs leading-5 text-[#2c3a37]">
                    {item.decrypted?.summary ?? "یادداشت رمزنگاری‌شده"}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onNewSessionOnDate(selectedIso)}
          className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2b6763] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#21524f]"
        >
          <Plus className="h-4 w-4" />
          ثبت جلسه در این تاریخ
        </button>
      </div>
    </div>
  );
}
