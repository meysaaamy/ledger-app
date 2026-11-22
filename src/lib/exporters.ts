import { ComputeResult } from "@/domain/engine";
import {
  formatJalaliDisplay,
  gregIsoToJalaliLatin,
  todayGregIso,
} from "@/domain/jalali";
import { formatMoneyFa, toFaDigits } from "@/domain/math";
import { ProjectAggregate } from "@/domain/models";

function csvCell(val: string | number | bigint | null | undefined): string {
  const s = val == null ? "" : String(val);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function csvRow(cells: (string | number | bigint | null | undefined)[]): string {
  return cells.map(csvCell).join(",");
}

/**
 * 1. گزارش جامع مالی (exportFinancialReportCSV) — Exact Sec 3.4 / Sec 12 columns + UTF-8 BOM
 * Raw numbers without thousand separators for Excel arithmetic compatibility.
 */
export function buildFinancialReportCSV(
  agg: ProjectAggregate,
  R: ComputeResult
): string {
  const rangeStr =
    R.range.from || R.range.to
      ? `${R.range.from ? gregIsoToJalaliLatin(R.range.from) : "ابتدا"} تا ${
          R.range.to ? gregIsoToJalaliLatin(R.range.to) : "انتها"
        }`
      : "کل دوره (باز)";
  const basisLabel =
    R.profitBasis === "commitment" ? "تعهدی (تسویه نهایی)" : "نقدی";

  const lines: string[] = [];
  lines.push(csvRow(["گزارش جامع مالی — استایار"]));
  lines.push(csvRow(["پروژه", agg.project.name]));
  lines.push(csvRow(["بازه گزارش", rangeStr]));
  lines.push(csvRow(["مبنای سود", basisLabel]));
  lines.push(csvRow(["تاریخ خروجی", gregIsoToJalaliLatin(todayGregIso())]));
  lines.push("");

  lines.push(csvRow(["شاخص‌های کلیدی", "مبلغ (تومان)"]));
  lines.push(csvRow(["مجموع واریزی کارفرما", R.totalReceipts]));
  lines.push(csvRow(["هزینه‌های مشترک", R.sharedExpenses]));
  lines.push(csvRow(["هزینه‌های شخصی اوستاها", R.personalExpTotal]));
  lines.push(csvRow(["کل دستمزد استحقاقی", R.totalWages]));
  lines.push(csvRow(["پرداختی‌های نقدی شاگردان", R.totalCashPayouts]));
  lines.push(csvRow(["مساعده پرسنل", R.staffAssistance]));
  lines.push(csvRow(["پاداش اوستاها", R.masterBonus]));
  lines.push(csvRow(["جریمه اوستاها", R.masterPenalty]));
  lines.push(csvRow(["مانده قابل تقسیم بین اوستاها", R.profit]));
  lines.push("");

  lines.push(csvRow(["سهم اوستاها"]));
  lines.push(
    csvRow([
      "نام",
      "کارکرد (روز)",
      "ضریب",
      "کارکرد نهایی",
      "درصد سهم",
      "سهم پایه",
      "بازپرداخت هزینه شخصی",
      "سهم هزینه شخصی",
      "انتقال داده‌شده",
      "انتقال گرفته‌شده",
      "پیش‌برداشت",
      "مساعده",
      "پاداش",
      "جریمه",
      "تسویه نقدی",
      "مانده نهایی",
    ])
  );

  for (const m of R.masters) {
    lines.push(
      csvRow([
        m.user.name,
        m.days.toDecimalString(2),
        m.workFactor.toDecimalString(2),
        m.workFinal.toDecimalString(2),
        m.percent.toDecimalString(2),
        m.share,
        m.reimburse,
        m.sharedPersonalExp,
        m.given,
        m.taken,
        m.advance,
        m.assistance,
        m.bonus,
        m.penalty,
        m.settle,
        m.finalBalance,
      ])
    );
  }
  lines.push("");

  lines.push(csvRow(["تراز شاگردان و پرسنل سایر"]));
  lines.push(
    csvRow([
      "نام",
      "نوع",
      "روز کامل",
      "روز نصفه",
      "ساعتی",
      "ساعت اضافه‌کار",
      "دستمزد پایه",
      "پاداش",
      "جریمه",
      "دستمزد استحقاقی",
      "پرداختی",
      "مساعده",
      "مانده",
    ])
  );

  for (const s of R.staff) {
    const typeFa = s.user.type === "apprentice" ? "شاگرد" : "پرسنل سایر";
    lines.push(
      csvRow([
        s.user.name,
        typeFa,
        s.fullDays,
        s.halfDays,
        s.hourlyCount,
        s.overtimeHours.toDecimalString(2),
        s.baseWage,
        s.bonus,
        s.penalty,
        s.entitled,
        s.paid,
        s.assistance,
        s.debt,
      ])
    );
  }

  return "\uFEFF" + lines.join("\r\n");
}

/**
 * 2. ممیزی تفصیلی (exportDetailedAuditCSV) — UTF-8 BOM + Raw Numbers
 */
export function buildDetailedAuditCSV(agg: ProjectAggregate): string {
  const userMap = new Map(agg.users.map((u) => [u.id, u.name]));
  const catMap = new Map(agg.categories.map((c) => [c.id, c.name]));

  const lines: string[] = [];
  lines.push(
    csvRow([
      "نوع رکورد",
      "شناسه",
      "تاریخ جلالی",
      "تاریخ میلادی",
      "شخص / پرداخت‌کننده",
      "گیرنده / دسته",
      "مبلغ یا مقدار",
      "وضعیت در محاسبات",
      "وضعیت ابطال",
      "شرح",
    ])
  );

  for (const r of agg.receipts) {
    lines.push(
      csvRow([
        "واریزی کارفرما",
        r.id,
        `${gregIsoToJalaliLatin(r.dateFrom)}..${gregIsoToJalaliLatin(r.dateTo)}`,
        `${r.dateFrom}..${r.dateTo}`,
        "کارفرما",
        "صندوق کارگاه",
        r.amount,
        r.active ? "فعال" : "غیرفعال",
        r.voidedAt ? "باطل‌شده" : "معتبر",
        r.description,
      ])
    );
  }

  for (const e of agg.expenses) {
    const payer =
      e.payerId === "shared"
        ? "صندوق مشترک کارگاه"
        : `شخصی: ${userMap.get(e.payerId) ?? e.payerId}`;
    const cat = e.categoryId ? catMap.get(e.categoryId) ?? "بدون دسته" : "بدون دسته";
    lines.push(
      csvRow([
        "هزینه",
        e.id,
        gregIsoToJalaliLatin(e.date),
        e.date,
        payer,
        cat,
        e.amount,
        e.active ? "فعال" : "غیرفعال",
        e.voidedAt ? "باطل‌شده" : "معتبر",
        e.description,
      ])
    );
  }

  for (const p of agg.payouts) {
    lines.push(
      csvRow([
        "پرداختی شاگرد",
        p.id,
        gregIsoToJalaliLatin(p.date),
        p.date,
        "صندوق کارگاه",
        userMap.get(p.userId) ?? p.userId,
        p.amount,
        p.active ? "فعال" : "غیرفعال",
        p.voidedAt ? "باطل‌شده" : "معتبر",
        p.description,
      ])
    );
  }

  for (const t of agg.transfers) {
    lines.push(
      csvRow([
        t.kind === "advance" ? "پیش‌برداشت اوستا" : "انتقال بین اوستاها",
        t.id,
        gregIsoToJalaliLatin(t.date),
        t.date,
        t.fromId ? userMap.get(t.fromId) ?? t.fromId : "صندوق کارگاه",
        t.toId ? userMap.get(t.toId) ?? t.toId : "",
        t.amount,
        t.active ? "فعال" : "غیرفعال",
        t.voidedAt ? "باطل‌شده" : "معتبر",
        t.description,
      ])
    );
  }

  for (const adj of agg.adjustments) {
    const kLabel =
      adj.kind === "bonus"
        ? "پاداش"
        : adj.kind === "penalty"
        ? "جریمه"
        : adj.kind === "assistance"
        ? "مساعده"
        : "تسویه نقدی";
    lines.push(
      csvRow([
        `تعدیل (${kLabel})`,
        adj.id,
        gregIsoToJalaliLatin(adj.date),
        adj.date,
        userMap.get(adj.userId) ?? adj.userId,
        kLabel,
        adj.amount,
        adj.active ? "فعال" : "غیرفعال",
        adj.voidedAt ? "باطل‌شده" : "معتبر",
        adj.description,
      ])
    );
  }

  return "\uFEFF" + lines.join("\r\n");
}

export function triggerDownloadBlob(
  content: string | Blob,
  filename: string,
  mime = "text/csv;charset=utf-8;"
) {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Individual Plain-Text Statement (statementText) for WhatsApp/Telegram/SMS sharing
 */
export function buildIndividualStatementText(
  agg: ProjectAggregate,
  R: ComputeResult,
  userId: string
): string {
  const master = R.masters.find((m) => m.user.id === userId);
  const rangeFa =
    R.range.from || R.range.to
      ? `${formatJalaliDisplay(R.range.from)} تا ${formatJalaliDisplay(R.range.to)}`
      : "کل دوره";

  if (master) {
    return [
      `صورت‌حساب فردی اوستا — استایار`,
      `پروژه: ${agg.project.name}`,
      `نام: ${master.user.name} (${master.user.role || "اوستا"})`,
      `بازه: ${rangeFa}`,
      `────────────────────`,
      `کارکرد کل: ${toFaDigits(master.days.toDecimalString(2))} روز (ضریب ${toFaDigits(
        master.workFactor.toDecimalString(2)
      )})`,
      `کارکرد نهایی: ${toFaDigits(
        master.workFinal.toDecimalString(2)
      )} (${toFaDigits(master.percent.toDecimalString(1))}٪ از سود)`,
      `سهم پایه از سود: ${formatMoneyFa(master.share)} تومان`,
      `بازپرداخت هزینه شخصی: ${formatMoneyFa(master.reimburse)} تومان`,
      `سهم از هزینه شخصی شرکا: −${formatMoneyFa(master.sharedPersonalExp)} تومان`,
      `انتقال داده‌شده / گرفته‌شده: +${formatMoneyFa(master.given)} / −${formatMoneyFa(
        master.taken
      )} تومان`,
      `پیش‌برداشت از صندوق: −${formatMoneyFa(master.advance)} تومان`,
      `پاداش / جریمه / تسویه: +${formatMoneyFa(
        master.bonus + master.settle
      )} / −${formatMoneyFa(master.penalty + master.assistance)} تومان`,
      `────────────────────`,
      `مانده نهایی قابل دریافت: ${formatMoneyFa(master.finalBalance, true)} تومان`,
    ].join("\n");
  }

  const st = R.staff.find((s) => s.user.id === userId);
  if (st) {
    return [
      `صورت‌حساب کارکرد و دستمزد — استایار`,
      `پروژه: ${agg.project.name}`,
      `نام: ${st.user.name} (${st.user.role || "شاگرد"})`,
      `بازه: ${rangeFa}`,
      `────────────────────`,
      `روز کامل: ${toFaDigits(st.fullDays)} | نصفه: ${toFaDigits(
        st.halfDays
      )} | غیبت: ${toFaDigits(st.absentDays)} | اضافه‌کار: ${toFaDigits(
        st.overtimeHours.toDecimalString(1)
      )} ساعت`,
      `جمع کارکرد معادل: ${toFaDigits(st.days.toDecimalString(2))} روز`,
      `دستمزد پایه کارکرد: ${formatMoneyFa(st.baseWage)} تومان`,
      `پاداش / جریمه: +${formatMoneyFa(st.bonus)} / −${formatMoneyFa(
        st.penalty
      )} تومان`,
      `کل دستمزد استحقاقی: ${formatMoneyFa(st.entitled)} تومان`,
      `مجموع پرداختی و مساعده: ${formatMoneyFa(st.totalPaid)} تومان`,
      `────────────────────`,
      `مانده حساب (طلب): ${formatMoneyFa(st.debt, true)} تومان`,
    ].join("\n");
  }

  return "";
}

/**
 * Opens crisp Vector A4 Print / Save-as-PDF window with Vazirmatn & JetBrains Mono
 */
export function openVectorA4PdfWindow(title: string, innerHtml: string) {
  const win = window.open("", "_blank", "width=900,height=1100");
  if (!win) return;
  win.document.write(`<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<title>${title}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Vazirmatn:wght@400;500;600;700;800&display=swap" />
<style>
  @page { size: A4 portrait; margin: 12mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Vazirmatn', Tahoma, sans-serif;
    color: #201d15;
    background: #ffffff;
    margin: 0;
    padding: 20px;
    line-height: 1.65;
    direction: rtl;
  }
  .num { font-family: 'Vazirmatn', 'JetBrains Mono', monospace; font-variant-numeric: tabular-nums; }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #1f5140;
    padding-bottom: 12px;
    margin-bottom: 18px;
  }
  .title { font-size: 20px; font-weight: 800; color: #1f5140; margin: 0; }
  .meta { font-size: 12px; color: #6d6454; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 12px; }
  th, td { border: 1px solid #d3c4a4; padding: 7px 9px; text-align: right; }
  th { background: #f5edda; font-weight: 700; color: #201d15; }
  tr:nth-child(even) td { background: #fffdf8; }
  .kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi-card { border: 1px solid #d3c4a4; border-radius: 10px; padding: 10px 12px; background: #fffdf8; }
  .kpi-label { font-size: 11px; color: #6d6454; }
  .kpi-val { font-size: 15px; font-weight: 800; margin-top: 4px; }
  .pos { color: #2f8f5b; }
  .neg { color: #cf4a3f; }
  .no-print { margin-bottom: 16px; display: flex; gap: 10px; }
  .btn { background: #1f5140; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-family: inherit; font-weight: 700; cursor: pointer; }
  @media print { .no-print { display: none !important; } body { padding: 0; } }
</style>
</head>
<body>
  <div class="no-print">
    <button class="btn" onclick="window.print()">چاپ / ذخیره PDF برداری (A4)</button>
  </div>
  ${innerHtml}
</body>
</html>`);
  win.document.close();
}
