"use client";

import React, { useMemo, useState } from "react";
import {
  Camera,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit3,
  FolderKanban,
  History,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  ComputeResult,
  attFraction,
  receiptShare,
  wageRateFor,
} from "@/domain/engine";
import {
  addDaysGregIso,
  formatJalaliDisplay,
  formatJalaliVerbose,
  todayGregIso,
} from "@/domain/jalali";
import { B0, B2, Rational, toFaDigits } from "@/domain/math";
import {
  AttendanceKind,
  CRUD_INTROS,
  ProjectAggregate,
  TYPE_ORDER,
} from "@/domain/models";
import { JalaliDateInput } from "./JalaliDateInput";
import { MoneyInput, MoneyText } from "./MoneyInput";

export type NavKey =
  | "today"
  | "dashboard"
  | "attendance"
  | "expenses"
  | "receipts"
  | "payouts"
  | "transfers"
  | "adjustments"
  | "wages"
  | "users"
  | "reports"
  | "settlement"
  | "health"
  | "projects"
  | "guide"
  | "settings";

interface CommonScreenProps {
  agg: ProjectAggregate;
  R: ComputeResult;
  onNavigate: (nav: NavKey) => void;
  onMutate: (
    body: Record<string, unknown>,
    successMsg?: string,
    enableUndo?: boolean
  ) => Promise<{ auditId?: string | null; entityId?: string } | null>;
  onUploadAttachment: (params: {
    ownerType: "expense" | "receipt" | "payout";
    ownerId: string;
    file: File;
  }) => Promise<void>;
  celebrateUserId: string | null;
}

function attBadgeText(kind?: AttendanceKind, halfHours?: number): string {
  if (!kind) return "ثبت‌نشده";
  if (kind === "FULL") return "کامل (۱)";
  if (kind === "HALF") return "نصفه (۰٫۵)";
  if (kind === "ABSENT") return "غایب (۰)";
  const h = new Rational(BigInt(halfHours ?? 16), B2).toDecimalString(1);
  return `${toFaDigits(h)} ساعت`;
}

// ============================================================================
// 1. "امروز" (Today Quick Start Screen — Sec 13.2)
// ============================================================================
export function TodayScreen({
  agg,
  R,
  onNavigate,
  onMutate,
  celebrateUserId,
}: CommonScreenProps) {
  const todayIso = useMemo(() => todayGregIso(), []);
  const [hourlyModalUser, setHourlyModalUser] = useState<{
    id: string;
    name: string;
    halfHours: number;
  } | null>(null);
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);

  const activeUsers = useMemo(
    () =>
      agg.users
        .filter((u) => u.deletedAt == null && u.active)
        .sort(
          (a, b) =>
            (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) ||
            a.createdAt - b.createdAt
        ),
    [agg.users]
  );

  const todayAttMap = useMemo(() => {
    const m = new Map<string, { kind: AttendanceKind; halfHours: number }>();
    for (const a of agg.attendance) {
      if (a.date === todayIso) {
        m.set(a.userId, { kind: a.kind, halfHours: a.halfHours });
      }
    }
    return m;
  }, [agg.attendance, todayIso]);

  const ot = Rational.fromDecimalString(agg.project.overtimeFactor || "1", Rational.ONE);

  return (
    <div className="space-y-5">
      {/* 3 Compact KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate("dashboard")}
          className="st-card p-4 text-right cursor-pointer hover:opacity-95"
        >
          <div className="text-xs font-semibold" style={{ color: "var(--st-text-dim)" }}>
            مانده قابل تقسیم
          </div>
          <div className="mt-1.5 text-lg font-extrabold">
            <MoneyText amount={R.profit} signed colored />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("expenses")}
          className="st-card p-4 text-right cursor-pointer hover:opacity-95"
        >
          <div className="text-xs font-semibold" style={{ color: "var(--st-text-dim)" }}>
            هزینه امروز ({formatJalaliDisplay(todayIso)})
          </div>
          <div className="mt-1.5 text-lg font-extrabold">
            <MoneyText amount={R.todayExpenses} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("payouts")}
          className="st-card p-4 text-right cursor-pointer hover:opacity-95"
        >
          <div className="text-xs font-semibold" style={{ color: "var(--st-text-dim)" }}>
            مانده شاگردان (طلب پرداخت‌نشده)
          </div>
          <div className="mt-1.5 text-lg font-extrabold">
            <MoneyText amount={R.unpaidWages} colored={R.unpaidWages > B0} />
          </div>
        </button>
      </div>

      {/* Quick Shortcuts for Expense & Employer Receipt */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => onNavigate("expenses")}
          className="st-btn-primary text-sm flex-1 sm:flex-none"
        >
          <Plus className="w-4 h-4" />
          ثبت هزینه جدید
        </button>
        <button
          type="button"
          onClick={() => onNavigate("receipts")}
          className="st-btn-secondary text-sm flex-1 sm:flex-none"
        >
          <Plus className="w-4 h-4" />
          ثبت واریزی کارفرما
        </button>
        <button
          type="button"
          onClick={() => setConfirmMarkAll(true)}
          className="st-btn-secondary text-sm mr-auto"
        >
          <CheckCheck className="w-4 h-4" />
          حاضر زدن همه امروز
        </button>
      </div>

      {/* Today's Large Touch Attendance Cards (min 56px buttons) */}
      <div className="st-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
          <div>
            <h2 className="font-extrabold text-base sm:text-lg">
              ثبت سریع حضور امروز — {formatJalaliVerbose(todayIso)}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--st-text-dim)" }}>
              برای هر نفر وضعیت کارکرد امروز را با یک لمس مشخص کنید.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("attendance")}
            className="text-xs font-bold px-3 py-1.5 rounded-lg st-card-sub cursor-pointer"
          >
            نمای کامل و ماتریس حضور ←
          </button>
        </div>

        {activeUsers.length === 0 ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm" style={{ color: "var(--st-text-dim)" }}>
              هیچ کاربر فعالی در کارگاه وجود ندارد.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("users")}
              className="st-btn-primary text-sm"
            >
              <UserPlus className="w-4 h-4" />
              تعریف کاربران کارگاه
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {activeUsers.map((u) => {
              const cur = todayAttMap.get(u.id);
              const isCelebrating = celebrateUserId === u.id;
              return (
                <div
                  key={u.id}
                  className={`st-card-sub p-3.5 space-y-3 ${
                    isCelebrating ? "st-celebrate" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-base flex items-center gap-2">
                        <span>{u.name}</span>
                        <span
                          className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                          style={{
                            backgroundColor: "var(--st-bg-elev)",
                            border: "1px solid var(--st-border)",
                            color:
                              u.type === "master"
                                ? "var(--st-accent)"
                                : "var(--st-text-dim)",
                          }}
                        >
                          {u.type === "master"
                            ? "اوستا"
                            : u.type === "apprentice"
                            ? "شاگرد"
                            : "پرسنل سایر"}
                        </span>
                      </div>
                      {u.role && (
                        <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                          {u.role}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className="num text-xs font-bold px-2.5 py-1 rounded-lg"
                        style={{
                          backgroundColor: cur
                            ? "var(--st-accent)"
                            : "var(--st-bg-elev)",
                          color: cur
                            ? "var(--st-on-accent)"
                            : "var(--st-text-mute)",
                        }}
                      >
                        {attBadgeText(cur?.kind, cur?.halfHours)}
                      </span>
                      {cur && (
                        <button
                          type="button"
                          title="پاک کردن وضعیت امروز"
                          onClick={() =>
                            onMutate(
                              {
                                action: "set_attendance",
                                date: todayIso,
                                userId: u.id,
                                kind: "CLEAR",
                              },
                              `وضعیت امروز «${u.name}» پاک شد`,
                              true
                            )
                          }
                          className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* 4 Touch Buttons >= 56px height per Sec 2.4 */}
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { kind: "FULL", label: "کامل", sub: "۸ ساعت" },
                        { kind: "HALF", label: "نصفه", sub: "۴ ساعت" },
                        { kind: "ABSENT", label: "غایب", sub: "۰" },
                      ] as const
                    ).map((btn) => {
                      const selected = cur?.kind === btn.kind;
                      return (
                        <button
                          key={btn.kind}
                          type="button"
                          onClick={() =>
                            onMutate(
                              {
                                action: "set_attendance",
                                date: todayIso,
                                userId: u.id,
                                kind: btn.kind,
                              },
                              `حضور «${u.name}» ثبت شد`,
                              true
                            )
                          }
                          className="min-h-[56px] rounded-xl flex flex-col items-center justify-center text-xs font-bold cursor-pointer transition-all"
                          style={{
                            backgroundColor: selected
                              ? btn.kind === "ABSENT"
                                ? "var(--st-danger)"
                                : "var(--st-accent)"
                              : "var(--st-bg-elev)",
                            color: selected
                              ? "#ffffff"
                              : "var(--st-text)",
                            border: `1px solid ${
                              selected ? "transparent" : "var(--st-border-strong)"
                            }`,
                          }}
                        >
                          <span>{btn.label}</span>
                          <span className="text-[10px] opacity-80 num">{btn.sub}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() =>
                        setHourlyModalUser({
                          id: u.id,
                          name: u.name,
                          halfHours:
                            cur?.kind === "HOURS" ? cur.halfHours : 18,
                        })
                      }
                      className="min-h-[56px] rounded-xl flex flex-col items-center justify-center text-xs font-bold cursor-pointer transition-all"
                      style={{
                        backgroundColor:
                          cur?.kind === "HOURS"
                            ? "var(--st-info)"
                            : "var(--st-bg-elev)",
                        color:
                          cur?.kind === "HOURS" ? "#ffffff" : "var(--st-text)",
                        border: `1px solid ${
                          cur?.kind === "HOURS"
                            ? "transparent"
                            : "var(--st-border-strong)"
                        }`,
                      }}
                    >
                      <span>ساعتی</span>
                      <span className="text-[10px] opacity-80 num">
                        {cur?.kind === "HOURS"
                          ? `${toFaDigits(
                              new Rational(BigInt(cur.halfHours), B2).toDecimalString(1)
                            )} س`
                          : "۰٫۵..۲۴"}
                      </span>
                    </button>
                  </div>

                  {cur?.kind === "ABSENT" && (
                    <p className="text-[11px] font-medium" style={{ color: "var(--st-warn)" }}>
                      یادآوری جریمه غیبت: ضریب {toFaDigits(agg.project.absentPenalty || "0.5")} روز از کارکرد کسر می‌شود.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Hourly Cell Menu Modal (0.5..24 step 0.5) */}
      {hourlyModalUser && (
        <HourlyPickerModal
          userName={hourlyModalUser.name}
          dateIso={todayIso}
          initialHalfHours={hourlyModalUser.halfHours}
          overtimeFactor={ot}
          onClose={() => setHourlyModalUser(null)}
          onSave={async (hh) => {
            await onMutate(
              {
                action: "set_attendance",
                date: todayIso,
                userId: hourlyModalUser.id,
                kind: "HOURS",
                halfHours: hh,
              },
              `ساعت کاری «${hourlyModalUser.name}» ثبت شد`,
              true
            );
            setHourlyModalUser(null);
          }}
        />
      )}

      {/* Confirm Dialog for Mark All Present */}
      {confirmMarkAll && (
        <ConfirmDialog
          title="حاضر زدن همه پرسنل فعال"
          message={`آیا مطمئن هستید که برای همه ${toFaDigits(
            activeUsers.length
          )} کاربر فعال در تاریخ امروز (${formatJalaliDisplay(
            todayIso
          )}) کارکرد «کامل (۸ ساعت)» ثبت شود؟`}
          confirmText="بله، ثبت کامل برای همه"
          onCancel={() => setConfirmMarkAll(false)}
          onConfirm={async () => {
            setConfirmMarkAll(false);
            await onMutate(
              { action: "mark_all_present", date: todayIso },
              "حضور کامل برای همه افراد فعال ثبت شد",
              false
            );
          }}
        />
      )}
    </div>
  );
}

// ============================================================================
// 2. "حضور و غیاب" (Attendance Cards + Matrix + Future Date Confirm)
// ============================================================================
export function AttendanceScreen({
  agg,
  onMutate,
  onNavigate,
  celebrateUserId,
}: CommonScreenProps) {
  const todayIso = useMemo(() => todayGregIso(), []);
  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [viewMode, setViewMode] = useState<"cards" | "matrix">("cards");
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);
  const [futureConfirmPending, setFutureConfirmPending] = useState<
    (() => Promise<void>) | null
  >(null);
  const [cellModal, setCellModal] = useState<{
    userId: string;
    userName: string;
    dateIso: string;
    halfHours: number;
  } | null>(null);

  const ot = Rational.fromDecimalString(agg.project.overtimeFactor || "1", Rational.ONE);

  const activeUsers = useMemo(
    () =>
      agg.users
        .filter((u) => u.deletedAt == null && u.active)
        .sort(
          (a, b) =>
            (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) ||
            a.createdAt - b.createdAt
        ),
    [agg.users]
  );

  const attLookup = useMemo(() => {
    const m = new Map<string, { kind: AttendanceKind; halfHours: number }>();
    for (const a of agg.attendance) {
      m.set(`${a.date}|${a.userId}`, {
        kind: a.kind,
        halfHours: a.halfHours,
      });
    }
    return m;
  }, [agg.attendance]);

  const matrixDates = useMemo(() => {
    const arr: string[] = [];
    for (let i = -6; i <= 0; i++) {
      arr.push(addDaysGregIso(selectedDate, i));
    }
    return arr;
  }, [selectedDate]);

  const guardedWrite = async (dateIso: string, fn: () => Promise<void>) => {
    if (dateIso > todayIso) {
      setFutureConfirmPending(() => fn);
      return;
    }
    await fn();
  };

  const cycleMatrixCell = (dateIso: string, userId: string, userName: string) => {
    const cur = attLookup.get(`${dateIso}|${userId}`);
    // Cycle per Sec 3.4: empty -> FULL(1) -> HALF(0.5) -> ABSENT(0) -> CLEAR
    const nextKind: "FULL" | "HALF" | "ABSENT" | "CLEAR" = !cur
      ? "FULL"
      : cur.kind === "FULL"
      ? "HALF"
      : cur.kind === "HALF"
      ? "ABSENT"
      : "CLEAR";

    guardedWrite(dateIso, async () => {
      await onMutate(
        {
          action: "set_attendance",
          date: dateIso,
          userId,
          kind: nextKind,
        },
        `کارکرد «${userName}» به‌روزرسانی شد`,
        true
      );
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <div className="st-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode("cards")}
            className={
              viewMode === "cards"
                ? "st-btn-primary !min-h-[42px] text-xs"
                : "st-btn-secondary !min-h-[42px] text-xs"
            }
          >
            کارت‌های افراد
          </button>
          <button
            type="button"
            onClick={() => setViewMode("matrix")}
            className={
              viewMode === "matrix"
                ? "st-btn-primary !min-h-[42px] text-xs"
                : "st-btn-secondary !min-h-[42px] text-xs"
            }
          >
            ماتریس روز × نفر
          </button>
        </div>

        {/* Day Roller + Jalali Date Picker */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(addDaysGregIso(selectedDate, -1))}
            className="st-btn-secondary !min-h-[42px] !px-3 text-xs"
            title="روز قبل"
          >
            <ChevronRight className="w-4 h-4" />
            روز قبل
          </button>
          <div className="w-60">
            <JalaliDateInput value={selectedDate} onChange={setSelectedDate} />
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(addDaysGregIso(selectedDate, 1))}
            className="st-btn-secondary !min-h-[42px] !px-3 text-xs"
            title="روز بعد"
          >
            روز بعد
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {viewMode === "cards" ? (
        <div className="st-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
            <div>
              <h3 className="font-bold text-base">
                لیست حضور — {formatJalaliVerbose(selectedDate)}
              </h3>
              {selectedDate > todayIso && (
                <p className="text-xs font-semibold mt-0.5" style={{ color: "var(--st-warn)" }}>
                  توجه: تاریخ انتخابی در آینده است و پیش از ثبت تأییدیه گرفته می‌شود.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setConfirmMarkAll(true)}
              className="st-btn-secondary !min-h-[42px] text-xs"
            >
              <CheckCheck className="w-4 h-4" />
              حاضر زدن همه (کامل ۸ ساعت)
            </button>
          </div>

          {activeUsers.length === 0 ? (
            <div className="text-center py-8 space-y-3">
              <p className="text-sm" style={{ color: "var(--st-text-dim)" }}>
                کاربر فعالی برای ثبت حضور وجود ندارد.
              </p>
              <button
                type="button"
                onClick={() => onNavigate("users")}
                className="st-btn-primary text-sm"
              >
                افزودن کاربر
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {activeUsers.map((u) => {
                const cur = attLookup.get(`${selectedDate}|${u.id}`);
                const userWages = agg.wages.filter((w) => w.userId === u.id);
                const curRate =
                  u.type !== "master"
                    ? wageRateFor(userWages, selectedDate)
                    : B0;

                return (
                  <div
                    key={u.id}
                    className={`st-card-sub p-3.5 space-y-3 ${
                      celebrateUserId === u.id ? "st-celebrate" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold">{u.name}</div>
                        <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                          {u.type === "master" ? (
                            `اوستا • ضریب ${toFaDigits(u.workFactor)}`
                          ) : curRate > B0 ? (
                            <>
                              نرخ روزانه: <MoneyText amount={curRate} />
                            </>
                          ) : (
                            <span style={{ color: "var(--st-danger)" }}>
                              بدون نرخ دستمزد!
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className="num text-xs font-bold px-2.5 py-1 rounded-lg"
                        style={{
                          backgroundColor: cur
                            ? "var(--st-accent)"
                            : "var(--st-bg-elev)",
                          color: cur
                            ? "var(--st-on-accent)"
                            : "var(--st-text-mute)",
                        }}
                      >
                        {attBadgeText(cur?.kind, cur?.halfHours)}
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-1.5">
                      {(
                        [
                          { kind: "FULL", label: "کامل" },
                          { kind: "HALF", label: "نصفه" },
                          { kind: "ABSENT", label: "غایب" },
                        ] as const
                      ).map((b) => {
                        const sel = cur?.kind === b.kind;
                        return (
                          <button
                            key={b.kind}
                            type="button"
                            onClick={() =>
                              guardedWrite(selectedDate, async () => {
                                await onMutate(
                                  {
                                    action: "set_attendance",
                                    date: selectedDate,
                                    userId: u.id,
                                    kind: b.kind,
                                  },
                                  `وضعیت «${u.name}» ثبت شد`,
                                  true
                                );
                              })
                            }
                            className="min-h-[56px] rounded-xl text-xs font-bold cursor-pointer"
                            style={{
                              backgroundColor: sel
                                ? b.kind === "ABSENT"
                                  ? "var(--st-danger)"
                                  : "var(--st-accent)"
                                : "var(--st-bg-elev)",
                              color: sel ? "#ffffff" : "var(--st-text)",
                              border: "1px solid var(--st-border-strong)",
                            }}
                          >
                            {b.label}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() =>
                          setCellModal({
                            userId: u.id,
                            userName: u.name,
                            dateIso: selectedDate,
                            halfHours:
                              cur?.kind === "HOURS" ? cur.halfHours : 16,
                          })
                        }
                        className="min-h-[56px] rounded-xl text-xs font-bold cursor-pointer"
                        style={{
                          backgroundColor:
                            cur?.kind === "HOURS"
                              ? "var(--st-info)"
                              : "var(--st-bg-elev)",
                          color:
                            cur?.kind === "HOURS" ? "#ffffff" : "var(--st-text)",
                          border: "1px solid var(--st-border-strong)",
                        }}
                      >
                        ساعتی
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          guardedWrite(selectedDate, async () => {
                            await onMutate(
                              {
                                action: "set_attendance",
                                date: selectedDate,
                                userId: u.id,
                                kind: "CLEAR",
                              },
                              `کارکرد «${u.name}» پاک شد`,
                              true
                            );
                          })
                        }
                        className="min-h-[56px] rounded-xl text-xs font-semibold cursor-pointer"
                        style={{
                          backgroundColor: "var(--st-bg-elev)",
                          color: "var(--st-text-dim)",
                          border: "1px solid var(--st-border)",
                        }}
                      >
                        پاک
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Matrix View: Day x Person */
        <div className="st-card p-4 overflow-x-auto space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
              لمس خانه: چرخش (خالی ← ۱ ← ۰٫۵ ← ۰ ← پاک) • لمس آیکون ساعت: ورود ساعت دقیق و اضافه‌کار
            </p>
          </div>
          <table className="w-full text-sm border-collapse min-w-[640px]">
            <thead>
              <tr>
                <th className="p-2.5 text-right border-b font-bold" style={{ borderColor: "var(--st-border-strong)" }}>
                  نام شخص
                </th>
                {matrixDates.map((d) => (
                  <th
                    key={d}
                    className="p-2 text-center border-b num text-xs font-bold"
                    style={{ borderColor: "var(--st-border-strong)" }}
                  >
                    {formatJalaliDisplay(d).slice(5)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeUsers.map((u) => (
                <tr key={u.id} className="border-b" style={{ borderColor: "var(--st-border)" }}>
                  <td className="p-2.5 font-bold whitespace-nowrap">{u.name}</td>
                  {matrixDates.map((d) => {
                    const cur = attLookup.get(`${d}|${u.id}`);
                    const label = !cur
                      ? "—"
                      : cur.kind === "FULL"
                      ? "۱"
                      : cur.kind === "HALF"
                      ? "۰٫۵"
                      : cur.kind === "ABSENT"
                      ? "۰"
                      : `${toFaDigits(
                          new Rational(BigInt(cur.halfHours), B2).toDecimalString(1)
                        )}س`;
                    return (
                      <td key={d} className="p-1.5 text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => cycleMatrixCell(d, u.id, u.name)}
                            className="num min-w-[48px] min-h-[48px] px-2 rounded-lg font-bold text-xs cursor-pointer"
                            style={{
                              backgroundColor: !cur
                                ? "var(--st-bg-elev2)"
                                : cur.kind === "ABSENT"
                                ? "var(--st-danger)"
                                : cur.kind === "HOURS"
                                ? "var(--st-info)"
                                : "var(--st-accent)",
                              color: !cur ? "var(--st-text-mute)" : "#ffffff",
                            }}
                          >
                            {label}
                          </button>
                          <button
                            type="button"
                            title="تنظیم ساعت دقیق"
                            onClick={() =>
                              setCellModal({
                                userId: u.id,
                                userName: u.name,
                                dateIso: d,
                                halfHours:
                                  cur?.kind === "HOURS" ? cur.halfHours : 16,
                              })
                            }
                            className="p-1.5 rounded-md st-card-sub hover:opacity-80 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cellModal && (
        <HourlyPickerModal
          userName={cellModal.userName}
          dateIso={cellModal.dateIso}
          initialHalfHours={cellModal.halfHours}
          overtimeFactor={ot}
          onClose={() => setCellModal(null)}
          onSave={async (hh) => {
            const target = cellModal;
            setCellModal(null);
            await guardedWrite(target.dateIso, async () => {
              await onMutate(
                {
                  action: "set_attendance",
                  date: target.dateIso,
                  userId: target.userId,
                  kind: "HOURS",
                  halfHours: hh,
                },
                `ساعت کاری «${target.userName}» ثبت شد`,
                true
              );
            });
          }}
        />
      )}

      {confirmMarkAll && (
        <ConfirmDialog
          title="حاضر زدن همه"
          message={`برای تمام افراد فعال در تاریخ ${formatJalaliDisplay(
            selectedDate
          )} وضعیت «کامل (۸ ساعت)» ثبت شود؟`}
          confirmText="تأیید و ثبت"
          onCancel={() => setConfirmMarkAll(false)}
          onConfirm={async () => {
            setConfirmMarkAll(false);
            await guardedWrite(selectedDate, async () => {
              await onMutate(
                { action: "mark_all_present", date: selectedDate },
                "حضور کامل برای همه افراد فعال ثبت شد"
              );
            });
          }}
        />
      )}

      {futureConfirmPending && (
        <ConfirmDialog
          title="ثبت حضور در تاریخ آینده"
          message="تاریخ انتخابی بعد از امروز است. آیا از ثبت حضور برای تاریخ آینده اطمینان دارید؟"
          confirmText="بله، ثبت شود"
          onCancel={() => setFutureConfirmPending(null)}
          onConfirm={async () => {
            const fn = futureConfirmPending;
            setFutureConfirmPending(null);
            if (fn) await fn();
          }}
        />
      )}
    </div>
  );
}

function HourlyPickerModal({
  userName,
  dateIso,
  initialHalfHours,
  overtimeFactor,
  onClose,
  onSave,
}: {
  userName: string;
  dateIso: string;
  initialHalfHours: number;
  overtimeFactor: Rational;
  onClose: () => void;
  onSave: (halfHours: number) => Promise<void>;
}) {
  const [hh, setHh] = useState(
    Math.max(1, Math.min(48, initialHalfHours || 16))
  );
  const hoursRat = new Rational(BigInt(hh), B2);
  const dayEq = attFraction("HOURS", hh, overtimeFactor) ?? Rational.ZERO;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
      onClick={onClose}
    >
      <div
        className="st-card w-full max-w-md p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
          <div>
            <h4 className="font-bold text-base">ثبت کارکرد ساعتی — {userName}</h4>
            <p className="text-xs num" style={{ color: "var(--st-text-dim)" }}>
              تاریخ: {formatJalaliDisplay(dateIso)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-center py-2 space-y-1 st-card-sub">
          <div className="num text-2xl font-extrabold" style={{ color: "var(--st-accent)" }}>
            {toFaDigits(hoursRat.toDecimalString(1))} ساعت
          </div>
          <div className="text-xs font-semibold" style={{ color: "var(--st-text-dim)" }}>
            معادل روز کاری (با ضریب اضافه‌کار ×
            {toFaDigits(overtimeFactor.toDecimalString(2))}):{" "}
            <span className="num font-bold" style={{ color: "var(--st-text)" }}>
              {toFaDigits(dayEq.toDecimalString(3))} روز
            </span>
          </div>
        </div>

        <input
          type="range"
          min={1}
          max={48}
          step={1}
          value={hh}
          onChange={(e) => setHh(Number(e.target.value))}
          className="w-full accent-[var(--st-accent)] cursor-pointer"
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setHh((v) => Math.max(1, v - 1))}
            className="st-btn-secondary flex-1 text-xs"
          >
            − نیم ساعت
          </button>
          <button
            type="button"
            onClick={() => setHh(16)}
            className="st-btn-secondary text-xs"
          >
            پایه (۸ س)
          </button>
          <button
            type="button"
            onClick={() => setHh((v) => Math.min(48, v + 1))}
            className="st-btn-secondary flex-1 text-xs"
          >
            + نیم ساعت
          </button>
        </div>

        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => onSave(hh)}
            className="st-btn-primary flex-1"
          >
            <Check className="w-4 h-4" />
            ثبت ساعت کارکرد
          </button>
          <button type="button" onClick={onClose} className="st-btn-secondary">
            انصراف
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. All 7 CRUD Screens (Expenses, Receipts, Payouts, Transfers, Adjustments, Wages, Users)
// ============================================================================
export function CrudEntityScreen({
  mode,
  agg,
  R,
  onMutate,
  onNavigate,
  onUploadAttachment,
}: CommonScreenProps & {
  mode:
    | "expenses"
    | "receipts"
    | "payouts"
    | "transfers"
    | "adjustments"
    | "wages"
    | "users";
}) {
  const todayIso = useMemo(() => todayGregIso(), []);
  const [search, setSearch] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [cascadeDeleteUser, setCascadeDeleteUser] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [formErr, setFormErr] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  // Unified form state across the 7 CRUD screens
  const [editId, setEditId] = useState<string | null>(null);
  const [fDate, setFDate] = useState(todayIso);
  const [fDateTo, setFDateTo] = useState(todayIso);
  const [fAmount, setFAmount] = useState("");
  const [fDesc, setFDesc] = useState("");
  const [fCatId, setFCatId] = useState(agg.categories[0]?.id ?? "");
  const [fPayerId, setFPayerId] = useState("shared");
  const [fUserId, setFUserId] = useState("");
  const [fFromId, setFFromId] = useState("");
  const [fToId, setFToId] = useState("");
  const [fTrfKind, setFTrfKind] = useState<"peer" | "advance">("peer");
  const [fAdjKind, setFAdjKind] = useState<
    "bonus" | "penalty" | "assistance" | "settle"
  >("bonus");
  const [fActive, setFActive] = useState(true);
  const [fName, setFName] = useState("");
  const [fUserType, setFUserType] = useState<"master" | "apprentice" | "custom">(
    "apprentice"
  );
  const [fRole, setFRole] = useState("");
  const [fWorkFactor, setFWorkFactor] = useState("1");

  const nonDeletedUsers = useMemo(
    () =>
      agg.users
        .filter((u) => u.deletedAt == null)
        .sort(
          (a, b) =>
            (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) ||
            a.createdAt - b.createdAt
        ),
    [agg.users]
  );

  const masters = useMemo(
    () => nonDeletedUsers.filter((u) => u.type === "master"),
    [nonDeletedUsers]
  );
  const nonMasters = useMemo(
    () => nonDeletedUsers.filter((u) => u.type !== "master"),
    [nonDeletedUsers]
  );
  const userMap = useMemo(
    () => new Map(agg.users.map((u) => [u.id, u])),
    [agg.users]
  );
  const catMap = useMemo(
    () => new Map(agg.categories.map((c) => [c.id, c.name])),
    [agg.categories]
  );

  const resetForm = () => {
    setEditId(null);
    setFDate(todayIso);
    setFDateTo(todayIso);
    setFAmount("");
    setFDesc("");
    setFCatId(agg.categories[0]?.id ?? "");
    setFPayerId("shared");
    setFUserId(nonMasters[0]?.id ?? nonDeletedUsers[0]?.id ?? "");
    setFFromId(masters[0]?.id ?? "");
    setFToId(masters[1]?.id ?? masters[0]?.id ?? "");
    setFTrfKind("peer");
    setFAdjKind("bonus");
    setFActive(true);
    setFName("");
    setFUserType("apprentice");
    setFRole("");
    setFWorkFactor("1");
    setPendingFile(null);
    setFormErr("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr("");

    const singularMap = {
      expenses: "expense",
      receipts: "receipt",
      payouts: "payout",
      transfers: "transfer",
      adjustments: "adjustment",
      wages: "wage",
      users: "user",
    } as const;
    const entity = singularMap[mode];

    let payload: Record<string, unknown> = { id: editId || undefined };

    if (mode === "expenses") {
      if (!fDate || !fAmount || !fDesc.trim()) {
        setFormErr("تاریخ، مبلغ و شرح هزینه الزامی است");
        return;
      }
      payload = {
        ...payload,
        date: fDate,
        amount: fAmount,
        description: fDesc.trim(),
        categoryId: fCatId || null,
        payerId: fPayerId || "shared",
        active: fActive,
      };
    } else if (mode === "receipts") {
      if (!fDate || !fDateTo || !fAmount) {
        setFormErr("تاریخ شروع، تاریخ پایان و مبلغ الزامی است");
        return;
      }
      if (fDate > fDateTo) {
        setFormErr("تاریخ شروع نباید بعد از تاریخ پایان باشد");
        return;
      }
      payload = {
        ...payload,
        dateFrom: fDate,
        dateTo: fDateTo,
        amount: fAmount,
        description: fDesc.trim(),
        active: fActive,
      };
    } else if (mode === "payouts") {
      const uid = fUserId || nonMasters[0]?.id || "";
      if (!uid || !fAmount) {
        setFormErr("دریافت‌کننده و مبلغ الزامی است");
        return;
      }
      payload = {
        ...payload,
        date: fDate,
        userId: uid,
        amount: fAmount,
        description: fDesc.trim(),
        active: fActive,
      };
    } else if (mode === "transfers") {
      if (!fToId) {
        setFormErr("دریافت‌کننده را انتخاب کنید");
        return;
      }
      if (fTrfKind === "peer" && (!fFromId || fFromId === fToId)) {
        setFormErr("پرداخت‌کننده و دریافت‌کننده باید دو اوستای متفاوت باشند");
        return;
      }
      if (!fAmount) {
        setFormErr("مبلغ انتقال الزامی است");
        return;
      }
      payload = {
        ...payload,
        date: fDate,
        kind: fTrfKind,
        fromId: fTrfKind === "peer" ? fFromId : null,
        toId: fToId,
        amount: fAmount,
        description: fDesc.trim(),
        active: fActive,
      };
    } else if (mode === "adjustments") {
      const uid = fUserId || nonDeletedUsers[0]?.id || "";
      if (!uid) {
        setFormErr("شخص را انتخاب کنید");
        return;
      }
      const targetUser = userMap.get(uid);
      if (fAdjKind === "settle" && targetUser?.type !== "master") {
        setFormErr("تسویه نقدی فقط برای اوستا ثبت می‌شود");
        return;
      }
      if (!fAmount) {
        setFormErr("مبلغ الزامی است");
        return;
      }
      payload = {
        ...payload,
        date: fDate,
        userId: uid,
        kind: fAdjKind,
        amount: fAmount,
        description: fDesc.trim(),
        active: fActive,
      };
    } else if (mode === "wages") {
      const uid = fUserId || nonMasters[0]?.id || "";
      if (!uid || !fAmount || !fDate) {
        setFormErr("انتخاب شاگرد، نرخ روزانه و تاریخ اعمال الزامی است");
        return;
      }
      payload = {
        ...payload,
        userId: uid,
        rate: fAmount,
        effectiveDate: fDate,
      };
    } else if (mode === "users") {
      if (!fName.trim()) {
        setFormErr("نام کاربر الزامی است");
        return;
      }
      const wfRat = Rational.fromDecimalString(fWorkFactor || "1", Rational.ONE);
      if (
        fUserType === "master" &&
        (wfRat.isNegative() || wfRat.cmp(Rational.fromInt(100)) > 0)
      ) {
        setFormErr("ضریب کارکرد اوستا باید بین ۰ تا ۱۰۰ باشد");
        return;
      }
      payload = {
        ...payload,
        name: fName.trim(),
        type: fUserType,
        role: fRole.trim(),
        workFactor: fUserType === "master" ? wfRat.toDecimalString(2) : "1",
        active: fActive,
      };
    }

    const res = await onMutate(
      { action: "upsert_entity", entity, payload },
      editId ? "ویرایش با موفقیت ذخیره شد" : "رکورد جدید ثبت شد",
      true
    );

    if (
      res?.entityId &&
      pendingFile &&
      (entity === "expense" || entity === "receipt" || entity === "payout")
    ) {
      await onUploadAttachment({
        ownerType: entity,
        ownerId: res.entityId,
        file: pendingFile,
      });
    }

    if (res) {
      resetForm();
    }
  };

  // Filtered rows & totals
  const q = search.trim().toLowerCase();

  // Receipt share preview note
  const receiptPreviewShare = useMemo(() => {
    if (mode !== "receipts" || !fAmount || !fDate || !fDateTo || fDate > fDateTo) {
      return null;
    }
    return receiptShare(
      { dateFrom: fDate, dateTo: fDateTo, amount: fAmount },
      R.range
    );
  }, [mode, fAmount, fDate, fDateTo, R.range]);

  const entityAuditRows = useMemo(() => {
    const singular = {
      expenses: "expense",
      receipts: "receipt",
      payouts: "payout",
      transfers: "transfer",
      adjustments: "adjustment",
      wages: "wage",
      users: "user",
    }[mode];
    return agg.auditLog.filter((a) => a.entity === singular);
  }, [agg.auditLog, mode]);

  return (
    <div className="space-y-5">
      {/* Intro Banner + History Toggle */}
      <div className="st-card p-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
          {CRUD_INTROS[mode]}
        </p>
        <div className="flex items-center gap-2 mr-auto">
          {mode === "expenses" && (
            <button
              type="button"
              onClick={() => setShowCatModal(true)}
              className="st-btn-secondary !min-h-[40px] text-xs"
            >
              <FolderKanban className="w-4 h-4" />
              مدیریت دسته‌ها
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="st-btn-secondary !min-h-[40px] text-xs"
          >
            <History className="w-4 h-4" />
            تاریخچه تغییرات ({toFaDigits(entityAuditRows.length)})
          </button>
        </div>
      </div>

      {/* Empty Staff Guard for Payouts & Wages */}
      {(mode === "payouts" || mode === "wages") && nonMasters.length === 0 ? (
        <div className="st-card p-8 text-center space-y-3">
          <p className="font-bold text-base">
            {mode === "payouts"
              ? "ابتدا یک شاگرد یا پرسنل تعریف کنید"
              : "ابتدا یک شاگرد یا پرسنل در بخش کاربران تعریف کنید"}
          </p>
          <button
            type="button"
            onClick={() => onNavigate("users")}
            className="st-btn-primary text-sm"
          >
            <UserPlus className="w-4 h-4" />
            رفتن به بخش کاربران
          </button>
        </div>
      ) : (
        /* Add / Edit Form */
        <form onSubmit={handleSubmit} className="st-card p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
            <h3 className="font-bold text-base">
              {editId ? "ویرایش رکورد انتخاب‌شده" : "ثبت مورد جدید"}
            </h3>
            {editId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold underline cursor-pointer"
                style={{ color: "var(--st-danger)" }}
              >
                لغو ویرایش
              </button>
            )}
          </div>

          {mode === "expenses" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <JalaliDateInput
                label="تاریخ هزینه"
                required
                value={fDate}
                onChange={setFDate}
              />
              <MoneyInput
                label="مبلغ هزینه"
                required
                value={fAmount}
                onChange={setFAmount}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">
                  شرح هزینه <span style={{ color: "var(--st-danger)" }}>*</span>
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  placeholder="مثلاً خرید سیمان و گچ"
                  className="st-input"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold">دسته‌بندی</label>
                  <select
                    value={fCatId}
                    onChange={(e) => setFCatId(e.target.value)}
                    className="st-input"
                  >
                    <option value="">بدون دسته</option>
                    {agg.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold">پرداخت‌کننده</label>
                  <select
                    value={fPayerId}
                    onChange={(e) => setFPayerId(e.target.value)}
                    className="st-input"
                  >
                    <option value="shared">صندوق مشترک کارگاه</option>
                    {masters.map((m) => (
                      <option key={m.id} value={m.id}>
                        شخصی: {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {mode === "receipts" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <JalaliDateInput
                label="از تاریخ"
                required
                value={fDate}
                onChange={setFDate}
              />
              <JalaliDateInput
                label="تا تاریخ"
                required
                value={fDateTo}
                onChange={setFDateTo}
              />
              <MoneyInput
                label="مبلغ واریزی کارفرما"
                required
                value={fAmount}
                onChange={setFAmount}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">شرح واریزی</label>
                <input
                  type="text"
                  maxLength={200}
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  placeholder="مثلاً قسط اول کارفرما"
                  className="st-input"
                />
              </div>
              {receiptPreviewShare !== null && (
                <div className="md:col-span-2 st-card-sub p-3 text-xs font-semibold flex items-center justify-between">
                  <span>سهم این واریزی در بازه گزارش فعلی پروژه:</span>
                  <MoneyText amount={receiptPreviewShare} className="font-bold text-sm" />
                </div>
              )}
            </div>
          )}

          {mode === "payouts" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <JalaliDateInput
                label="تاریخ پرداخت"
                required
                value={fDate}
                onChange={setFDate}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">
                  دریافت‌کننده (شاگرد / پرسنل سایر){" "}
                  <span style={{ color: "var(--st-danger)" }}>*</span>
                </label>
                <select
                  value={fUserId || nonMasters[0]?.id || ""}
                  onChange={(e) => setFUserId(e.target.value)}
                  className="st-input"
                >
                  {nonMasters.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.role || "شاگرد"})
                    </option>
                  ))}
                </select>
              </div>
              <MoneyInput
                label="مبلغ پرداختی"
                required
                value={fAmount}
                onChange={setFAmount}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">شرح</label>
                <input
                  type="text"
                  maxLength={200}
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  placeholder="مثلاً تسویه هفتگی"
                  className="st-input"
                />
              </div>
            </div>
          )}

          {mode === "transfers" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <JalaliDateInput
                label="تاریخ انتقال"
                required
                value={fDate}
                onChange={setFDate}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">نوع انتقال</label>
                <select
                  value={fTrfKind}
                  onChange={(e) =>
                    setFTrfKind(e.target.value as "peer" | "advance")
                  }
                  className="st-input"
                >
                  <option value="peer">انتقال بین دو اوستا</option>
                  <option value="advance">پیش‌برداشت از کار (صندوق)</option>
                </select>
              </div>
              {fTrfKind === "peer" && (
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold">
                    پرداخت‌کننده (اوستا) *
                  </label>
                  <select
                    value={fFromId}
                    onChange={(e) => setFFromId(e.target.value)}
                    className="st-input"
                  >
                    <option value="">انتخاب کنید...</option>
                    {masters.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">
                  دریافت‌کننده (اوستا) *
                </label>
                <select
                  value={fToId}
                  onChange={(e) => setFToId(e.target.value)}
                  className="st-input"
                >
                  <option value="">انتخاب کنید...</option>
                  {masters.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <MoneyInput
                label="مبلغ انتقال"
                required
                value={fAmount}
                onChange={setFAmount}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">شرح</label>
                <input
                  type="text"
                  maxLength={200}
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  placeholder="توضیحات انتقال"
                  className="st-input"
                />
              </div>
            </div>
          )}

          {mode === "adjustments" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <JalaliDateInput
                label="تاریخ ثبت"
                required
                value={fDate}
                onChange={setFDate}
              />
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">نوع تعدیل *</label>
                <select
                  value={fAdjKind}
                  onChange={(e) =>
                    setFAdjKind(
                      e.target.value as
                        | "bonus"
                        | "penalty"
                        | "assistance"
                        | "settle"
                    )
                  }
                  className="st-input"
                >
                  <option value="bonus">پاداش</option>
                  <option value="penalty">جریمه</option>
                  <option value="assistance">مساعده (نقد فوری)</option>
                  <option value="settle">تسویه نقدی (فقط اوستا)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">شخص *</label>
                <select
                  value={fUserId || nonDeletedUsers[0]?.id || ""}
                  onChange={(e) => setFUserId(e.target.value)}
                  className="st-input"
                >
                  {(fAdjKind === "settle" ? masters : nonDeletedUsers).map(
                    (u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.type === "master" ? "اوستا" : "شاگرد/سایر"})
                      </option>
                    )
                  )}
                </select>
              </div>
              <MoneyInput
                label="مبلغ"
                required
                value={fAmount}
                onChange={setFAmount}
              />
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-sm font-semibold">شرح</label>
                <input
                  type="text"
                  maxLength={200}
                  value={fDesc}
                  onChange={(e) => setFDesc(e.target.value)}
                  placeholder="علت پاداش، جریمه یا تسویه"
                  className="st-input"
                />
              </div>
            </div>
          )}

          {mode === "wages" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">
                  شاگرد / پرسنل *
                </label>
                <select
                  value={fUserId || nonMasters[0]?.id || ""}
                  onChange={(e) => setFUserId(e.target.value)}
                  className="st-input"
                >
                  {nonMasters.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <MoneyInput
                label="نرخ دستمزد روزانه"
                required
                value={fAmount}
                onChange={setFAmount}
              />
              <JalaliDateInput
                label="تاریخ اعمال"
                required
                value={fDate}
                onChange={setFDate}
              />
            </div>
          )}

          {mode === "users" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">
                  نام و نام خانوادگی *
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="مثلاً علی رضایی"
                  className="st-input"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">نوع همکاری</label>
                <select
                  value={fUserType}
                  onChange={(e) =>
                    setFUserType(
                      e.target.value as "master" | "apprentice" | "custom"
                    )
                  }
                  className="st-input"
                >
                  <option value="master">اوستا (شریک در سود)</option>
                  <option value="apprentice">شاگرد</option>
                  <option value="custom">پرسنل سایر</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-sm font-semibold">نقش / مهارت</label>
                <input
                  type="text"
                  maxLength={40}
                  value={fRole}
                  onChange={(e) => setFRole(e.target.value)}
                  placeholder="مثلاً کارگر ساده"
                  className="st-input"
                />
              </div>
              {fUserType === "master" && (
                <div className="space-y-1.5">
                  <label className="block text-sm font-semibold">
                    ضریب کارکرد در سود (۰ تا ۱۰۰)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={fWorkFactor}
                    onChange={(e) => setFWorkFactor(e.target.value)}
                    placeholder="1"
                    className="st-input num text-left"
                  />
                </div>
              )}
            </div>
          )}

          {/* Active Toggle + Optional Receipt Photo Attachment */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {mode !== "wages" ? (
              <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={fActive}
                  onChange={(e) => setFActive(e.target.checked)}
                  className="w-4 h-4 accent-[var(--st-accent)]"
                />
                <span>
                  {mode === "users"
                    ? "کاربر فعال (نمایش در ثبت حضور روزانه)"
                    : "فعال در محاسبات"}
                </span>
              </label>
            ) : (
              <div />
            )}

            {agg.project.enableAttachments &&
              (mode === "expenses" ||
                mode === "receipts" ||
                mode === "payouts") && (
                <label className="st-btn-secondary !min-h-[40px] text-xs cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>
                    {pendingFile
                      ? `ضمیمه: ${pendingFile.name.slice(0, 18)}`
                      : "افزودن عکس رسید"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      setPendingFile(e.target.files?.[0] ?? null)
                    }
                  />
                </label>
              )}
          </div>

          {formErr && (
            <p className="text-sm font-bold" style={{ color: "var(--st-danger)" }}>
              {formErr}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button type="submit" className="st-btn-primary text-sm">
              <Check className="w-4 h-4" />
              {editId ? "ذخیره تغییرات" : "ثبت در دفتر کارگاه"}
            </button>
          </div>
        </form>
      )}

      {/* Audit History Drawer ("تاریخچه تغییرات" including Voided rows) */}
      {showHistory && (
        <div className="st-card p-4 space-y-3">
          <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--st-border)" }}>
            <h4 className="font-bold text-sm">
              تاریخچه تغییرات و رکوردهای باطل‌شده (Append-Only Audit Log)
            </h4>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs font-bold"
            >
              بستن
            </button>
          </div>
          {entityAuditRows.length === 0 ? (
            <p className="text-xs py-3" style={{ color: "var(--st-text-dim)" }}>
              هنوز تغییری در تاریخچه این بخش ثبت نشده است.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {entityAuditRows.map((al) => (
                <div
                  key={al.id}
                  className="st-card-sub p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold">
                      {al.action === "CREATE"
                        ? "ایجاد"
                        : al.action === "UPDATE"
                        ? "ویرایش"
                        : al.action === "VOID"
                        ? "حذف نرم (ابطال)"
                        : "بازیابی"}
                    </span>{" "}
                    <span className="num opacity-75">({al.entityId})</span>
                  </div>
                  {al.action === "VOID" && (
                    <button
                      type="button"
                      onClick={() =>
                        onMutate(
                          { action: "undo_audit", auditId: al.id },
                          "رکورد باطل‌شده بازیابی شد"
                        )
                      }
                      className="st-btn-secondary !min-h-[32px] !px-2.5 text-xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      بازیابی
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Search + Sum Header + List */}
      <div className="st-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در فهرست..."
              className="st-input !min-h-[42px] pr-9 text-sm"
            />
            <Search className="w-4 h-4 absolute right-3 top-3 opacity-60" />
          </div>

          {mode === "expenses" && (
            <div className="text-sm font-bold">
              مجموع هزینه‌های فعال:{" "}
              <MoneyText amount={R.totalExpensesAll} className="text-base" />
            </div>
          )}
          {mode === "receipts" && (
            <div className="text-sm font-bold">
              مجموع واریزی در بازه:{" "}
              <MoneyText amount={R.totalReceipts} className="text-base" />
            </div>
          )}
          {mode === "payouts" && (
            <div className="text-sm font-bold">
              مجموع پرداختی نقدی:{" "}
              <MoneyText amount={R.totalCashPayouts} className="text-base" />
            </div>
          )}
        </div>

        {/* Entity List Rendering */}
        <div className="space-y-2.5">
          {mode === "expenses" &&
            agg.expenses
              .filter(
                (e) =>
                  e.voidedAt == null &&
                  (!q || e.description.toLowerCase().includes(q))
              )
              .map((e) => {
                const catName = e.categoryId
                  ? catMap.get(e.categoryId) ?? "بدون دسته"
                  : "بدون دسته";
                const payerLabel =
                  e.payerId === "shared"
                    ? "صندوق مشترک کارگاه"
                    : `شخصی: ${userMap.get(e.payerId)?.name ?? e.payerId}`;
                const att = agg.attachments.find(
                  (a) => a.ownerType === "expense" && a.ownerId === e.id
                );
                return (
                  <div
                    key={e.id}
                    className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold">{e.description}</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-md st-card font-semibold">
                          {catName}
                        </span>
                        {!e.active && (
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-md font-bold"
                            style={{
                              backgroundColor: "var(--st-warn)",
                              color: "#ffffff",
                            }}
                          >
                            غیرفعال
                          </span>
                        )}
                        {att && (
                          <a
                            href={`/api/attachments?id=${att.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] underline font-semibold"
                            style={{ color: "var(--st-info)" }}
                          >
                            مشاهده عکس رسید
                          </a>
                        )}
                      </div>
                      <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                        <span className="num">{formatJalaliDisplay(e.date)}</span> •{" "}
                        {payerLabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 mr-auto">
                      <MoneyText amount={e.amount} className="font-extrabold text-base" />
                      <button
                        type="button"
                        onClick={() => {
                          setEditId(e.id);
                          setFDate(e.date);
                          setFAmount(e.amount);
                          setFDesc(e.description);
                          setFCatId(e.categoryId ?? "");
                          setFPayerId(e.payerId);
                          setFActive(e.active);
                        }}
                        className="p-2 rounded-lg st-card hover:opacity-80 cursor-pointer"
                        title="ویرایش"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onMutate(
                            {
                              action: "void_entity",
                              entity: "expense",
                              entityId: e.id,
                            },
                            "هزینه حذف شد (قابل واگرد)",
                            true
                          )
                        }
                        className="p-2 rounded-lg st-card hover:opacity-80 cursor-pointer"
                        style={{ color: "var(--st-danger)" }}
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}

          {mode === "receipts" &&
            agg.receipts
              .filter(
                (r) =>
                  r.voidedAt == null &&
                  (!q || r.description.toLowerCase().includes(q))
              )
              .map((r) => (
                <div
                  key={r.id}
                  className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">
                        {r.description || "واریزی کارفرما"}
                      </span>
                      {!r.active && (
                        <span
                          className="text-[11px] px-2 py-0.5 rounded-md font-bold"
                          style={{
                            backgroundColor: "var(--st-warn)",
                            color: "#ffffff",
                          }}
                        >
                          غیرفعال
                        </span>
                      )}
                    </div>
                    <div className="text-xs num" style={{ color: "var(--st-text-dim)" }}>
                      بازه: {formatJalaliDisplay(r.dateFrom)} تا{" "}
                      {formatJalaliDisplay(r.dateTo)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mr-auto">
                    <MoneyText
                      amount={r.amount}
                      colored
                      className="font-extrabold text-base"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(r.id);
                        setFDate(r.dateFrom);
                        setFDateTo(r.dateTo);
                        setFAmount(r.amount);
                        setFDesc(r.description);
                        setFActive(r.active);
                      }}
                      className="p-2 rounded-lg st-card cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMutate(
                          {
                            action: "void_entity",
                            entity: "receipt",
                            entityId: r.id,
                          },
                          "واریزی حذف شد (قابل واگرد)",
                          true
                        )
                      }
                      className="p-2 rounded-lg st-card cursor-pointer"
                      style={{ color: "var(--st-danger)" }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

          {mode === "payouts" &&
            agg.payouts
              .filter(
                (p) =>
                  p.voidedAt == null &&
                  (!q ||
                    p.description.toLowerCase().includes(q) ||
                    (userMap.get(p.userId)?.name ?? "").toLowerCase().includes(q))
              )
              .map((p) => (
                <div
                  key={p.id}
                  className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span>{userMap.get(p.userId)?.name ?? p.userId}</span>
                      {!p.active && (
                        <span
                          className="text-[11px] px-2 py-0.5 rounded-md font-bold"
                          style={{ backgroundColor: "var(--st-warn)", color: "#fff" }}
                        >
                          غیرفعال
                        </span>
                      )}
                    </div>
                    <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                      <span className="num">{formatJalaliDisplay(p.date)}</span>
                      {p.description ? ` • ${p.description}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mr-auto">
                    <MoneyText amount={p.amount} className="font-extrabold text-base" />
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(p.id);
                        setFDate(p.date);
                        setFUserId(p.userId);
                        setFAmount(p.amount);
                        setFDesc(p.description);
                        setFActive(p.active);
                      }}
                      className="p-2 rounded-lg st-card cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMutate(
                          {
                            action: "void_entity",
                            entity: "payout",
                            entityId: p.id,
                          },
                          "پرداختی حذف شد (قابل واگرد)",
                          true
                        )
                      }
                      className="p-2 rounded-lg st-card cursor-pointer"
                      style={{ color: "var(--st-danger)" }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

          {mode === "transfers" &&
            agg.transfers
              .filter(
                (t) =>
                  t.voidedAt == null &&
                  (!q || t.description.toLowerCase().includes(q))
              )
              .map((t) => (
                <div
                  key={t.id}
                  className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2">
                      <span>
                        {t.kind === "advance"
                          ? `پیش‌برداشت از صندوق ← ${
                              userMap.get(t.toId ?? "")?.name ?? ""
                            }`
                          : `${userMap.get(t.fromId ?? "")?.name ?? ""} ← ${
                              userMap.get(t.toId ?? "")?.name ?? ""
                            }`}
                      </span>
                      {!t.active && (
                        <span
                          className="text-[11px] px-2 py-0.5 rounded-md font-bold"
                          style={{ backgroundColor: "var(--st-warn)", color: "#fff" }}
                        >
                          غیرفعال
                        </span>
                      )}
                    </div>
                    <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                      <span className="num">{formatJalaliDisplay(t.date)}</span>
                      {t.description ? ` • ${t.description}` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mr-auto">
                    <MoneyText amount={t.amount} className="font-extrabold text-base" />
                    <button
                      type="button"
                      onClick={() =>
                        onMutate(
                          {
                            action: "void_entity",
                            entity: "transfer",
                            entityId: t.id,
                          },
                          "انتقال حذف شد (قابل واگرد)",
                          true
                        )
                      }
                      className="p-2 rounded-lg st-card cursor-pointer"
                      style={{ color: "var(--st-danger)" }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

          {mode === "adjustments" &&
            agg.adjustments
              .filter(
                (adj) =>
                  adj.voidedAt == null &&
                  (!q || adj.description.toLowerCase().includes(q))
              )
              .map((adj) => {
                const kName =
                  adj.kind === "bonus"
                    ? "پاداش"
                    : adj.kind === "penalty"
                    ? "جریمه"
                    : adj.kind === "assistance"
                    ? "مساعده (نقد فوری)"
                    : "تسویه نقدی";
                return (
                  <div
                    key={adj.id}
                    className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold flex items-center gap-2">
                        <span>
                          {kName} — {userMap.get(adj.userId)?.name ?? adj.userId}
                        </span>
                        {!adj.active && (
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-md font-bold"
                            style={{ backgroundColor: "var(--st-warn)", color: "#fff" }}
                          >
                            غیرفعال
                          </span>
                        )}
                      </div>
                      <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                        <span className="num">{formatJalaliDisplay(adj.date)}</span>
                        {adj.description ? ` • ${adj.description}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 mr-auto">
                      <MoneyText
                        amount={adj.amount}
                        className="font-extrabold text-base"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onMutate(
                            {
                              action: "void_entity",
                              entity: "adjustment",
                              entityId: adj.id,
                            },
                            "تعدیل حذف شد (قابل واگرد)",
                            true
                          )
                        }
                        className="p-2 rounded-lg st-card cursor-pointer"
                        style={{ color: "var(--st-danger)" }}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}

          {mode === "wages" &&
            [...agg.wages]
              .sort((a, b) => {
                const na = userMap.get(a.userId)?.name ?? "";
                const nb = userMap.get(b.userId)?.name ?? "";
                const cmp = na.localeCompare(nb, "fa");
                if (cmp !== 0) return cmp;
                return b.effectiveDate.localeCompare(a.effectiveDate);
              })
              .filter(
                (w) =>
                  !q ||
                  (userMap.get(w.userId)?.name ?? "").toLowerCase().includes(q)
              )
              .map((w) => (
                <div
                  key={w.id}
                  className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold">
                      {userMap.get(w.userId)?.name ?? w.userId}
                    </div>
                    <div className="text-xs num" style={{ color: "var(--st-text-dim)" }}>
                      تاریخ اعمال: {formatJalaliDisplay(w.effectiveDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 mr-auto">
                    <MoneyText amount={w.rate} className="font-extrabold text-base" />
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(w.id);
                        setFUserId(w.userId);
                        setFAmount(w.rate);
                        setFDate(w.effectiveDate);
                      }}
                      className="p-2 rounded-lg st-card cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMutate(
                          {
                            action: "void_entity",
                            entity: "wage",
                            entityId: w.id,
                          },
                          "نرخ دستمزد حذف شد (قابل واگرد)",
                          true
                        )
                      }
                      className="p-2 rounded-lg st-card cursor-pointer"
                      style={{ color: "var(--st-danger)" }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}

          {mode === "users" &&
            nonDeletedUsers
              .filter((u) => !q || u.name.toLowerCase().includes(q))
              .map((u) => (
                <div
                  key={u.id}
                  className="st-card-sub p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-bold flex items-center gap-2 flex-wrap">
                      <span>{u.name}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-md st-card font-semibold">
                        {u.type === "master"
                          ? `اوستا (ضریب ${toFaDigits(u.workFactor)})`
                          : u.type === "apprentice"
                          ? "شاگرد"
                          : "پرسنل سایر"}
                      </span>
                      {u.main && (
                        <span
                          className="text-[11px] px-2 py-0.5 rounded-md font-bold"
                          style={{
                            backgroundColor: "var(--st-accent)",
                            color: "var(--st-on-accent)",
                          }}
                        >
                          اوستای اصلی
                        </span>
                      )}
                      {!u.active && (
                        <span
                          className="text-[11px] px-2 py-0.5 rounded-md font-bold"
                          style={{ backgroundColor: "var(--st-warn)", color: "#fff" }}
                        >
                          غیرفعال
                        </span>
                      )}
                    </div>
                    {u.role && (
                      <div className="text-xs mt-0.5" style={{ color: "var(--st-text-dim)" }}>
                        {u.role}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mr-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setEditId(u.id);
                        setFName(u.name);
                        setFUserType(u.type);
                        setFRole(u.role);
                        setFWorkFactor(u.workFactor);
                        setFActive(u.active);
                      }}
                      className="p-2 rounded-lg st-card cursor-pointer"
                      title="ویرایش کاربر"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {!u.main && (
                      <button
                        type="button"
                        onClick={() =>
                          setCascadeDeleteUser({ id: u.id, name: u.name })
                        }
                        className="p-2 rounded-lg st-card cursor-pointer"
                        style={{ color: "var(--st-danger)" }}
                        title="حذف کاربر"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
        </div>
      </div>

      {/* Category Manager Modal (openCategoryManager) */}
      {showCatModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={() => setShowCatModal(false)}
        >
          <div
            className="st-card w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--st-border)" }}>
              <h4 className="font-bold">مدیریت دسته‌بندی هزینه‌ها</h4>
              <button type="button" onClick={() => setShowCatModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="نام دسته جدید..."
                className="st-input !min-h-[42px]"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!newCatName.trim()) return;
                  await onMutate(
                    {
                      action: "upsert_entity",
                      entity: "category",
                      payload: { name: newCatName.trim() },
                    },
                    "دسته‌بندی جدید اضافه شد"
                  );
                  setNewCatName("");
                }}
                className="st-btn-primary !min-h-[42px] text-xs shrink-0"
              >
                افزودن
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {agg.categories.map((c) => (
                <div
                  key={c.id}
                  className="st-card-sub p-2.5 flex items-center justify-between text-sm"
                >
                  <span className="font-semibold">{c.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      onMutate(
                        {
                          action: "void_entity",
                          entity: "category",
                          entityId: c.id,
                        },
                        `دسته «${c.name}» حذف شد`
                      )
                    }
                    className="p-1.5 rounded-lg hover:opacity-80 cursor-pointer"
                    style={{ color: "var(--st-danger)" }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* User Delete Flow Modal (Soft Delete vs Hard Cascade Delete) */}
      {cascadeDeleteUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.55)" }}
          onClick={() => setCascadeDeleteUser(null)}
        >
          <div
            className="st-card w-full max-w-md p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 className="font-bold text-base">
              حذف کاربر «{cascadeDeleteUser.name}»
            </h4>
            <p className="text-sm leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
              روش حذف را انتخاب کنید: «حذف نرم» کاربر را از فهرست پنهان می‌کند و قابل بازیابی است؛ اما «حذف کامل آبشاری» تمام سوابق حضور، دستمزد و پرداختی‌های او را برای همیشه پاک می‌کند.
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={async () => {
                  const u = cascadeDeleteUser;
                  setCascadeDeleteUser(null);
                  await onMutate(
                    {
                      action: "void_entity",
                      entity: "user",
                      entityId: u.id,
                    },
                    `«${u.name}» به صورت نرم حذف شد`,
                    true
                  );
                }}
                className="st-btn-secondary w-full text-sm"
              >
                حذف نرم (قابل واگرد)
              </button>
              <button
                type="button"
                onClick={async () => {
                  const u = cascadeDeleteUser;
                  setCascadeDeleteUser(null);
                  await onMutate(
                    { action: "delete_user_cascade", userId: u.id },
                    `تمام سوابق «${u.name}» به طور کامل حذف شد`
                  );
                }}
                className="st-btn-primary w-full text-sm"
                style={{ backgroundColor: "var(--st-danger)", color: "#fff" }}
              >
                حذف کامل تمام سوابق (غیرقابل بازگشت)
              </button>
              <button
                type="button"
                onClick={() => setCascadeDeleteUser(null)}
                className="text-xs font-semibold py-2 cursor-pointer"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmText,
  danger = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmText: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(0,0,0,0.58)" }}
      onClick={onCancel}
    >
      <div
        className="st-card w-full max-w-md p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h4 className="font-extrabold text-base">{title}</h4>
        <p className="text-sm leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
          {message}
        </p>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="st-btn-secondary text-sm"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="st-btn-primary text-sm"
            style={
              danger
                ? { backgroundColor: "var(--st-danger)", color: "#ffffff" }
                : undefined
            }
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
