"use client";

import React from "react";
import { ComputeResult } from "@/domain/engine";
import { formatJalaliDisplay } from "@/domain/jalali";
import { B0, toFaDigits } from "@/domain/math";
import { MoneyText } from "./MoneyInput";

const PALETTE = [
  "#1f5140",
  "#b45a3c",
  "#2f6fb0",
  "#c98a17",
  "#2f8f5b",
  "#7c5295",
];

function safeRatioPercent(part: bigint, maxVal: bigint): number {
  if (maxVal <= B0 || part <= B0) return 0;
  const pct = Number((part * BigInt(1000)) / maxVal) / 10;
  return Math.max(2, Math.min(100, pct));
}

export function FinanceCharts({ R }: { R: ComputeResult }) {
  // 1. Donut chart segments for Masters
  const rRadius = 54;
  const circumference = 2 * Math.PI * rRadius;
  let cumulativePct = 0;

  const masterSegments = R.masters.map((m, idx) => {
    const pctNum = Number(m.percent.toDecimalString(2)) || 0;
    const strokeLen = (pctNum / 100) * circumference;
    const offset = -((cumulativePct / 100) * circumference);
    cumulativePct += pctNum;
    return {
      master: m,
      color: PALETTE[idx % PALETTE.length],
      pctStr: toFaDigits(m.percent.toDecimalString(1)),
      strokeLen,
      offset,
    };
  });

  // 2. Bar comparison max
  const absProfit = R.profit < B0 ? -R.profit : R.profit;
  const barItems = [
    { label: "واریزی کارفرما", amount: R.totalReceipts, color: "var(--st-success)" },
    { label: "هزینه‌های مشترک", amount: R.sharedExpenses, color: "var(--st-danger)" },
    {
      label:
        R.profitBasis === "commitment"
          ? "کل دستمزد استحقاقی"
          : "پرداختی نقدی + مساعده",
      amount:
        R.profitBasis === "commitment"
          ? R.totalWages
          : R.totalCashPayouts + R.staffAssistance,
      color: "var(--st-warn)",
    },
    { label: "هزینه شخصی اوستاها", amount: R.personalExpTotal, color: "var(--st-info)" },
    {
      label: "مانده قابل تقسیم",
      amount: absProfit,
      signedAmount: R.profit,
      color: R.profit < B0 ? "var(--st-danger)" : "var(--st-accent)",
    },
  ];
  const maxBar = barItems.reduce(
    (mx, it) => (it.amount > mx ? it.amount : mx),
    BigInt(1)
  );

  // 3. Liquidity trend polyline
  const series = R.liquiditySeries;
  let polyPoints = "";
  if (series.length >= 2) {
    let minNet = series[0].net;
    let maxNet = series[0].net;
    for (const pt of series) {
      if (pt.net < minNet) minNet = pt.net;
      if (pt.net > maxNet) maxNet = pt.net;
    }
    const span = maxNet - minNet === B0 ? BigInt(1) : maxNet - minNet;
    polyPoints = series
      .map((pt, idx) => {
        const x = (idx / (series.length - 1)) * 280 + 10;
        const normY = Number(((pt.net - minNet) * BigInt(100)) / span);
        const y = 95 - (normY / 100) * 75;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Donut: Master Share */}
      <div className="st-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base">توزیع سهم کارکرد و تراز اوستاها</h3>
          <span className="text-xs px-2.5 py-1 rounded-full st-card-sub font-semibold">
            جمع کارکرد نهایی: {toFaDigits(R.totalWorkFinal.toDecimalString(2))}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative w-36 h-36 shrink-0">
            <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
              <circle
                cx="70"
                cy="70"
                r={rRadius}
                fill="none"
                stroke="var(--st-bg-elev2)"
                strokeWidth="18"
              />
              {masterSegments.map((seg) => (
                <circle
                  key={seg.master.user.id}
                  cx="70"
                  cy="70"
                  r={rRadius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="18"
                  strokeDasharray={`${seg.strokeLen} ${circumference}`}
                  strokeDashoffset={seg.offset}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              <span className="text-[11px]" style={{ color: "var(--st-text-dim)" }}>
                اوستاها
              </span>
              <span className="num font-extrabold text-base">
                {toFaDigits(R.masters.length)} نفر
              </span>
            </div>
          </div>

          <div className="flex-1 w-full space-y-2.5">
            {masterSegments.map((seg) => (
              <div
                key={seg.master.user.id}
                className="st-card-sub p-2.5 flex items-center justify-between gap-2 text-sm"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: seg.color }}
                  />
                  <div className="truncate">
                    <div className="font-bold truncate">{seg.master.user.name}</div>
                    <div className="text-xs" style={{ color: "var(--st-text-dim)" }}>
                      سهم: {seg.pctStr}٪ ({toFaDigits(seg.master.days.toDecimalString(1))}{" "}
                      روز × {toFaDigits(seg.master.workFactor.toDecimalString(2))})
                    </div>
                  </div>
                </div>
                <div className="text-left shrink-0">
                  <div className="text-[11px]" style={{ color: "var(--st-text-dim)" }}>
                    مانده نهایی
                  </div>
                  <MoneyText
                    amount={seg.master.finalBalance}
                    signed
                    colored
                    className="font-bold text-sm"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bar Comparison + Liquidity */}
      <div className="st-card p-5 space-y-4">
        <h3 className="font-bold text-base">مقایسه جریان مالی و روند نقدینگی</h3>
        <div className="space-y-3">
          {barItems.map((it) => (
            <div key={it.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>{it.label}</span>
                <MoneyText
                  amount={it.signedAmount ?? it.amount}
                  signed={it.signedAmount !== undefined}
                  colored={it.signedAmount !== undefined}
                  className="font-bold"
                />
              </div>
              <div
                className="w-full h-2.5 rounded-full overflow-hidden"
                style={{ backgroundColor: "var(--st-bg-elev2)" }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${safeRatioPercent(it.amount, maxBar)}%`,
                    backgroundColor: it.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Cumulative Liquidity SVG Trend */}
        {series.length >= 2 && (
          <div className="pt-3 border-t space-y-2" style={{ borderColor: "var(--st-border)" }}>
            <div className="flex items-center justify-between text-xs" style={{ color: "var(--st-text-dim)" }}>
              <span className="font-bold">روند تجمعی صندوق در طول زمان</span>
              <span className="num">
                {formatJalaliDisplay(series[0].date)} تا{" "}
                {formatJalaliDisplay(series[series.length - 1].date)}
              </span>
            </div>
            <svg
              viewBox="0 0 300 105"
              className="w-full h-24 rounded-lg"
              style={{ backgroundColor: "var(--st-bg-elev2)" }}
            >
              <polyline
                fill="none"
                stroke="var(--st-accent)"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyPoints}
              />
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
