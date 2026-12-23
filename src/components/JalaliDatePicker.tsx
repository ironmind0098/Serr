"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  GREGORIAN_MONTH_NAMES,
  GREGORIAN_MONTH_SHORT,
  GREGORIAN_WEEKDAYS_SHORT,
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS_SHORT,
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
  parseIsoYmd,
  parseJalaliSlash,
  ymdIsoToJalali,
  type JalaliDate,
} from "@/lib/jalali";
import { toPersianDigits } from "@/lib/persian";

type CalendarSystem = "jalali" | "gregorian";

interface JalaliDatePickerProps {
  /**
   * Value format depends on `valueFormat`:
   * - "iso" (default): "YYYY-MM-DD" Gregorian ISO string
   * - "jalali": "YYYY/MM/DD" Jalali string (e.g. "1372/05/12")
   */
  value: string;
  onChange: (value: string) => void;
  valueFormat?: "iso" | "jalali";
  placeholder?: string;
  clearable?: boolean;
  className?: string;
}

export function JalaliDatePicker({
  value,
  onChange,
  valueFormat = "iso",
  placeholder = "انتخاب تاریخ...",
  clearable = false,
  className = "",
}: JalaliDatePickerProps) {
  const todayGreg = new Date();
  const todayG = {
    gy: todayGreg.getFullYear(),
    gm: todayGreg.getMonth() + 1,
    gd: todayGreg.getDate(),
  };
  const todayJ = getTodayJalali();

  const selectedJ: JalaliDate | null =
    valueFormat === "iso"
      ? ymdIsoToJalali(value)
      : parseJalaliSlash(value);

  const selectedG =
    valueFormat === "iso"
      ? parseIsoYmd(value)
      : selectedJ
        ? jalaliToGregorian(selectedJ.jy, selectedJ.jm, selectedJ.jd)
        : null;

  const [open, setOpen] = useState(false);
  const [calSystem, setCalSystem] = useState<CalendarSystem>("jalali");
  const [viewJYear, setViewJYear] = useState(selectedJ?.jy ?? todayJ.jy);
  const [viewJMonth, setViewJMonth] = useState(selectedJ?.jm ?? todayJ.jm);
  const [viewGYear, setViewGYear] = useState(selectedG?.gy ?? todayG.gy);
  const [viewGMonth, setViewGMonth] = useState(selectedG?.gm ?? todayG.gm);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (selectedJ) {
      setViewJYear(selectedJ.jy);
      setViewJMonth(selectedJ.jm);
    }
    if (selectedG) {
      setViewGYear(selectedG.gy);
      setViewGMonth(selectedG.gm);
    }
  }, [value]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleOutside);
    }
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [open]);

  function emitDateFromJalali(jy: number, jm: number, jd: number) {
    if (valueFormat === "iso") {
      onChange(jalaliToIsoYmd(jy, jm, jd));
    } else {
      onChange(toPersianDigits(formatJalaliSlash({ jy, jm, jd })));
    }
    setOpen(false);
  }

  function emitDateFromGregorian(gy: number, gm: number, gd: number) {
    if (valueFormat === "iso") {
      onChange(formatGregorianYmd(gy, gm, gd));
    } else {
      const j = gregorianToJalali(gy, gm, gd);
      onChange(toPersianDigits(formatJalaliSlash(j)));
    }
    setOpen(false);
  }

  function handleSelectToday() {
    setViewJYear(todayJ.jy);
    setViewJMonth(todayJ.jm);
    setViewGYear(todayG.gy);
    setViewGMonth(todayG.gm);
    emitDateFromJalali(todayJ.jy, todayJ.jm, todayJ.jd);
  }

  const jalaliDaysInMonth = getJalaliMonthLength(viewJYear, viewJMonth);
  const jalaliStartWeekday = getJalaliMonthStartWeekday(viewJYear, viewJMonth);

  const gregDaysInMonth = getGregorianMonthLength(viewGYear, viewGMonth);
  const gregStartWeekday = getGregorianMonthStartWeekday(viewGYear, viewGMonth);

  const displayMain = selectedJ
    ? toPersianDigits(formatJalaliSlash(selectedJ))
    : "";
  const displayGregSub = selectedG
    ? `${selectedG.gd} ${GREGORIAN_MONTH_SHORT[selectedG.gm - 1]} ${selectedG.gy}`
    : "";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#d6e0dc] bg-[#fafcfb] px-3 py-2 text-right text-xs transition hover:border-[#a7c2bc] focus:border-[#2b6763] focus:bg-white"
        >
          <span className="flex items-center gap-2 overflow-hidden">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#2b6763]" />
            {displayMain ? (
              <span className="flex items-center gap-1.5 truncate">
                <span className="font-medium text-[#1c2826]">
                  {displayMain}
                </span>
                {displayGregSub && (
                  <span
                    dir="ltr"
                    className="text-[10px] text-[#7a8c88]"
                  >
                    ({displayGregSub})
                  </span>
                )}
              </span>
            ) : (
              <span className="text-[#7a8c88]">{placeholder}</span>
            )}
          </span>
        </button>

        {clearable && value && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            title="پاک کردن تاریخ"
            className="absolute left-2 rounded-md p-1 text-[#6b7d79] hover:bg-[#eff4f2] hover:text-rose-600"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <div className="absolute top-full right-0 z-50 mt-1.5 w-72 rounded-2xl border border-[#dfe7e4] bg-white p-3.5 shadow-lg">
          {/* Calendar System Toggle */}
          <div className="mb-3 flex rounded-xl bg-[#eff4f2] p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setCalSystem("jalali")}
              className={`flex-1 rounded-lg py-1.5 transition ${
                calSystem === "jalali"
                  ? "bg-white text-[#2b6763] shadow-2xs"
                  : "text-[#526360]"
              }`}
            >
              شمسی
            </button>
            <button
              type="button"
              onClick={() => setCalSystem("gregorian")}
              className={`flex-1 rounded-lg py-1.5 transition ${
                calSystem === "gregorian"
                  ? "bg-white text-[#2b6763] shadow-2xs"
                  : "text-[#526360]"
              }`}
            >
              میلادی (Gregorian)
            </button>
          </div>

          {calSystem === "jalali" ? (
            <>
              <div className="mb-2.5 flex items-center justify-between gap-1">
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
                  className="rounded-lg p-1.5 text-[#526360] hover:bg-[#eff4f2]"
                  title="ماه قبل"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1c2826]">
                  <span>{JALALI_MONTH_NAMES[viewJMonth - 1]}</span>
                  <select
                    value={viewJYear}
                    onChange={(e) => setViewJYear(Number(e.target.value))}
                    className="rounded-md border border-[#e3ebe8] bg-[#f8fbfa] px-1.5 py-0.5 text-xs font-bold text-[#2b6763] outline-none"
                  >
                    {Array.from(
                      { length: 100 },
                      (_, i) => todayJ.jy + 5 - i
                    ).map((y) => (
                      <option key={y} value={y}>
                        {toPersianDigits(y)}
                      </option>
                    ))}
                  </select>
                </div>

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
                  className="rounded-lg p-1.5 text-[#526360] hover:bg-[#eff4f2]"
                  title="ماه بعد"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-1.5 grid grid-cols-7 text-center text-[10px] font-semibold text-[#6b7d79]">
                {JALALI_WEEKDAYS_SHORT.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-xs">
                {Array.from({ length: jalaliStartWeekday }).map((_, i) => (
                  <div key={`j-empty-${i}`} />
                ))}
                {Array.from({ length: jalaliDaysInMonth }, (_, i) => i + 1).map(
                  (day) => {
                    const isSelected =
                      selectedJ?.jy === viewJYear &&
                      selectedJ?.jm === viewJMonth &&
                      selectedJ?.jd === day;
                    const isTodayCell =
                      todayJ.jy === viewJYear &&
                      todayJ.jm === viewJMonth &&
                      todayJ.jd === day;
                    const eqG = jalaliToGregorian(viewJYear, viewJMonth, day);

                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          emitDateFromJalali(viewJYear, viewJMonth, day)
                        }
                        className={`flex h-9 flex-col items-center justify-center rounded-lg transition ${
                          isSelected
                            ? "bg-[#2b6763] font-bold text-white"
                            : isTodayCell
                              ? "border border-[#2b6763] bg-[#eaf2f0] font-bold text-[#2b6763]"
                              : "text-[#1c2826] hover:bg-[#eff4f2]"
                        }`}
                      >
                        <span className="text-xs leading-none">
                          {toPersianDigits(day)}
                        </span>
                        <span
                          className={`mt-0.5 text-[9px] leading-none ${
                            isSelected ? "text-teal-100" : "text-[#8ea09c]"
                          }`}
                        >
                          {eqG.gd}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </>
          ) : (
            <div dir="ltr">
              <div className="mb-2.5 flex items-center justify-between gap-1">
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
                  className="rounded-lg p-1.5 text-[#526360] hover:bg-[#eff4f2]"
                  title="Previous month"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex items-center gap-1.5 text-xs font-bold text-[#1c2826]">
                  <span>{GREGORIAN_MONTH_NAMES[viewGMonth - 1]}</span>
                  <select
                    value={viewGYear}
                    onChange={(e) => setViewGYear(Number(e.target.value))}
                    className="rounded-md border border-[#e3ebe8] bg-[#f8fbfa] px-1.5 py-0.5 text-xs font-bold text-[#2b6763] outline-none"
                  >
                    {Array.from(
                      { length: 100 },
                      (_, i) => todayG.gy + 5 - i
                    ).map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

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
                  className="rounded-lg p-1.5 text-[#526360] hover:bg-[#eff4f2]"
                  title="Next month"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>

              <div className="mb-1.5 grid grid-cols-7 text-center text-[10px] font-semibold text-[#6b7d79]">
                {GREGORIAN_WEEKDAYS_SHORT.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-xs">
                {Array.from({ length: gregStartWeekday }).map((_, i) => (
                  <div key={`g-empty-${i}`} />
                ))}
                {Array.from({ length: gregDaysInMonth }, (_, i) => i + 1).map(
                  (day) => {
                    const isSelected =
                      selectedG?.gy === viewGYear &&
                      selectedG?.gm === viewGMonth &&
                      selectedG?.gd === day;
                    const isTodayCell =
                      todayG.gy === viewGYear &&
                      todayG.gm === viewGMonth &&
                      todayG.gd === day;
                    const eqJ = gregorianToJalali(viewGYear, viewGMonth, day);

                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          emitDateFromGregorian(viewGYear, viewGMonth, day)
                        }
                        className={`flex h-9 flex-col items-center justify-center rounded-lg transition ${
                          isSelected
                            ? "bg-[#2b6763] font-bold text-white"
                            : isTodayCell
                              ? "border border-[#2b6763] bg-[#eaf2f0] font-bold text-[#2b6763]"
                              : "text-[#1c2826] hover:bg-[#eff4f2]"
                        }`}
                      >
                        <span className="text-xs leading-none">{day}</span>
                        <span
                          className={`mt-0.5 text-[9px] leading-none ${
                            isSelected ? "text-teal-100" : "text-[#8ea09c]"
                          }`}
                        >
                          {toPersianDigits(eqJ.jd)}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {/* Footer */}
          <div className="mt-3 flex items-center justify-between border-t border-[#eff4f2] pt-2.5">
            <button
              type="button"
              onClick={handleSelectToday}
              className="text-[11px] font-semibold text-[#2b6763] hover:underline"
            >
              امروز ({toPersianDigits(formatJalaliSlash(todayJ))})
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] text-[#6b7d79] hover:text-[#1c2826]"
            >
              بستن
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
