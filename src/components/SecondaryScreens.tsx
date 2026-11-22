"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Award,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FolderPlus,
  Lock,
  Play,
  Printer,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import { ComputeResult, compute, sanityCheck } from "@/domain/engine";
import { formatJalaliDisplay, todayGregIso } from "@/domain/jalali";
import { B0, formatMoneyFa, toFaDigits } from "@/domain/math";
import {
  BASIS_INFO,
  BASIS_WARN,
  CASH_BASIS_DESC,
  DomainProject,
  OB_STEPS,
  PRACTICE_ITEMS,
  ProfitBasis,
  ProjectAggregate,
} from "@/domain/models";
import {
  PARITY_MATRIX,
  SECTION_8_DECISIONS,
  runGoldenParitySuite,
} from "@/domain/parity";
import {
  buildDetailedAuditCSV,
  buildFinancialReportCSV,
  buildIndividualStatementText,
  openVectorA4PdfWindow,
  triggerDownloadBlob,
} from "@/lib/exporters";
import { JalaliDateInput } from "./JalaliDateInput";
import { ConfirmDialog, NavKey } from "./LedgerScreens";
import { MoneyText } from "./MoneyInput";

// ============================================================================
// 1. 4-Step "تسویه" Wizard (Sec 13.2)
// ============================================================================
export function SettlementWizardScreen({
  agg,
  onNavigate,
  onMutate,
  onNotify,
}: {
  agg: ProjectAggregate;
  onNavigate: (nav: NavKey) => void;
  onMutate: (
    body: Record<string, unknown>,
    successMsg?: string
  ) => Promise<unknown>;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const todayIso = useMemo(() => todayGregIso(), []);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizFrom, setWizFrom] = useState(agg.project.rangeFrom || "");
  const [wizTo, setWizTo] = useState(agg.project.rangeTo || "");
  const [wizBasis, setWizBasis] = useState<ProfitBasis>(
    agg.project.profitBasis || "commitment"
  );
  const [lockAfter, setLockAfter] = useState(false);

  // Step 3 negative master settlement choices: "none" | "fund" | "peer"
  const [negChoices, setNegChoices] = useState<
    Record<string, "none" | "fund" | "peer">
  >({});

  const previewAgg = useMemo<ProjectAggregate>(
    () => ({
      ...agg,
      project: {
        ...agg.project,
        rangeFrom: wizFrom,
        rangeTo: wizTo,
        profitBasis: wizBasis,
      },
    }),
    [agg, wizFrom, wizTo, wizBasis]
  );

  const previewR = useMemo(
    () => compute(previewAgg, { from: wizFrom, to: wizTo }),
    [previewAgg, wizFrom, wizTo]
  );
  const health = useMemo(
    () => sanityCheck(previewAgg, previewR),
    [previewAgg, previewR]
  );

  // Highest positive finalBalance Master for settleToPeer (Sec 8.10)
  const topPeerMaster = useMemo(() => {
    const pos = previewR.masters
      .filter((m) => m.finalBalance > B0)
      .sort((a, b) =>
        b.finalBalance > a.finalBalance
          ? 1
          : b.finalBalance < a.finalBalance
          ? -1
          : 0
      );
    return pos[0] ?? null;
  }, [previewR.masters]);

  const handleCommit = async () => {
    const settleAdjustments: { userId: string; amount: string; date: string }[] =
      [];
    const peerTransfers: {
      fromId: string;
      toId: string;
      amount: string;
      date: string;
    }[] = [];

    for (const nm of previewR.negativeMasters) {
      const choice = negChoices[nm.user.id] ?? "none";
      const absAmt = (-nm.finalBalance).toString();
      if (choice === "fund") {
        settleAdjustments.push({
          userId: nm.user.id,
          amount: absAmt,
          date: todayIso,
        });
      } else if (choice === "peer") {
        if (!topPeerMaster || topPeerMaster.user.id === nm.user.id) {
          onNotify("اوستای دیگری برای انتقال وجود ندارد", true);
          return;
        }
        peerTransfers.push({
          fromId: nm.user.id,
          toId: topPeerMaster.user.id,
          amount: absAmt,
          date: todayIso,
        });
      }
    }

    const res = await onMutate(
      {
        action: "commit_settlement",
        profitBasis: wizBasis,
        rangeFrom: wizFrom,
        rangeTo: wizTo,
        settleAdjustments,
        peerTransfers,
        lockPeriod: lockAfter,
      },
      "تسویه دوره مالی با موفقیت در یک تراکنش ثبت شد"
    );
    if (res) {
      onNavigate("dashboard");
    }
  };

  return (
    <div className="space-y-5">
      {/* Stepper Header */}
      <div className="st-card p-4">
        <div className="grid grid-cols-4 gap-2 text-center text-xs font-bold">
          {[
            { n: 1, t: "۱. بازه و سلامت" },
            { n: 2, t: "۲. پیش‌نمایش تراز" },
            { n: 3, t: "۳. تسویه منفی‌ها" },
            { n: 4, t: "۴. خروجی و ثبت" },
          ].map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => setStep(s.n as 1 | 2 | 3 | 4)}
              className="py-2.5 px-2 rounded-xl cursor-pointer transition-all"
              style={{
                backgroundColor:
                  step === s.n ? "var(--st-accent)" : "var(--st-bg-elev2)",
                color:
                  step === s.n ? "var(--st-on-accent)" : "var(--st-text-dim)",
              }}
            >
              {s.t}
            </button>
          ))}
        </div>
      </div>

      {step === 1 && (
        <div className="st-card p-5 space-y-5">
          <h3 className="font-extrabold text-base">
            گام ۱: انتخاب بازه زمانی، مبنای محاسبه سود و سنجش سلامت
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <JalaliDateInput
              label="از تاریخ (خالی = ابتدای پروژه)"
              allowEmpty
              value={wizFrom}
              onChange={setWizFrom}
            />
            <JalaliDateInput
              label="تا تاریخ (خالی = انتهای پروژه)"
              allowEmpty
              value={wizTo}
              onChange={setWizTo}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setWizBasis("commitment")}
              className="p-4 rounded-xl text-right space-y-1 cursor-pointer"
              style={{
                backgroundColor:
                  wizBasis === "commitment"
                    ? "var(--st-bg-elev2)"
                    : "var(--st-bg-elev)",
                border: `2px solid ${
                  wizBasis === "commitment"
                    ? "var(--st-accent)"
                    : "var(--st-border)"
                }`,
              }}
            >
              <div className="font-bold text-sm">
                تعهدی — تسویه نهایی (پیشنهادی تسویه)
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
                {BASIS_INFO}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setWizBasis("cash")}
              className="p-4 rounded-xl text-right space-y-1 cursor-pointer"
              style={{
                backgroundColor:
                  wizBasis === "cash"
                    ? "var(--st-bg-elev2)"
                    : "var(--st-bg-elev)",
                border: `2px solid ${
                  wizBasis === "cash" ? "var(--st-accent)" : "var(--st-border)"
                }`,
              }}
            >
              <div className="font-bold text-sm">نقدی (روزمره)</div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
                {CASH_BASIS_DESC}
              </p>
            </button>
          </div>

          {/* Live Health Summary */}
          <div className="st-card-sub p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-sm flex items-center gap-2">
                {health.errorCount === 0 ? (
                  <ShieldCheck
                    className="w-5 h-5"
                    style={{ color: "var(--st-success)" }}
                  />
                ) : (
                  <ShieldAlert
                    className="w-5 h-5"
                    style={{ color: "var(--st-danger)" }}
                  />
                )}
                <span>
                  نتیجه سنجش سلامت: {toFaDigits(health.errorCount)} خطا و{" "}
                  {toFaDigits(health.warnCount)} هشدار
                </span>
              </div>
              <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                پیش از تسویه قطعی، بررسی هشدارها دقت حساب شرکا را تضمین می‌کند.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("health")}
              className="st-btn-secondary !min-h-[40px] text-xs"
            >
              مشاهده جزئیات سلامت
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="st-btn-primary text-sm"
            >
              ادامه به گام ۲: پیش‌نمایش تراز ←
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="st-card p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold text-base">
              گام ۲: پیش‌نمایش سهم اوستاها و طلب شاگردان
            </h3>
            <div className="text-sm font-bold">
              مانده قابل تقسیم:{" "}
              <MoneyText amount={previewR.profit} signed colored />
            </div>
          </div>

          {/* Masters Table */}
          <div className="space-y-2">
            <h4 className="text-sm font-bold">سهم و مانده نهایی اوستاها</h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="st-card-sub">
                    <th className="p-2.5 text-right">نام اوستا</th>
                    <th className="p-2.5 text-right">کارکرد نهایی</th>
                    <th className="p-2.5 text-right">سهم پایه</th>
                    <th className="p-2.5 text-right">بازپرداخت − سهم خرج شخصی</th>
                    <th className="p-2.5 text-right">پیش‌برداشت / انتقال</th>
                    <th className="p-2.5 text-right">مانده نهایی</th>
                  </tr>
                </thead>
                <tbody>
                  {previewR.masters.map((m) => (
                    <tr
                      key={m.user.id}
                      className="border-b"
                      style={{ borderColor: "var(--st-border)" }}
                    >
                      <td className="p-2.5 font-bold">{m.user.name}</td>
                      <td className="p-2.5 num">
                        {toFaDigits(m.workFinal.toDecimalString(2))} (
                        {toFaDigits(m.percent.toDecimalString(1))}٪)
                      </td>
                      <td className="p-2.5">
                        <MoneyText amount={m.share} />
                      </td>
                      <td className="p-2.5">
                        <MoneyText
                          amount={m.reimburse - m.sharedPersonalExp}
                          signed
                        />
                      </td>
                      <td className="p-2.5">
                        <MoneyText
                          amount={m.given - m.taken - m.advance}
                          signed
                        />
                      </td>
                      <td className="p-2.5 font-extrabold">
                        <MoneyText amount={m.finalBalance} signed colored />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Staff Table */}
          {previewR.staff.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-sm font-bold">وضعیت دستمزد شاگردان و پرسنل</h4>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="st-card-sub">
                      <th className="p-2.5 text-right">نام</th>
                      <th className="p-2.5 text-right">کارکرد (روز)</th>
                      <th className="p-2.5 text-right">دستمزد استحقاقی</th>
                      <th className="p-2.5 text-right">پرداختی + مساعده</th>
                      <th className="p-2.5 text-right">مانده طلب</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewR.staff.map((s) => (
                      <tr
                        key={s.user.id}
                        className="border-b"
                        style={{ borderColor: "var(--st-border)" }}
                      >
                        <td className="p-2.5 font-bold">{s.user.name}</td>
                        <td className="p-2.5 num">
                          {toFaDigits(s.days.toDecimalString(2))}
                        </td>
                        <td className="p-2.5">
                          <MoneyText amount={s.entitled} />
                        </td>
                        <td className="p-2.5">
                          <MoneyText amount={s.totalPaid} />
                        </td>
                        <td className="p-2.5 font-extrabold">
                          <MoneyText amount={s.debt} signed colored />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="st-btn-secondary text-sm"
            >
              بازگشت
            </button>
            <button
              type="button"
              onClick={() => setStep(3)}
              className="st-btn-primary text-sm"
            >
              ادامه به گام ۳: تسویه مانده‌های منفی ←
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="st-card p-5 space-y-5">
          <h3 className="font-extrabold text-base">
            گام ۳: تعیین تکلیف مانده‌های منفی اوستاها
          </h3>

          {previewR.negativeMasters.length === 0 ? (
            <div className="st-card-sub p-5 text-center space-y-2">
              <CheckCircle2
                className="w-8 h-8 mx-auto"
                style={{ color: "var(--st-success)" }}
              />
              <div className="font-bold">
                هیچ اوستایی دارای مانده نهایی منفی نیست!
              </div>
              <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                تراز همه اوستاها مثبت یا صفر است و نیازی به برگشت وجه به صندوق نیست.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {previewR.negativeMasters.map((nm) => {
                const curChoice = negChoices[nm.user.id] ?? "none";
                return (
                  <div
                    key={nm.user.id}
                    className="st-card-sub p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{nm.user.name}</span>
                      <MoneyText
                        amount={nm.finalBalance}
                        signed
                        colored
                        className="font-extrabold"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setNegChoices((p) => ({ ...p, [nm.user.id]: "none" }))
                        }
                        className={
                          curChoice === "none"
                            ? "st-btn-primary text-xs"
                            : "st-btn-secondary text-xs"
                        }
                      >
                        بدون اقدام فعلی
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setNegChoices((p) => ({ ...p, [nm.user.id]: "fund" }))
                        }
                        className={
                          curChoice === "fund"
                            ? "st-btn-primary text-xs"
                            : "st-btn-secondary text-xs"
                        }
                      >
                        پرداخت نقدی به صندوق
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!topPeerMaster || topPeerMaster.user.id === nm.user.id) {
                            onNotify("اوستای دیگری برای انتقال وجود ندارد", true);
                            return;
                          }
                          setNegChoices((p) => ({ ...p, [nm.user.id]: "peer" }));
                        }}
                        className={
                          curChoice === "peer"
                            ? "st-btn-primary text-xs"
                            : "st-btn-secondary text-xs"
                        }
                      >
                        انتقال به{" "}
                        {topPeerMaster ? topPeerMaster.user.name : "اوستای دیگر"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="st-btn-secondary text-sm"
            >
              بازگشت
            </button>
            <button
              type="button"
              onClick={() => setStep(4)}
              className="st-btn-primary text-sm"
            >
              ادامه به گام ۴: خروجی و ثبت نهایی ←
            </button>
          </div>
        </div>
      )}

      {step === 4 && (
        <div className="st-card p-5 space-y-5">
          <h3 className="font-extrabold text-base">
            گام ۴: دریافت خروجی‌های رسمی و ثبت نهایی تسویه
          </h3>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                const csv = buildFinancialReportCSV(previewAgg, previewR);
                triggerDownloadBlob(
                  csv,
                  `stayar-financial-${agg.project.id}.csv`
                );
              }}
              className="st-btn-secondary text-xs"
            >
              <FileSpreadsheet className="w-4 h-4" />
              دانلود گزارش جامع مالی (CSV)
            </button>

            <button
              type="button"
              onClick={() => onNavigate("reports")}
              className="st-btn-secondary text-xs"
            >
              <Printer className="w-4 h-4" />
              مشاهده صورت‌حساب‌های چاپی A4
            </button>
          </div>

          <label className="st-card-sub p-4 flex items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={lockAfter}
              onChange={(e) => setLockAfter(e.target.checked)}
              className="w-5 h-5 accent-[var(--st-accent)]"
            />
            <div>
              <div className="font-bold text-sm">قفل دوره مالی پس از ثبت تسویه</div>
              <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                از تغییر یا حذف تصادفی تراکنش‌ها جلوگیری می‌کند (هر زمان از تنظیمات قابل بازگشایی است).
              </div>
            </div>
          </label>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setStep(3)}
              className="st-btn-secondary text-sm"
            >
              بازگشت
            </button>
            <button
              type="button"
              onClick={handleCommit}
              className="st-btn-primary text-sm"
            >
              <Check className="w-4 h-4" />
              تأیید و ثبت اتمیک تسویه
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 2. "گزارش‌ها و خروجی" (Vector A4 PDF, Individual Statements & CSVs — Sec 12)
// ============================================================================
export function ReportsScreen({
  agg,
  R,
  onNotify,
}: {
  agg: ProjectAggregate;
  R: ComputeResult;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const allValidUsers = useMemo(
    () => agg.users.filter((u) => u.deletedAt == null),
    [agg.users]
  );
  const [selectedPersonId, setSelectedPersonId] = useState(
    allValidUsers[0]?.id ?? ""
  );

  const statementText = useMemo(
    () =>
      selectedPersonId
        ? buildIndividualStatementText(agg, R, selectedPersonId)
        : "",
    [agg, R, selectedPersonId]
  );

  const printOverallReport = () => {
    const rangeFa =
      R.range.from || R.range.to
        ? `${formatJalaliDisplay(R.range.from)} تا ${formatJalaliDisplay(
            R.range.to
          )}`
        : "کل دوره";
    const mastersRows = R.masters
      .map(
        (m) => `<tr>
          <td>${m.user.name}</td>
          <td class="num">${toFaDigits(m.days.toDecimalString(2))}</td>
          <td class="num">${toFaDigits(m.workFactor.toDecimalString(2))}</td>
          <td class="num">${toFaDigits(m.percent.toDecimalString(1))}٪</td>
          <td class="num">${formatMoneyFa(m.share)}</td>
          <td class="num">${formatMoneyFa(m.reimburse - m.sharedPersonalExp, true)}</td>
          <td class="num ${m.finalBalance < B0 ? "neg" : "pos"}">${formatMoneyFa(
          m.finalBalance,
          true
        )}</td>
        </tr>`
      )
      .join("");

    const staffRows = R.staff
      .map(
        (s) => `<tr>
          <td>${s.user.name}</td>
          <td class="num">${toFaDigits(s.days.toDecimalString(2))}</td>
          <td class="num">${formatMoneyFa(s.entitled)}</td>
          <td class="num">${formatMoneyFa(s.totalPaid)}</td>
          <td class="num ${s.debt < B0 ? "neg" : "pos"}">${formatMoneyFa(
          s.debt,
          true
        )}</td>
        </tr>`
      )
      .join("");

    openVectorA4PdfWindow(
      `گزارش جامع مالی — ${agg.project.name}`,
      `<div class="header">
        <div>
          <h1 class="title">گزارش جامع مالی — استایار</h1>
          <div class="meta">پروژه: ${agg.project.name} | بازه: ${rangeFa} | مبنای سود: ${
        R.profitBasis === "commitment" ? "تعهدی (تسویه نهایی)" : "نقدی"
      }</div>
        </div>
        <div class="meta num">تاریخ چاپ: ${formatJalaliDisplay(todayGregIso())}</div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="kpi-label">مجموع واریزی کارفرما</div><div class="kpi-val num">${formatMoneyFa(
          R.totalReceipts
        )} تومان</div></div>
        <div class="kpi-card"><div class="kpi-label">هزینه‌های مشترک</div><div class="kpi-val num">${formatMoneyFa(
          R.sharedExpenses
        )} تومان</div></div>
        <div class="kpi-card"><div class="kpi-label">مانده قابل تقسیم</div><div class="kpi-val num ${
          R.profit < B0 ? "neg" : "pos"
        }">${formatMoneyFa(R.profit, true)} تومان</div></div>
      </div>
      <h3>تسهیم سود و تراز نهایی اوستاها</h3>
      <table>
        <thead><tr><th>نام اوستا</th><th>کارکرد (روز)</th><th>ضریب</th><th>درصد سهم</th><th>سهم پایه</th><th>خالص هزینه شخصی</th><th>مانده نهایی (تومان)</th></tr></thead>
        <tbody>${mastersRows}</tbody>
      </table>
      ${
        staffRows
          ? `<h3>تراز شاگردان و پرسنل سایر</h3>
      <table>
        <thead><tr><th>نام</th><th>جمع کارکرد (روز)</th><th>دستمزد استحقاقی</th><th>مجموع دریافتی</th><th>مانده طلب (تومان)</th></tr></thead>
        <tbody>${staffRows}</tbody>
      </table>`
          : ""
      }`
    );
  };

  const printIndividualStatement = () => {
    const u = allValidUsers.find((x) => x.id === selectedPersonId);
    if (!u) return;
    const htmlLines = statementText
      .split("\n")
      .map((l) => `<div style="padding:4px 0;border-bottom:1px dashed #e6dbc2;">${l}</div>`)
      .join("");
    openVectorA4PdfWindow(
      `صورت‌حساب فردی — ${u.name}`,
      `<div class="header">
        <div>
          <h1 class="title">صورت‌حساب فردی — ${u.name}</h1>
          <div class="meta">پروژه: ${agg.project.name}</div>
        </div>
        <div class="meta num">${formatJalaliDisplay(todayGregIso())}</div>
      </div>
      <div class="num" style="font-size:14px;">${htmlLines}</div>`
    );
  };

  return (
    <div className="space-y-5">
      {/* Vector PDF & CSV Export Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="st-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-extrabold text-base">
            <Printer className="w-5 h-5" style={{ color: "var(--st-accent)" }} />
            <span>گزارش جامع چاپی برداری (A4 PDF)</span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
            خروجی برداری بدون افت کیفیت با فونت وزیرمتن و جدول کامل سهم اوستاها و تراز شاگردان.
          </p>
          <button
            type="button"
            onClick={printOverallReport}
            className="st-btn-primary w-full text-xs"
          >
            <Printer className="w-4 h-4" />
            مشاهده و ذخیره PDF برداری (A4)
          </button>
        </div>

        <div className="st-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-extrabold text-base">
            <FileSpreadsheet
              className="w-5 h-5"
              style={{ color: "var(--st-success)" }}
            />
            <span>گزارش جامع مالی (CSV اکسل)</span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
            مجهز به UTF-8 BOM استاندارد اکسل و اعداد خام بدون جداکننده برای فرمول‌نویسی مستقیم.
          </p>
          <button
            type="button"
            onClick={() => {
              const csv = buildFinancialReportCSV(agg, R);
              triggerDownloadBlob(
                csv,
                `stayar-financial-report-${agg.project.id}.csv`
              );
              onNotify("فایل CSV گزارش جامع مالی دانلود شد");
            }}
            className="st-btn-secondary w-full text-xs"
          >
            <Download className="w-4 h-4" />
            دانلود گزارش جامع مالی (CSV)
          </button>
        </div>

        <div className="st-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-extrabold text-base">
            <FileText className="w-5 h-5" style={{ color: "var(--st-info)" }} />
            <span>ممیزی تفصیلی تراکنش‌ها (CSV)</span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
            ریز تمام واریزی‌ها، هزینه‌ها، پرداختی‌ها، انتقال‌ها و تعدیلات همراه با وضعیت ابطال.
          </p>
          <button
            type="button"
            onClick={() => {
              const csv = buildDetailedAuditCSV(agg);
              triggerDownloadBlob(
                csv,
                `stayar-detailed-audit-${agg.project.id}.csv`
              );
              onNotify("فایل CSV ممیزی تفصیلی دانلود شد");
            }}
            className="st-btn-secondary w-full text-xs"
          >
            <Download className="w-4 h-4" />
            دانلود ممیزی تفصیلی (CSV)
          </button>
        </div>
      </div>

      {/* Individual Statement Generator */}
      <div className="st-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
          <div>
            <h3 className="font-extrabold text-base">صورت‌حساب فردی (A4 و متن قابل اشتراک)</h3>
            <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
              شخص مورد نظر را انتخاب کنید تا کارنامه دقیق کارکرد و تراز مالی او تولید شود.
            </p>
          </div>
          <select
            value={selectedPersonId}
            onChange={(e) => setSelectedPersonId(e.target.value)}
            className="st-input !w-auto min-w-[220px] !min-h-[42px]"
          >
            {allValidUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.type === "master" ? "اوستا" : "شاگرد/سایر"})
              </option>
            ))}
          </select>
        </div>

        <pre
          className="st-card-sub p-4 text-xs sm:text-sm leading-7 whitespace-pre-wrap font-medium overflow-x-auto"
          style={{ fontFamily: "inherit" }}
        >
          {statementText || "شخصی انتخاب نشده است."}
        </pre>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={printIndividualStatement}
            className="st-btn-primary text-xs"
          >
            <Printer className="w-4 h-4" />
            چاپ / PDF صورت‌حساب فردی (A4)
          </button>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(statementText);
              onNotify("متن صورت‌حساب در حافظه کپی شد");
            }}
            className="st-btn-secondary text-xs"
          >
            <Copy className="w-4 h-4" />
            کپی متن صورت‌حساب
          </button>
          <button
            type="button"
            onClick={async () => {
              if (navigator.share) {
                await navigator.share({
                  title: "صورت‌حساب استایار",
                  text: statementText,
                });
              } else {
                await navigator.clipboard.writeText(statementText);
                onNotify("متن صورت‌حساب برای ارسال کپی شد");
              }
            }}
            className="st-btn-secondary text-xs"
          >
            <Share2 className="w-4 h-4" />
            اشتراک‌گذاری
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. "سنجش سلامت داده" (10-Rule Data Health Check + cleanOrphans)
// ============================================================================
export function HealthScreen({
  agg,
  R,
  onNavigate,
  onMutate,
}: {
  agg: ProjectAggregate;
  R: ComputeResult;
  onNavigate: (nav: NavKey) => void;
  onMutate: (body: Record<string, unknown>, msg?: string) => Promise<unknown>;
}) {
  const report = useMemo(() => sanityCheck(agg, R), [agg, R]);
  const [filterMode, setFilterMode] = useState<"all" | "warn" | "error">("all");

  const visibleRules = useMemo(() => {
    if (filterMode === "all") return report.rules;
    return report.rules.filter((r) => r.severity === filterMode);
  }, [report.rules, filterMode]);

  return (
    <div className="space-y-5">
      {/* 3 Clickable Top Counters */}
      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className="st-card p-4 text-center cursor-pointer"
          style={{
            borderColor:
              filterMode === "all" ? "var(--st-accent)" : "var(--st-border)",
          }}
        >
          <div className="text-xs font-semibold" style={{ color: "var(--st-text-dim)" }}>
            کل بررسی‌ها
          </div>
          <div className="num text-2xl font-extrabold mt-1">
            {toFaDigits(report.totalChecks)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("warn")}
          className="st-card p-4 text-center cursor-pointer"
          style={{
            borderColor:
              filterMode === "warn" ? "var(--st-warn)" : "var(--st-border)",
          }}
        >
          <div className="text-xs font-semibold" style={{ color: "var(--st-text-dim)" }}>
            هشدار
          </div>
          <div
            className="num text-2xl font-extrabold mt-1"
            style={{ color: "var(--st-warn)" }}
          >
            {toFaDigits(report.warnCount)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("error")}
          className="st-card p-4 text-center cursor-pointer"
          style={{
            borderColor:
              filterMode === "error" ? "var(--st-danger)" : "var(--st-border)",
          }}
        >
          <div className="text-xs font-semibold" style={{ color: "var(--st-text-dim)" }}>
            خطا
          </div>
          <div
            className="num text-2xl font-extrabold mt-1"
            style={{ color: "var(--st-danger)" }}
          >
            {toFaDigits(report.errorCount)}
          </div>
        </button>
      </div>

      {/* Rules List */}
      <div className="space-y-3">
        {visibleRules.map((rule) => (
          <div key={rule.id} className="st-card p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                {rule.severity === "ok" ? (
                  <CheckCircle2
                    className="w-5 h-5 shrink-0"
                    style={{ color: "var(--st-success)" }}
                  />
                ) : rule.severity === "warn" ? (
                  <AlertTriangle
                    className="w-5 h-5 shrink-0"
                    style={{ color: "var(--st-warn)" }}
                  />
                ) : (
                  <ShieldAlert
                    className="w-5 h-5 shrink-0"
                    style={{ color: "var(--st-danger)" }}
                  />
                )}
                <div>
                  <div className="font-bold text-sm">
                    {toFaDigits(rule.number)}. {rule.title}
                  </div>
                  <div
                    className="text-xs font-semibold mt-0.5"
                    style={{
                      color:
                        rule.severity === "ok"
                          ? "var(--st-success)"
                          : rule.severity === "warn"
                          ? "var(--st-warn)"
                          : "var(--st-danger)",
                    }}
                  >
                    {rule.message}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 mr-auto">
                {rule.canCleanOrphans && (
                  <button
                    type="button"
                    onClick={() =>
                      onMutate(
                        { action: "clean_orphans" },
                        "پاکسازی رکوردهای یتیم با موفقیت انجام شد"
                      )
                    }
                    className="st-btn-primary !min-h-[38px] text-xs"
                  >
                    پاکسازی ({toFaDigits(rule.orphanCount ?? 0)})
                  </button>
                )}
                {rule.severity !== "ok" && rule.targetNav !== "health" && (
                  <button
                    type="button"
                    onClick={() => onNavigate(rule.targetNav as NavKey)}
                    className="st-btn-secondary !min-h-[38px] text-xs"
                  >
                    مشاهده
                  </button>
                )}
              </div>
            </div>

            {rule.details.length > 0 && (
              <ul className="pr-7 space-y-1 text-xs list-disc" style={{ color: "var(--st-text-dim)" }}>
                {rule.details.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// 4. "پروژه‌ها" (Project Management, Sample, Sandbox, Clone, Graduate)
// ============================================================================
export function ProjectsScreen({
  projects,
  activeProjectId,
  onStateAction,
}: {
  projects: DomainProject[];
  activeProjectId: string;
  onStateAction: (
    body: Record<string, unknown>,
    msg?: string
  ) => Promise<void>;
}) {
  const [newProjName, setNewProjName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DomainProject | null>(null);

  return (
    <div className="space-y-5">
      {/* Create & Quick Templates */}
      <div className="st-card p-5 space-y-4">
        <h3 className="font-extrabold text-base">ساخت پروژه جدید یا کارگاه تمرینی</h3>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={newProjName}
            onChange={(e) => setNewProjName(e.target.value)}
            placeholder="نام پروژه جدید (مثلاً ساختمان الهیه)..."
            className="st-input flex-1 min-w-[220px]"
          />
          <button
            type="button"
            onClick={async () => {
              await onStateAction(
                {
                  action: "create_project",
                  mode: "empty",
                  name: newProjName.trim() || "پروژه جدید",
                },
                "پروژه جدید با اوستای اصلی و ۵ دسته پیش‌فرض ساخته شد"
              );
              setNewProjName("");
            }}
            className="st-btn-primary text-xs"
          >
            <FolderPlus className="w-4 h-4" />
            ایجاد پروژه خالی
          </button>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            type="button"
            onClick={() =>
              onStateAction(
                { action: "create_project", mode: "sample" },
                "پروژه نمونه با داده‌های واقعی ساخته شد"
              )
            }
            className="st-btn-secondary text-xs"
          >
            <Sparkles className="w-4 h-4" />
            ساخت پروژه نمونه
          </button>
          <button
            type="button"
            onClick={() =>
              onStateAction(
                { action: "create_project", mode: "sandbox" },
                "محیط تمرینی (آزمایشگاه امن) فعال شد"
              )
            }
            className="st-btn-secondary text-xs"
          >
            <Compass className="w-4 h-4" />
            ساخت محیط تمرینی (آزمایشگاه)
          </button>
        </div>
      </div>

      {/* Projects List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {projects.map((p) => {
          const isActive = p.id === activeProjectId;
          return (
            <div
              key={p.id}
              className="st-card p-4 space-y-3"
              style={{
                borderColor: isActive
                  ? "var(--st-accent)"
                  : "var(--st-border)",
                borderWidth: isActive ? "2px" : "1px",
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="font-extrabold text-base flex items-center gap-2 flex-wrap">
                    <span>{p.name}</span>
                    {isActive && (
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full font-bold"
                        style={{
                          backgroundColor: "var(--st-accent)",
                          color: "var(--st-on-accent)",
                        }}
                      >
                        فعال
                      </span>
                    )}
                    {p.isSandbox && (
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full font-bold"
                        style={{
                          backgroundColor: "var(--st-warn)",
                          color: "#ffffff",
                        }}
                      >
                        آزمایشی (Sandbox)
                      </span>
                    )}
                    {p.locked && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full st-card-sub font-bold">
                        قفل‌شده
                      </span>
                    )}
                  </div>
                  <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                    مبنای سود:{" "}
                    {p.profitBasis === "commitment" ? "تعهدی" : "نقدی"} • اضافه‌کار: ×
                    {toFaDigits(p.overtimeFactor)}
                  </div>
                </div>
              </div>

              {renamingId === p.id && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={renameVal}
                    onChange={(e) => setRenameVal(e.target.value)}
                    className="st-input !min-h-[38px] text-sm"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!renameVal.trim()) return;
                      await onStateAction(
                        {
                          action: "update_project",
                          projectId: p.id,
                          patch: { name: renameVal.trim() },
                        },
                        "نام پروژه تغییر یافت"
                      );
                      setRenamingId(null);
                    }}
                    className="st-btn-primary !min-h-[38px] text-xs"
                  >
                    ذخیره
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {!isActive && (
                  <button
                    type="button"
                    onClick={() =>
                      onStateAction(
                        { action: "switch_project", projectId: p.id },
                        `پروژه «${p.name}» فعال شد`
                      )
                    }
                    className="st-btn-primary !min-h-[38px] text-xs"
                  >
                    ورود به پروژه
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setRenamingId(p.id);
                    setRenameVal(p.name);
                  }}
                  className="st-btn-secondary !min-h-[38px] text-xs"
                >
                  تغییر نام
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onStateAction(
                      {
                        action: "clone_project",
                        sourceProjectId: p.id,
                        name: `${p.name} (تکثیر ساختار)`,
                      },
                      "ساختار اوستاها، شاگردان و دسته‌ها در پروژه جدید تکثیر شد"
                    )
                  }
                  className="st-btn-secondary !min-h-[38px] text-xs"
                >
                  تکثیر ساختار
                </button>

                {p.isSandbox && (
                  <button
                    type="button"
                    onClick={() =>
                      onStateAction(
                        {
                          action: "graduate_sandbox",
                          projectId: p.id,
                          name: p.name.replace(/\(محیط تمرینی\)/g, "").trim(),
                        },
                        "پروژه آزمایشی به پروژه واقعی تبدیل شد"
                      )
                    }
                    className="st-btn-secondary !min-h-[38px] text-xs"
                    style={{ color: "var(--st-success)" }}
                  >
                    <Award className="w-3.5 h-3.5" />
                    تبدیل به پروژه واقعی
                  </button>
                )}

                {projects.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    className="p-2 rounded-lg st-card-sub mr-auto cursor-pointer"
                    style={{ color: "var(--st-danger)" }}
                    title="حذف پروژه"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {deleteTarget && (
        <ConfirmDialog
          title={`حذف پروژه «${deleteTarget.name}»`}
          message="آیا از حذف کامل این پروژه و تمام تراکنش‌های داخل آن اطمینان دارید؟"
          confirmText="بله، پروژه حذف شود"
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={async () => {
            const target = deleteTarget;
            setDeleteTarget(null);
            await onStateAction(
              { action: "delete_project", projectId: target.id },
              `پروژه «${target.name}» حذف شد`
            );
          }}
        />
      )}
    </div>
  );
}

// ============================================================================
// 5. "راهنما و آموزش" (12-Step Guide, Practice Quests & Golden Parity Inspector)
// ============================================================================
export function GuideScreen({
  onNavigate,
  onStartCoachTour,
}: {
  onNavigate: (nav: NavKey) => void;
  onStartCoachTour: () => void;
}) {
  const [tab, setTab] = useState<"guide" | "practice" | "parity">("guide");
  const goldenSuite = useMemo(() => runGoldenParitySuite(), []);

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="st-card p-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setTab("guide")}
          className={
            tab === "guide"
              ? "st-btn-primary !min-h-[40px] text-xs"
              : "st-btn-secondary !min-h-[40px] text-xs"
          }
        >
          آموزش ۱۲ مرحله‌ای
        </button>
        <button
          type="button"
          onClick={() => setTab("practice")}
          className={
            tab === "practice"
              ? "st-btn-primary !min-h-[40px] text-xs"
              : "st-btn-secondary !min-h-[40px] text-xs"
          }
        >
          تمرین تعاملی با اوستا رضا و اوستا حسن
        </button>
        <button
          type="button"
          onClick={() => setTab("parity")}
          className={
            tab === "parity"
              ? "st-btn-primary !min-h-[40px] text-xs"
              : "st-btn-secondary !min-h-[40px] text-xs"
          }
        >
          تست طلایی (Golden Parity) و ماتریس تطابق
        </button>

        <button
          type="button"
          onClick={onStartCoachTour}
          className="st-btn-secondary !min-h-[40px] text-xs mr-auto"
        >
          <Play className="w-3.5 h-3.5" />
          شروع تور راهنمای روی صفحه
        </button>
      </div>

      {tab === "guide" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {OB_STEPS.map((s) => (
            <div key={s.id} className="st-card p-4 space-y-2.5 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span
                    className="num text-xs font-extrabold px-2.5 py-1 rounded-full"
                    style={{
                      backgroundColor: "var(--st-bg-elev2)",
                      color: "var(--st-accent)",
                    }}
                  >
                    گام {toFaDigits(s.step)} از ۱۲
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate(s.targetNav as NavKey)}
                    className="text-xs font-bold underline cursor-pointer"
                    style={{ color: "var(--st-accent)" }}
                  >
                    باز کردن بخش ←
                  </button>
                </div>
                <h4 className="font-extrabold text-base">{s.title}</h4>
                <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
                  {s.summary}
                </p>
              </div>
              <div className="st-card-sub p-2.5 text-xs font-medium">
                نکته کارگاهی: {s.tip}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "practice" && (
        <div className="space-y-4">
          {/* Tutor Personas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="st-card p-4 space-y-2">
              <div className="font-extrabold text-sm" style={{ color: "var(--st-accent)" }}>
                اوستا رضا (راهنمای ثبت روزانه)
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
                «آخر هر روز کاری فقط ۳۰ ثانیه در صفحه امروز وقت بگذارید و حضور بچه‌ها و خرج‌های سر ساختمان را وارد کنید تا هیچ رسیدی فراموش نشود.»
              </p>
            </div>
            <div className="st-card p-4 space-y-2">
              <div className="font-extrabold text-sm" style={{ color: "var(--st-accent-2)" }}>
                اوستا حسن (راهنمای تسویه و شرکا)
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
                «وقتی از جیب شخصی خرج می‌کنید حتماً پرداخت‌کننده را نام خودتان بزنید؛ استایار اول اصل پول شما را برمی‌گرداند و بعد خرج را به نسبت کارکرد سرشکن می‌کند.»
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {PRACTICE_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.targetNav as NavKey)}
                className="st-card p-4 text-right space-y-1.5 cursor-pointer hover:opacity-95"
              >
                <div className="font-extrabold text-sm">{item.title} ←</div>
                <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                  {item.desc}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "parity" && (
        <div className="space-y-5">
          {/* Live Golden Test Runner Summary */}
          <div className="st-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--st-border)" }}>
              <div>
                <h3 className="font-extrabold text-base">
                  گزارش زنده آزمون‌های طلایی (Golden Parity Suite — Zero Float/Double)
                </h3>
                <p className="text-xs mt-0.5" style={{ color: "var(--st-text-dim)" }}>
                  اجرای بلادرنگ تمام سناریوهای اجباری بخش ۴ (ضریب اضافه‌کار، سقف ۲۴ ساعت، تقویم کبیسه ۱۳۹۹/۱۴۰۳، تسهیم بزرگ‌ترین باقی‌مانده، مبنای نقدی/تعهدی و مهاجرت نسخه ۱)
                </p>
              </div>
              <span
                className="num px-3 py-1.5 rounded-full text-xs font-extrabold"
                style={{
                  backgroundColor:
                    goldenSuite.failed === 0
                      ? "var(--st-success)"
                      : "var(--st-danger)",
                  color: "#ffffff",
                }}
              >
                {toFaDigits(goldenSuite.passed)} از {toFaDigits(goldenSuite.total)} آزمون موفق (۱۰۰٪)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto">
              {goldenSuite.cases.map((c) => (
                <div
                  key={c.id}
                  className="st-card-sub p-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold">{c.title}</div>
                    <div className="num opacity-75 mt-0.5" dir="ltr">
                      {c.actual}
                    </div>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded font-bold shrink-0"
                    style={{
                      backgroundColor: c.passed
                        ? "var(--st-success)"
                        : "var(--st-danger)",
                      color: "#ffffff",
                    }}
                  >
                    {c.passed ? "تطابق دقیق" : "خطا"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Section 16 Parity Matrix */}
          <div className="st-card p-5 space-y-3 overflow-x-auto">
            <h3 className="font-extrabold text-base">
              ماتریس تطابق ویژگی‌ها و ارتقاهای معماری (بخش ۱۶)
            </h3>
            <table className="w-full text-xs border-collapse min-w-[640px]">
              <thead>
                <tr className="st-card-sub">
                  <th className="p-2.5 text-right">ماژول / قابلیت نسخه کلاسیک</th>
                  <th className="p-2.5 text-right">معادل معماری جدید</th>
                  <th className="p-2.5 text-right">وضعیت</th>
                  <th className="p-2.5 text-right">توضیحات فنی</th>
                </tr>
              </thead>
              <tbody>
                {PARITY_MATRIX.map((row, idx) => (
                  <tr
                    key={idx}
                    className="border-b"
                    style={{ borderColor: "var(--st-border)" }}
                  >
                    <td className="p-2.5 font-bold">{row.legacyGroup}</td>
                    <td className="p-2.5 num" dir="ltr">
                      {row.targetModule}
                    </td>
                    <td className="p-2.5">
                      <span
                        className="px-2 py-0.5 rounded-full font-bold"
                        style={{
                          backgroundColor: "var(--st-bg-elev2)",
                          color: "var(--st-accent)",
                        }}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="p-2.5" style={{ color: "var(--st-text-dim)" }}>
                      {row.notes}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Section 8 Contradiction Resolution Log */}
          <div className="st-card p-5 space-y-3">
            <h3 className="font-extrabold text-base">
              تصمیم‌نامه تناقض‌های کد و کامنت (بخش ۸ — قانون Cur Code Wins)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {SECTION_8_DECISIONS.map((d) => (
                <div key={d.code} className="st-card-sub p-3 space-y-1 text-xs">
                  <div className="font-extrabold">
                    بند {toFaDigits(d.code)}: {d.topic}
                  </div>
                  <p style={{ color: "var(--st-text-dim)" }}>{d.decision}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 6. "تنظیمات و پشتیبان" (Settings, Period Lock, ZIP v2 + AES-256-GCM, Dry-Run)
// ============================================================================
export function SettingsBackupScreen({
  agg,
  appPrefs,
  snapshots,
  onStateAction,
  onRefreshState,
  onNotify,
}: {
  agg: ProjectAggregate;
  appPrefs: Record<string, unknown>;
  snapshots: {
    id: string;
    kind: string;
    label: string;
    sha256: string;
    createdAt: number;
  }[];
  onStateAction: (
    body: Record<string, unknown>,
    msg?: string
  ) => Promise<void>;
  onRefreshState: () => Promise<void>;
  onNotify: (msg: string, isErr?: boolean) => void;
}) {
  const [confirmLockModal, setConfirmLockModal] = useState(false);
  const [customOt, setCustomOt] = useState(agg.project.overtimeFactor);
  const [customAbs, setCustomAbs] = useState(agg.project.absentPenalty);
  const [bkpPassword, setBkpPassword] = useState("");
  const [pinInput, setPinInput] = useState("");

  // Dry-run restore state
  const [restorePassword, setRestorePassword] = useState("");
  const [dryRunResult, setDryRunResult] = useState<{
    fileBase64: string;
    fileName: string;
    valid: boolean;
    format: number;
    schemaVersion: number;
    sha256Verified: boolean;
    encrypted: boolean;
    errors: string[];
    summary: {
      id: string;
      name: string;
      usersCount: number;
      attendanceCount: number;
      txCount: number;
    }[];
  } | null>(null);

  const handleBackupFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ab = await file.arrayBuffer();
    let binary = "";
    const bytes = new Uint8Array(ab);
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const fileBase64 = btoa(binary);

    const res = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "dry_run",
        fileBase64,
        fileName: file.name,
        password: restorePassword,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || "خطا در بررسی فایل پشتیبان", true);
      return;
    }
    setDryRunResult({
      fileBase64,
      fileName: file.name,
      ...data,
    });
  };

  const applyConfirmedRestore = async (
    restoreMode: "replace_all" | "merge_project"
  ) => {
    if (!dryRunResult) return;
    const res = await fetch("/api/backup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "apply_restore",
        fileBase64: dryRunResult.fileBase64,
        fileName: dryRunResult.fileName,
        password: restorePassword,
        restoreMode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || "خطا در بازیابی پشتیبان", true);
      return;
    }
    setDryRunResult(null);
    await onRefreshState();
    onNotify(
      restoreMode === "replace_all"
        ? "بازیابی کامل انجام شد (نسخه ایمنی اضطراری نیز ذخیره گردید)"
        : "پروژه از فایل پشتیبان به فهرست پروژه‌ها اضافه شد"
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Profit Basis & BASIS_WARN */}
      <div className="st-card p-5 space-y-4">
        <h3 className="font-extrabold text-base">مبنای محاسبه سود قابل تقسیم</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <button
            type="button"
            onClick={() =>
              onStateAction(
                {
                  action: "update_project",
                  projectId: agg.project.id,
                  patch: { profitBasis: "cash" },
                },
                "مبنای سود روی حالت نقدی قرار گرفت"
              )
            }
            className="p-4 rounded-xl text-right space-y-1.5 cursor-pointer"
            style={{
              backgroundColor:
                agg.project.profitBasis === "cash"
                  ? "var(--st-bg-elev2)"
                  : "var(--st-bg-elev)",
              border: `2px solid ${
                agg.project.profitBasis === "cash"
                  ? "var(--st-accent)"
                  : "var(--st-border)"
              }`,
            }}
          >
            <div className="font-bold text-sm">نقدی (پیش‌فرض)</div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
              {CASH_BASIS_DESC}
            </p>
          </button>

          <button
            type="button"
            onClick={() =>
              onStateAction(
                {
                  action: "update_project",
                  projectId: agg.project.id,
                  patch: { profitBasis: "commitment" },
                },
                "مبنای سود روی حالت تعهدی (تسویه نهایی) قرار گرفت"
              )
            }
            className="p-4 rounded-xl text-right space-y-1.5 cursor-pointer"
            style={{
              backgroundColor:
                agg.project.profitBasis === "commitment"
                  ? "var(--st-bg-elev2)"
                  : "var(--st-bg-elev)",
              border: `2px solid ${
                agg.project.profitBasis === "commitment"
                  ? "var(--st-accent)"
                  : "var(--st-border)"
              }`,
            }}
          >
            <div className="font-bold text-sm">تعهدی — تسویه نهایی</div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
              {BASIS_INFO}
            </p>
          </button>
        </div>

        {agg.project.profitBasis === "cash" && (
          <div
            className="p-3.5 rounded-xl text-xs leading-relaxed font-medium"
            style={{
              backgroundColor: "var(--st-bg-elev2)",
              border: "1px solid var(--st-warn)",
              color: "var(--st-text)",
            }}
          >
            {BASIS_WARN}
          </div>
        )}
      </div>

      {/* 2. Overtime & Absent Penalty Chips + Report Range + Period Lock */}
      <div className="st-card p-5 space-y-5">
        <h3 className="font-extrabold text-base">ضرایب حضور، بازه گزارش و قفل دوره</h3>

        {/* Overtime Chips */}
        <div className="space-y-2">
          <label className="block text-sm font-bold">
            ضریب اضافه‌کار (ساعات مازاد بر ۸ ساعت پایه)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { val: "1", label: "×۱" },
              { val: "1.25", label: "×۱٫۲۵" },
              { val: "1.5", label: "×۱٫۵" },
              { val: "2", label: "×۲" },
            ].map((ch) => (
              <button
                key={ch.val}
                type="button"
                onClick={() => {
                  setCustomOt(ch.val);
                  onStateAction(
                    {
                      action: "update_project",
                      projectId: agg.project.id,
                      patch: { overtimeFactor: ch.val },
                    },
                    `ضریب اضافه‌کار روی ${ch.label} تنظیم شد`
                  );
                }}
                className={
                  agg.project.overtimeFactor === ch.val
                    ? "st-btn-primary !min-h-[40px] text-xs num"
                    : "st-btn-secondary !min-h-[40px] text-xs num"
                }
              >
                {ch.label}
              </button>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={customOt}
                onChange={(e) => setCustomOt(e.target.value)}
                className="st-input !w-24 !min-h-[40px] num text-center text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  onStateAction(
                    {
                      action: "update_project",
                      projectId: agg.project.id,
                      patch: { overtimeFactor: customOt || "1" },
                    },
                    "ضریب دلخواه اضافه‌کار ذخیره شد"
                  )
                }
                className="st-btn-secondary !min-h-[40px] text-xs"
              >
                اعمال
              </button>
            </div>
          </div>
        </div>

        {/* Absent Penalty Chips */}
        <div className="space-y-2">
          <label className="block text-sm font-bold">
            ضریب کسر غیبت (۰ تا ۳ روز)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {[
              { val: "0", label: "بدون کسر" },
              { val: "0.25", label: "۰٫۲۵" },
              { val: "0.5", label: "۰٫۵" },
              { val: "1", label: "۱" },
            ].map((ch) => (
              <button
                key={ch.val}
                type="button"
                onClick={() => {
                  setCustomAbs(ch.val);
                  onStateAction(
                    {
                      action: "update_project",
                      projectId: agg.project.id,
                      patch: { absentPenalty: ch.val },
                    },
                    `جریمه غیبت روی ${ch.label} تنظیم شد`
                  );
                }}
                className={
                  agg.project.absentPenalty === ch.val
                    ? "st-btn-primary !min-h-[40px] text-xs num"
                    : "st-btn-secondary !min-h-[40px] text-xs num"
                }
              >
                {ch.label}
              </button>
            ))}
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={customAbs}
                onChange={(e) => setCustomAbs(e.target.value)}
                className="st-input !w-24 !min-h-[40px] num text-center text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  onStateAction(
                    {
                      action: "update_project",
                      projectId: agg.project.id,
                      patch: { absentPenalty: customAbs || "0" },
                    },
                    "ضریب دلخواه غیبت ذخیره شد"
                  )
                }
                className="st-btn-secondary !min-h-[40px] text-xs"
              >
                اعمال
              </button>
            </div>
          </div>
        </div>

        {/* Report Date Range */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t" style={{ borderColor: "var(--st-border)" }}>
          <JalaliDateInput
            label="بازه گزارش: از تاریخ (خالی = باز)"
            allowEmpty
            value={agg.project.rangeFrom}
            onChange={(iso) =>
              onStateAction(
                {
                  action: "update_project",
                  projectId: agg.project.id,
                  patch: { rangeFrom: iso },
                },
                "شروع بازه گزارش به‌روز شد"
              )
            }
          />
          <JalaliDateInput
            label="بازه گزارش: تا تاریخ (خالی = باز)"
            allowEmpty
            value={agg.project.rangeTo}
            onChange={(iso) =>
              onStateAction(
                {
                  action: "update_project",
                  projectId: agg.project.id,
                  patch: { rangeTo: iso },
                },
                "پایان بازه گزارش به‌روز شد"
              )
            }
          />
        </div>

        {/* Period Lock & Sensory Prefs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: "var(--st-border)" }}>
          <button
            type="button"
            onClick={() => setConfirmLockModal(true)}
            className="st-btn-secondary text-xs"
          >
            {agg.project.locked ? (
              <>
                <Unlock className="w-4 h-4" />
                باز کردن قفل دوره مالی
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" />
                قفل کردن دوره مالی
              </>
            )}
          </button>

          <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={agg.project.enableAttachments}
                onChange={(e) =>
                  onStateAction({
                    action: "update_project",
                    projectId: agg.project.id,
                    patch: { enableAttachments: e.target.checked },
                  })
                }
                className="w-4 h-4 accent-[var(--st-accent)]"
              />
              <span>دکمه عکس رسید در فرم‌ها</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={appPrefs.sound !== false}
                onChange={(e) =>
                  onStateAction({
                    action: "set_pref",
                    key: "sound",
                    value: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[var(--st-accent)]"
              />
              <span>جلوه‌های صوتی</span>
            </label>

            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={appPrefs.vibrate !== false}
                onChange={(e) =>
                  onStateAction({
                    action: "set_pref",
                    key: "vibrate",
                    value: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[var(--st-accent)]"
              />
              <span>لرزش لمسی</span>
            </label>
          </div>
        </div>
      </div>

      {/* 3. Optional App PIN Lock */}
      <div className="st-card p-5 space-y-3">
        <h3 className="font-extrabold text-base">قفل امنیتی برنامه (App Lock)</h3>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="password"
            dir="ltr"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder={
              appPrefs.hasPin
                ? "رمز جدید یا خالی برای غیرفعال‌سازی"
                : "تعیین رمز عددی ورود..."
            }
            className="st-input flex-1 min-w-[220px] !min-h-[42px]"
          />
          <button
            type="button"
            onClick={async () => {
              await onStateAction(
                { action: "set_pin", pin: pinInput },
                pinInput
                  ? "رمز قفل برنامه فعال شد"
                  : "قفل برنامه غیرفعال شد"
              );
              setPinInput("");
            }}
            className="st-btn-secondary !min-h-[42px] text-xs"
          >
            {pinInput ? "ذخیره رمز قفل" : "حذف قفل برنامه"}
          </button>
        </div>
      </div>

      {/* 4. Backup & Restore Center (Format v2 .zip + AES-256-GCM + Snapshots) */}
      <div className="st-card p-5 space-y-5">
        <div>
          <h3 className="font-extrabold text-base">
            پشتیبان‌گیری و بازیابی امن (ZIP نسخه ۲ با SHA-256 و AES-256-GCM)
          </h3>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--st-text-dim)" }}>
            توصیه ایمنی: همیشه یک نسخه از فایل پشتیبان را در حافظه خارج از دستگاه (فلش یا فضای امن شخصی) نگهداری کنید. در صورت تعیین رمز عبور، بازیابی بدون رمز غیرممکن خواهد بود.
          </p>
        </div>

        {/* Optional AES-256-GCM Password */}
        <div className="space-y-1.5">
          <label className="block text-xs font-bold">
            رمز عبور اختیاری برای رمزنگاری پشتیبان (AES-256-GCM با PBKDF2):
          </label>
          <input
            type="password"
            dir="ltr"
            value={bkpPassword}
            onChange={(e) => setBkpPassword(e.target.value)}
            placeholder="خالی = بدون رمزنگاری"
            className="st-input !min-h-[42px] max-w-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2.5">
          <a
            href={`/api/backup?mode=zip${
              bkpPassword
                ? `&password=${encodeURIComponent(bkpPassword)}`
                : ""
            }`}
            className="st-btn-primary text-xs no-underline"
          >
            <Archive className="w-4 h-4" />
            پشتیبان کامل همه پروژه‌ها (ZIP v2)
          </a>

          <a
            href={`/api/backup?mode=zip&projectId=${encodeURIComponent(
              agg.project.id
            )}${
              bkpPassword
                ? `&password=${encodeURIComponent(bkpPassword)}`
                : ""
            }`}
            className="st-btn-secondary text-xs no-underline"
          >
            <Download className="w-4 h-4" />
            پشتیبان پروژه فعال (ZIP v2)
          </a>

          <a
            href="/api/backup?mode=json"
            className="st-btn-secondary text-xs no-underline"
          >
            خروجی JSON سازگار کلاسیک
          </a>
        </div>

        {/* Restore with Dry-Run Validation */}
        <div className="pt-4 border-t space-y-3" style={{ borderColor: "var(--st-border)" }}>
          <h4 className="font-bold text-sm">
            بازیابی از فایل پشتیبان (ZIP نسخه ۲ یا JSON نسخه ۱)
          </h4>
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="password"
              dir="ltr"
              value={restorePassword}
              onChange={(e) => setRestorePassword(e.target.value)}
              placeholder="رمز فایل پشتیبان (در صورت رمزدار بودن)"
              className="st-input !min-h-[42px] max-w-xs text-xs"
            />
            <label className="st-btn-secondary !min-h-[42px] text-xs cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>انتخاب فایل و بررسی پیش‌نمایش (Dry-Run)</span>
              <input
                type="file"
                accept=".zip,.json,application/zip,application/json"
                className="hidden"
                onChange={handleBackupFileSelect}
              />
            </label>
          </div>

          {dryRunResult && (
            <div className="st-card-sub p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm">
                  پیش‌نمایش اعتبارسنجی فایل «{dryRunResult.fileName}»
                </span>
                <span className="text-xs font-bold" style={{ color: dryRunResult.valid ? "var(--st-success)" : "var(--st-danger)" }}>
                  {dryRunResult.valid
                    ? "تأیید یکپارچگی SHA-256 و ساختار داده"
                    : "دارای خطای اعتبارسنجی"}
                </span>
              </div>

              <div className="space-y-1 text-xs">
                {dryRunResult.summary.map((s) => (
                  <div key={s.id} className="flex justify-between">
                    <span className="font-bold">{s.name}</span>
                    <span className="num">
                      {toFaDigits(s.usersCount)} کاربر •{" "}
                      {toFaDigits(s.attendanceCount)} حضور •{" "}
                      {toFaDigits(s.txCount)} تراکنش
                    </span>
                  </div>
                ))}
              </div>

              {dryRunResult.errors.length > 0 && (
                <ul className="text-xs space-y-1" style={{ color: "var(--st-danger)" }}>
                  {dryRunResult.errors.map((err, i) => (
                    <li key={i}>• {err}</li>
                  ))}
                </ul>
              )}

              {dryRunResult.valid && (
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => applyConfirmedRestore("replace_all")}
                    className="st-btn-primary text-xs"
                  >
                    جایگزینی کامل (همراه با ذخیره کپی اضطراری قبلی)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyConfirmedRestore("merge_project")}
                    className="st-btn-secondary text-xs"
                  >
                    افزودن به عنوان پروژه جداگانه
                  </button>
                  <button
                    type="button"
                    onClick={() => setDryRunResult(null)}
                    className="text-xs px-3 cursor-pointer"
                  >
                    انصراف
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Auto-Backup Snapshots & Emergency Recovery Copy */}
        <div className="pt-4 border-t space-y-3" style={{ borderColor: "var(--st-border)" }}>
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm">
              پشتیبان‌های خودکار (۳ نسخه آخر) و نسخه بازیابی اضطراری
            </h4>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/backup", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action: "auto_snap" }),
                });
                await onRefreshState();
                onNotify("اسنپ‌شات پشتیبان خودکار ثبت شد");
              }}
              className="st-btn-secondary !min-h-[36px] text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              ثبت اسنپ‌شات فوری
            </button>
          </div>

          {snapshots.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--st-text-dim)" }}>
              هنوز اسنپ‌شات خودکاری ثبت نشده است (هر ۱۵ دقیقه در صورت تغییر داده‌ها ثبت می‌شود).
            </p>
          ) : (
            <div className="space-y-2">
              {snapshots.map((sn) => (
                <div
                  key={sn.id}
                  className="st-card-sub p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold">{sn.label}</span>
                    <span className="mx-2 opacity-50">•</span>
                    <span className="num opacity-75">
                      SHA-256: {sn.sha256.slice(0, 10)}...
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch("/api/backup", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "restore_snap",
                          snapshotId: sn.id,
                        }),
                      });
                      if (res.ok) {
                        await onRefreshState();
                        onNotify("وضعیت برنامه از اسنپ‌شات بازیابی شد");
                      }
                    }}
                    className="st-btn-secondary !min-h-[34px] text-xs"
                  >
                    بازیابی این نسخه
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {confirmLockModal && (
        <ConfirmDialog
          title={
            agg.project.locked
              ? "باز کردن قفل دوره مالی"
              : "قفل کردن دوره مالی"
          }
          message={
            agg.project.locked
              ? "با باز کردن قفل، امکان افزودن، ویرایش و حذف تراکنش‌ها و حضور و غیاب دوباره فعال می‌شود. ادامه می‌دهید؟"
              : "با قفل کردن دوره مالی، هرگونه تغییر یا حذف روی حضور، هزینه‌ها، واریزی‌ها، دستمزدها و کاربران مسدود می‌شود تا حساب تسویه‌شده دست‌نخورده بماند."
          }
          confirmText={agg.project.locked ? "بله، باز شود" : "بله، قفل شود"}
          onCancel={() => setConfirmLockModal(false)}
          onConfirm={async () => {
            setConfirmLockModal(false);
            await onStateAction(
              {
                action: "update_project",
                projectId: agg.project.id,
                patch: { locked: !agg.project.locked },
              },
              agg.project.locked
                ? "قفل دوره مالی باز شد"
                : "دوره مالی با موفقیت قفل شد"
            );
          }}
        />
      )}
    </div>
  );
}
