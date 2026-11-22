"use client";

import React, { useMemo, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  JALALI_MONTH_NAMES,
  JALALI_WEEKDAYS_SHORT,
  buildJalaliMonthCells,
  d2j,
  formatJalaliDisplay,
  formatJalaliVerbose,
  jalaliToGregIso,
  parseGregIso,
  todayGregIso,
} from "@/domain/jalali";
import { toFaDigits } from "@/domain/math";

interface JalaliDateInputProps {
  value: string; // Greg ISO YYYY-MM-DD or ""
  onChange: (nextIso: string) => void;
  label?: string;
  required?: boolean;
  allowEmpty?: boolean;
  placeholder?: string;
}

export function JalaliDateInput({
  value,
  onChange,
  label,
  required,
  allowEmpty = false,
  placeholder = "انتخاب تاریخ جلالی",
}: JalaliDateInputProps) {
  const [open, setOpen] = useState(false);
  const [manualText, setManualText] = useState("");
  const [manualErr, setManualErr] = useState("");

  const todayIso = useMemo(() => todayGregIso(), []);
  const anchorGreg = parseGregIso(value || todayIso) ?? parseGregIso(todayIso)!;
  const anchorJal = d2j(anchorGreg.jdn);

  const [viewJy, setViewJy] = useState(anchorJal.jy);
  const [viewJm, setViewJm] = useState(anchorJal.jm);

  const openPicker = () => {
    const g = parseGregIso(value || todayIso) ?? parseGregIso(todayIso)!;
    const j = d2j(g.jdn);
    setViewJy(j.jy);
    setViewJm(j.jm);
    setManualText(value ? formatJalaliDisplay(value) : "");
    setManualErr("");
    setOpen(true);
  };

  const monthGrid = useMemo(
    () => buildJalaliMonthCells(viewJy, viewJm),
    [viewJy, viewJm]
  );

  const stepMonth = (delta: number) => {
    let m = viewJm + delta;
    let y = viewJy;
    if (m > 12) {
      m = 1;
      y += 1;
    } else if (m < 1) {
      m = 12;
      y -= 1;
    }
    setViewJy(y);
    setViewJm(m);
  };

  const applyManual = () => {
    if (!manualText.trim()) {
      if (allowEmpty) {
        onChange("");
        setOpen(false);
        return;
      }
      setManualErr("تاریخ را به صورت ۱۴۰۴/۰۱/۱۵ وارد کنید");
      return;
    }
    const iso = jalaliToGregIso(manualText);
    if (!iso) {
      setManualErr("تاریخ جلالی معتبر نیست (مثال: ۱۴۰۳/۱۲/۳۰)");
      return;
    }
    onChange(iso);
    setOpen(false);
  };

  return (
    <div className="space-y-1.5">
      {label && (
        <label
          className="block text-sm font-semibold"
          style={{ color: "var(--st-text)" }}
        >
          {label} {required && <span style={{ color: "var(--st-danger)" }}>*</span>}
        </label>
      )}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={openPicker}
          className="st-input flex items-center justify-between text-right cursor-pointer"
        >
          <span
            className={value ? "num font-semibold" : "text-sm"}
            style={{
              color: value ? "var(--st-text)" : "var(--st-text-mute)",
            }}
          >
            {value
              ? `${formatJalaliDisplay(value)} — ${formatJalaliVerbose(value)}`
              : placeholder}
          </span>
          <Calendar className="w-4 h-4 shrink-0 opacity-75" />
        </button>
        {allowEmpty && value && (
          <button
            type="button"
            onClick={() => onChange("")}
            title="پاک کردن تاریخ"
            className="st-btn-secondary px-3"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={() => setOpen(false)}
        >
          <div
            className="st-card w-full max-w-sm p-4 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
              <h4 className="font-bold text-base">انتخاب تاریخ شمسی</h4>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-lg hover:opacity-80"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Month & Year Selector */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                className="st-btn-secondary !min-h-[40px] !px-3"
                title="ماه قبل"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-2 font-bold text-base">
                <span>{JALALI_MONTH_NAMES[viewJm - 1]}</span>
                <span className="num">{toFaDigits(viewJy)}</span>
              </div>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                className="st-btn-secondary !min-h-[40px] !px-3"
                title="ماه بعد"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center text-xs font-bold" style={{ color: "var(--st-text-dim)" }}>
              {JALALI_WEEKDAYS_SHORT.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: monthGrid.leadingBlanks }).map((_, i) => (
                <div key={`blank_${i}`} />
              ))}
              {monthGrid.days.map((d) => {
                const isSelected = d.iso === value;
                const isToday = d.iso === todayIso;
                const isFriday = d.weekdayIdx === 6;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => {
                      onChange(d.iso);
                      setOpen(false);
                    }}
                    className="num h-10 rounded-lg text-sm font-bold flex items-center justify-center cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isSelected
                        ? "var(--st-accent)"
                        : isToday
                        ? "var(--st-bg-elev2)"
                        : "transparent",
                      color: isSelected
                        ? "var(--st-on-accent)"
                        : isFriday
                        ? "var(--st-danger)"
                        : "var(--st-text)",
                      border: isToday && !isSelected
                        ? "1px solid var(--st-accent)"
                        : "1px solid transparent",
                    }}
                  >
                    {toFaDigits(d.jd)}
                  </button>
                );
              })}
            </div>

            {/* Direct Jalali Text Entry */}
            <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--st-border)" }}>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={manualText}
                  onChange={(e) => {
                    setManualText(e.target.value);
                    setManualErr("");
                  }}
                  placeholder="1404/01/20"
                  className="st-input !min-h-[40px] num text-center text-sm"
                />
                <button
                  type="button"
                  onClick={applyManual}
                  className="st-btn-secondary !min-h-[40px] text-xs shrink-0"
                >
                  ثبت دستی
                </button>
              </div>
              {manualErr && (
                <p className="text-xs font-semibold" style={{ color: "var(--st-danger)" }}>
                  {manualErr}
                </p>
              )}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onChange(todayIso);
                    setOpen(false);
                  }}
                  className="st-btn-primary !min-h-[42px] w-full text-sm"
                >
                  انتخاب امروز ({formatJalaliDisplay(todayIso)})
                </button>
                {allowEmpty && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange("");
                      setOpen(false);
                    }}
                    className="st-btn-secondary !min-h-[42px] text-sm shrink-0"
                  >
                    بدون محدودیت
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
