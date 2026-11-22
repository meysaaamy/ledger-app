// Pure Stayar Calculation Engine, Data Health Check & State Normalizer
// Zero IEEE-754 Float/Double operations in any financial path.

import {
  B0,
  B1,
  B2,
  MAX_MONEY,
  Rational,
  allocate,
  parseMoney,
  roundJs,
  toFaDigits,
} from "./math";
import {
  addDaysGregIso,
  formatJalaliDisplay,
  isValidGregIso,
  normalizeToGregIso,
  parseGregIso,
  todayGregIso,
} from "./jalali";
import {
  DEFAULT_CATEGORIES,
  DateRangeFilter,
  DomainAdjustment,
  DomainAttendance,
  DomainCategory,
  DomainExpense,
  DomainPayout,
  DomainProject,
  DomainReceipt,
  DomainTransfer,
  DomainUser,
  DomainWage,
  ProjectAggregate,
  TYPE_ORDER,
  isValidEntityId,
} from "./models";

const B8 = BigInt(8);

export function attFraction(
  kind: string,
  halfHours: number,
  overtimeFactor: Rational
): Rational | null {
  if (kind === "FULL") return Rational.ONE;
  if (kind === "HALF") return Rational.HALF;
  if (kind === "ABSENT") return Rational.ZERO;
  if (kind === "HOURS") {
    if (!Number.isInteger(halfHours) || halfHours < 0 || halfHours > 48) {
      return null;
    }
    const h = new Rational(BigInt(halfHours), B2);
    const eight = Rational.fromInt(8);
    if (halfHours <= 16) {
      return h.divInt(B8);
    }
    const overtimePart = h.sub(eight).mul(overtimeFactor);
    return eight.add(overtimePart).divInt(B8);
  }
  return null;
}

export function dayFraction(
  kind: string,
  halfHours: number,
  overtimeFactor: Rational,
  absentPenalty: Rational
): Rational | null {
  if (kind === "ABSENT") {
    return absentPenalty.neg();
  }
  return attFraction(kind, halfHours, overtimeFactor);
}

export function wageRateFor(wages: DomainWage[], dateIso: string): bigint {
  if (!wages || wages.length === 0) return B0;
  const sorted = [...wages].sort((a, b) => {
    if (a.effectiveDate < b.effectiveDate) return -1;
    if (a.effectiveDate > b.effectiveDate) return 1;
    return a.id.localeCompare(b.id);
  });
  let chosen: DomainWage | null = null;
  for (const w of sorted) {
    if (w.effectiveDate <= dateIso) {
      chosen = w;
    }
  }
  if (!chosen) {
    chosen = sorted[0];
  }
  return BigInt(chosen.rate || "0");
}

export function receiptShare(
  r: Pick<DomainReceipt, "dateFrom" | "dateTo" | "amount">,
  range: DateRangeFilter
): bigint {
  const amt = BigInt(r.amount || "0");
  if (amt <= B0) return B0;

  const dFrom = parseGregIso(r.dateFrom);
  const dTo = parseGregIso(r.dateTo);
  const rFrom = range.from ? parseGregIso(range.from) : null;
  const rTo = range.to ? parseGregIso(range.to) : null;

  // Check invalid dates or reversed receipt dates per Sec 3.3
  if (!dFrom || !dTo || dTo.jdn < dFrom.jdn) {
    if (
      (range.from && r.dateTo && r.dateTo < range.from) ||
      (range.to && r.dateFrom && r.dateFrom > range.to)
    ) {
      return B0;
    }
    return amt;
  }

  if ((rFrom && dTo.jdn < rFrom.jdn) || (rTo && dFrom.jdn > rTo.jdn)) {
    return B0;
  }

  const N = BigInt(dTo.jdn - dFrom.jdn + 1);
  const aJdn = rFrom && rFrom.jdn > dFrom.jdn ? rFrom.jdn : dFrom.jdn;
  const bJdn = rTo && rTo.jdn < dTo.jdn ? rTo.jdn : dTo.jdn;
  if (bJdn < aJdn) return B0;

  const k0 = BigInt(aJdn - dFrom.jdn);
  const k1 = BigInt(bJdn - dFrom.jdn + 1);

  if (k0 === B0 && k1 === N) {
    return amt;
  }

  const s1 = new Rational(amt * k1, N).roundJs();
  const s0 = new Rational(amt * k0, N).roundJs();
  return s1 - s0;
}

export function isDateInRange(dateIso: string, range: DateRangeFilter): boolean {
  if (!dateIso) return false;
  if (range.from && dateIso < range.from) return false;
  if (range.to && dateIso > range.to) return false;
  return true;
}

export interface MasterAccountResult {
  user: DomainUser;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  hourlyCount: number;
  overtimeHours: Rational;
  days: Rational;
  workFactor: Rational;
  workFinal: Rational;
  percent: Rational; // 0..100 as Rational (workFinal * 100 / totalWorkFinal)
  share: bigint;
  reimburse: bigint;
  sharedPersonalExp: bigint;
  given: bigint;
  taken: bigint;
  advance: bigint;
  assistance: bigint;
  bonus: bigint;
  penalty: bigint;
  settle: bigint;
  finalBalance: bigint;
}

export interface StaffAccountResult {
  user: DomainUser;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  hourlyCount: number;
  overtimeHours: Rational;
  days: Rational;
  baseWage: bigint;
  bonus: bigint;
  penalty: bigint;
  entitled: bigint;
  paid: bigint;
  assistance: bigint;
  totalPaid: bigint;
  debt: bigint;
}

export interface ComputeResult {
  range: DateRangeFilter;
  profitBasis: "cash" | "commitment";
  totalReceipts: bigint;
  sharedExpenses: bigint;
  personalExpTotal: bigint;
  totalExpensesAll: bigint;
  totalWages: bigint;
  unpaidWages: bigint;
  totalCashPayouts: bigint;
  staffAssistance: bigint;
  masterBonus: bigint;
  masterPenalty: bigint;
  profit: bigint;
  unallocated: bigint;
  totalWorkFinal: Rational;
  masters: MasterAccountResult[];
  staff: StaffAccountResult[];
  negativeMasters: MasterAccountResult[];
  errors: string[];
  categoryTotals: { categoryId: string | null; name: string; amount: bigint }[];
  liquiditySeries: { date: string; inflow: bigint; outflow: bigint; net: bigint }[];
  todayExpenses: bigint;
}

interface InternalUserAcc {
  user: DomainUser;
  fullDays: number;
  halfDays: number;
  absentDays: number;
  hourlyCount: number;
  overtimeHours: Rational;
  days: Rational;
  baseWage: bigint;
  reimburse: bigint;
  paid: bigint;
  given: bigint;
  taken: bigint;
  advance: bigint;
  bonus: bigint;
  penalty: bigint;
  assistance: bigint;
  settle: bigint;
}

export function compute(
  agg: ProjectAggregate,
  overrideRange?: DateRangeFilter,
  todayIsoOverride?: string
): ComputeResult {
  const range: DateRangeFilter = overrideRange ?? {
    from: agg.project.rangeFrom || "",
    to: agg.project.rangeTo || "",
  };
  const todayIso = todayIsoOverride ?? todayGregIso();

  const ot = Rational.fromDecimalString(
    agg.project.overtimeFactor || "1",
    Rational.ONE
  );
  const absPen = Rational.fromDecimalString(
    agg.project.absentPenalty ?? "0.5",
    Rational.HALF
  );
  const basis = agg.project.profitBasis === "commitment" ? "commitment" : "cash";

  const errors: string[] = [];
  const pushError = (msg: string) => {
    if (errors.length < 30) {
      errors.push(msg);
    }
  };

  // Users = deletedAt == null, sorted by TYPE_ORDER then createdAt then id
  const activeOrInactiveUsers = agg.users
    .filter((u) => u.deletedAt == null)
    .sort((a, b) => {
      const tDiff = (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9);
      if (tDiff !== 0) return tDiff;
      if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
      return a.id.localeCompare(b.id);
    });

  const accMap = new Map<string, InternalUserAcc>();
  for (const u of activeOrInactiveUsers) {
    accMap.set(u.id, {
      user: u,
      fullDays: 0,
      halfDays: 0,
      absentDays: 0,
      hourlyCount: 0,
      overtimeHours: Rational.ZERO,
      days: Rational.ZERO,
      baseWage: B0,
      reimburse: B0,
      paid: B0,
      given: B0,
      taken: B0,
      advance: B0,
      bonus: B0,
      penalty: B0,
      assistance: B0,
      settle: B0,
    });
  }

  const wagesByUser = new Map<string, DomainWage[]>();
  for (const w of agg.wages) {
    const list = wagesByUser.get(w.userId) ?? [];
    list.push(w);
    wagesByUser.set(w.userId, list);
  }

  // (A) Attendance
  for (const att of agg.attendance) {
    if (!isDateInRange(att.date, range)) continue;
    const acc = accMap.get(att.userId);
    if (!acc) continue;

    const f = dayFraction(att.kind, att.halfHours, ot, absPen);
    if (f === null) {
      pushError(
        `کارکرد نامعتبر برای «${acc.user.name}» در تاریخ ${formatJalaliDisplay(
          att.date
        )}`
      );
      continue;
    }

    if (att.kind === "FULL") acc.fullDays += 1;
    else if (att.kind === "HALF") acc.halfDays += 1;
    else if (att.kind === "ABSENT") acc.absentDays += 1;
    else if (att.kind === "HOURS") {
      acc.hourlyCount += 1;
      if (att.halfHours > 16) {
        acc.overtimeHours = acc.overtimeHours.add(
          new Rational(BigInt(att.halfHours - 16), B2)
        );
      }
    }

    acc.days = acc.days.add(f);

    if (acc.user.type !== "master") {
      const rate = wageRateFor(wagesByUser.get(acc.user.id) ?? [], att.date);
      const dailyWage = roundJs(f.mulInt(rate));
      acc.baseWage += dailyWage;
    }
  }

  // (B) Receipts, Expenses, Payouts
  let totalReceipts = B0;
  let sharedExpenses = B0;
  let personalExpTotal = B0;
  let totalCashPayouts = B0;
  let todayExpenses = B0;

  const dailyFlow = new Map<string, { inflow: bigint; outflow: bigint }>();
  const addFlow = (date: string, inflow: bigint, outflow: bigint) => {
    if (!date) return;
    const cur = dailyFlow.get(date) ?? { inflow: B0, outflow: B0 };
    cur.inflow += inflow;
    cur.outflow += outflow;
    dailyFlow.set(date, cur);
  };

  for (const r of agg.receipts) {
    if (r.voidedAt != null || r.active === false) continue;
    const share = receiptShare(r, range);
    if (share > B0) {
      totalReceipts += share;
      const flowDate =
        range.from && r.dateFrom < range.from ? range.from : r.dateFrom;
      addFlow(flowDate, share, B0);
    }
  }

  const catNameById = new Map<string, string>();
  for (const c of agg.categories) {
    catNameById.set(c.id, c.name);
  }
  const catTotalsMap = new Map<string, bigint>();

  for (const e of agg.expenses) {
    if (e.voidedAt != null || e.active === false) continue;
    const amt = BigInt(e.amount || "0");
    if (e.date === todayIso) {
      todayExpenses += amt;
    }
    if (!isDateInRange(e.date, range)) continue;

    const payerAcc = e.payerId && e.payerId !== "shared" ? accMap.get(e.payerId) : undefined;
    if (payerAcc && payerAcc.user.type === "master") {
      personalExpTotal += amt;
      payerAcc.reimburse += amt;
    } else {
      sharedExpenses += amt;
      addFlow(e.date, B0, amt);
    }

    const catKey =
      e.categoryId && catNameById.has(e.categoryId) ? e.categoryId : "__none__";
    catTotalsMap.set(catKey, (catTotalsMap.get(catKey) ?? B0) + amt);
  }

  for (const p of agg.payouts) {
    if (p.voidedAt != null || p.active === false) continue;
    if (!isDateInRange(p.date, range)) continue;
    const amt = BigInt(p.amount || "0");
    const targetAcc = accMap.get(p.userId);
    if (targetAcc && targetAcc.user.type === "master") {
      pushError(
        `پرداختی به اوستا ثبت شده است (${targetAcc.user.name}) و محاسبه نشد`
      );
      continue;
    }
    if (targetAcc && targetAcc.user.type !== "master") {
      totalCashPayouts += amt;
      targetAcc.paid += amt;
      addFlow(p.date, B0, amt);
    }
  }

  // (C) Transfers & Adjustments
  let masterBonus = B0;
  let masterPenalty = B0;
  let staffAssistance = B0;

  for (const t of agg.transfers) {
    if (t.voidedAt != null || t.active === false) continue;
    if (!isDateInRange(t.date, range)) continue;
    const amt = BigInt(t.amount || "0");
    if (t.kind === "advance") {
      const targetAcc =
        (t.toId ? accMap.get(t.toId) : undefined) ??
        (t.fromId ? accMap.get(t.fromId) : undefined);
      if (targetAcc && targetAcc.user.type === "master") {
        targetAcc.advance += amt;
        addFlow(t.date, B0, amt);
      }
    } else if (t.kind === "peer") {
      const fromAcc = t.fromId ? accMap.get(t.fromId) : undefined;
      const toAcc = t.toId ? accMap.get(t.toId) : undefined;
      if (fromAcc) fromAcc.given += amt;
      if (toAcc) toAcc.taken += amt;
    }
  }

  for (const adj of agg.adjustments) {
    if (adj.voidedAt != null || adj.active === false) continue;
    if (!isDateInRange(adj.date, range)) continue;
    const amt = BigInt(adj.amount || "0");
    const targetAcc = accMap.get(adj.userId);
    if (!targetAcc) continue;

    if (adj.kind === "bonus") {
      targetAcc.bonus += amt;
      if (targetAcc.user.type === "master") {
        masterBonus += amt;
      }
    } else if (adj.kind === "penalty") {
      targetAcc.penalty += amt;
      if (targetAcc.user.type === "master") {
        masterPenalty += amt;
      }
    } else if (adj.kind === "assistance") {
      targetAcc.assistance += amt;
      if (targetAcc.user.type !== "master") {
        staffAssistance += amt;
      }
      addFlow(adj.date, B0, amt);
    } else if (adj.kind === "settle") {
      targetAcc.settle += amt;
      addFlow(adj.date, amt, B0);
    }
  }

  // (F) Non-Master Totals
  let totalWages = B0;
  let unpaidWages = B0;
  const staffResults: StaffAccountResult[] = [];

  for (const acc of accMap.values()) {
    if (acc.user.type === "master") continue;
    const entitled = acc.baseWage + acc.bonus - acc.penalty;
    const totalPaid = acc.paid + acc.assistance;
    const debt = entitled - totalPaid;
    totalWages += entitled;
    if (debt > B0) {
      unpaidWages += debt;
    }
    staffResults.push({
      user: acc.user,
      fullDays: acc.fullDays,
      halfDays: acc.halfDays,
      absentDays: acc.absentDays,
      hourlyCount: acc.hourlyCount,
      overtimeHours: acc.overtimeHours,
      days: acc.days,
      baseWage: acc.baseWage,
      bonus: acc.bonus,
      penalty: acc.penalty,
      entitled,
      paid: acc.paid,
      assistance: acc.assistance,
      totalPaid,
      debt,
    });
  }

  // (D) Distributable Profit
  const profit =
    basis === "commitment"
      ? totalReceipts -
        sharedExpenses -
        totalWages -
        masterBonus +
        masterPenalty
      : totalReceipts -
        sharedExpenses -
        totalCashPayouts -
        staffAssistance -
        masterBonus +
        masterPenalty;

  // (E) Masters
  const masterAccs = Array.from(accMap.values()).filter(
    (a) => a.user.type === "master"
  );
  const workFactors: Rational[] = [];
  const workFinals: Rational[] = [];
  let totalWorkFinal = Rational.ZERO;

  for (const m of masterAccs) {
    const wf = Rational.fromDecimalString(m.user.workFactor || "1", Rational.ONE);
    workFactors.push(wf);
    const wFinal = m.user.active
      ? Rational.max(Rational.ZERO, m.days.mul(wf))
      : Rational.ZERO;
    workFinals.push(wFinal);
    totalWorkFinal = totalWorkFinal.add(wFinal);
  }

  let unallocated = B0;
  if (totalWorkFinal.isZero()) {
    unallocated = profit;
    if (profit !== B0 || masterAccs.length > 0) {
      pushError(
        "مجموع کارکرد اوستاهای فعال صفر است؛ سود قابل تقسیم توزیع نشد"
      );
    }
  }

  const shares = allocate(profit, workFinals);
  const sharedPersonalExps = allocate(personalExpTotal, workFinals);

  const masterResults: MasterAccountResult[] = [];
  const hundred = Rational.fromInt(100);

  for (let i = 0; i < masterAccs.length; i++) {
    const m = masterAccs[i];
    const wf = workFactors[i];
    const wFinal = workFinals[i];
    const share = shares[i] ?? B0;
    const sharedPersonalExp = sharedPersonalExps[i] ?? B0;
    const percent = totalWorkFinal.isPositive()
      ? wFinal.mul(hundred).div(totalWorkFinal)
      : Rational.ZERO;

    const finalBalance =
      share +
      m.reimburse -
      sharedPersonalExp +
      m.given -
      m.taken -
      m.advance -
      m.assistance +
      m.bonus -
      m.penalty +
      m.settle;

    masterResults.push({
      user: m.user,
      fullDays: m.fullDays,
      halfDays: m.halfDays,
      absentDays: m.absentDays,
      hourlyCount: m.hourlyCount,
      overtimeHours: m.overtimeHours,
      days: m.days,
      workFactor: wf,
      workFinal: wFinal,
      percent,
      share,
      reimburse: m.reimburse,
      sharedPersonalExp,
      given: m.given,
      taken: m.taken,
      advance: m.advance,
      assistance: m.assistance,
      bonus: m.bonus,
      penalty: m.penalty,
      settle: m.settle,
      finalBalance,
    });
  }

  // (G) Negative Masters
  const negativeMasters = masterResults.filter((m) => m.finalBalance < B0);

  // Category breakdown sorted desc by amount
  const categoryTotals = Array.from(catTotalsMap.entries())
    .map(([key, amount]) => ({
      categoryId: key === "__none__" ? null : key,
      name: key === "__none__" ? "بدون دسته" : catNameById.get(key) ?? "بدون دسته",
      amount,
    }))
    .sort((a, b) => (b.amount > a.amount ? 1 : b.amount < a.amount ? -1 : 0));

  // Liquidity series sorted asc by date
  const sortedDates = Array.from(dailyFlow.keys()).sort();
  let runningNet = B0;
  const liquiditySeries = sortedDates.map((date) => {
    const item = dailyFlow.get(date)!;
    runningNet = runningNet + item.inflow - item.outflow;
    return {
      date,
      inflow: item.inflow,
      outflow: item.outflow,
      net: runningNet,
    };
  });

  return {
    range,
    profitBasis: basis,
    totalReceipts,
    sharedExpenses,
    personalExpTotal,
    totalExpensesAll: sharedExpenses + personalExpTotal,
    totalWages,
    unpaidWages,
    totalCashPayouts,
    staffAssistance,
    masterBonus,
    masterPenalty,
    profit,
    unallocated,
    totalWorkFinal,
    masters: masterResults,
    staff: staffResults,
    negativeMasters,
    errors,
    categoryTotals,
    liquiditySeries,
    todayExpenses,
  };
}

export interface HealthRuleResult {
  id: string;
  number: number;
  title: string;
  severity: "ok" | "warn" | "error";
  message: string;
  details: string[];
  targetNav: string;
  canCleanOrphans?: boolean;
  orphanCount?: number;
}

export interface SanityCheckReport {
  totalChecks: number;
  warnCount: number;
  errorCount: number;
  rules: HealthRuleResult[];
}

export function sanityCheck(
  agg: ProjectAggregate,
  computed?: ComputeResult
): SanityCheckReport {
  const R = computed ?? compute(agg);
  const nonDeletedUsers = new Map<string, DomainUser>();
  for (const u of agg.users) {
    if (u.deletedAt == null) {
      nonDeletedUsers.set(u.id, u);
    }
  }

  const rules: HealthRuleResult[] = [];

  // Rule 1: >= 1 active Master (err)
  const activeMasters = Array.from(nonDeletedUsers.values()).filter(
    (u) => u.type === "master" && u.active
  );
  rules.push({
    id: "active_master",
    number: 1,
    title: "وجود حداقل یک اوستای فعال",
    severity: activeMasters.length >= 1 ? "ok" : "error",
    message:
      activeMasters.length >= 1
        ? "سالم است"
        : "هیچ اوستای فعالی تعریف نشده است؛ سود کارگاه قابل توزیع نیست.",
    details:
      activeMasters.length >= 1
        ? [`${toFaDigits(activeMasters.length)} اوستای فعال در پروژه حضور دارد.`]
        : [],
    targetNav: "users",
  });

  // Rule 2: Wage rate exists for non-master with attendance (err)
  const usersWithWages = new Set(agg.wages.map((w) => w.userId));
  const staffMissingWage = new Set<string>();
  for (const att of agg.attendance) {
    const u = nonDeletedUsers.get(att.userId);
    if (u && u.type !== "master" && !usersWithWages.has(u.id)) {
      staffMissingWage.add(u.name);
    }
  }
  rules.push({
    id: "staff_wage_exists",
    number: 2,
    title: "ثبت نرخ دستمزد برای شاگردان دارای کارکرد",
    severity: staffMissingWage.size === 0 ? "ok" : "error",
    message:
      staffMissingWage.size === 0
        ? "سالم است"
        : `برای ${toFaDigits(
            staffMissingWage.size
          )} شاگرد/پرسنل دارای کارکرد، نرخ دستمزد ثبت نشده است.`,
    details: Array.from(staffMissingWage).map(
      (n) => `نرخ دستمزد روزانه برای «${n}» تعریف نشده است.`
    ),
    targetNav: "wages",
  });

  // Rule 3: Attendance hours < 0, > 24, or invalid kind (err)
  const invalidAttDetails: string[] = [];
  for (const att of agg.attendance) {
    const f = attFraction(att.kind, att.halfHours, Rational.ONE);
    if (f === null || !isValidGregIso(att.date)) {
      const uName = nonDeletedUsers.get(att.userId)?.name ?? att.userId;
      invalidAttDetails.push(
        `کارکرد نامعتبر برای «${uName}» در تاریخ ${formatJalaliDisplay(att.date)}`
      );
    }
  }
  rules.push({
    id: "valid_attendance",
    number: 3,
    title: "اعتبار مقادیر حضور و ساعات کارکرد",
    severity: invalidAttDetails.length === 0 ? "ok" : "error",
    message:
      invalidAttDetails.length === 0
        ? "سالم است"
        : `${toFaDigits(invalidAttDetails.length)} رکورد حضور نامعتبر یافت شد.`,
    details: invalidAttDetails.slice(0, 10),
    targetNav: "attendance",
  });

  // Rule 4: Attendance for inactive user (warn)
  const inactiveUsersWithAtt = new Set<string>();
  for (const att of agg.attendance) {
    const u = nonDeletedUsers.get(att.userId);
    if (u && !u.active) {
      inactiveUsersWithAtt.add(u.name);
    }
  }
  rules.push({
    id: "inactive_user_att",
    number: 4,
    title: "کارکرد برای کاربران غیرفعال",
    severity: inactiveUsersWithAtt.size === 0 ? "ok" : "warn",
    message:
      inactiveUsersWithAtt.size === 0
        ? "سالم است"
        : `برای ${toFaDigits(
            inactiveUsersWithAtt.size
          )} کاربر غیرفعال سابقه حضور ثبت شده است.`,
    details: Array.from(inactiveUsersWithAtt).map(
      (n) => `سوابق قبلی «${n}» همچنان در محاسبات لحاظ می‌شود.`
    ),
    targetNav: "users",
  });

  // Rule 5: Orphan records (Att, Wage, Pay, Adj, Trf, Exp with missing/deleted user) + cleanOrphans (warn)
  let orphanCount = 0;
  const orphanDetails: string[] = [];
  for (const att of agg.attendance) {
    if (!nonDeletedUsers.has(att.userId)) {
      orphanCount++;
    }
  }
  for (const w of agg.wages) {
    if (!nonDeletedUsers.has(w.userId)) {
      orphanCount++;
    }
  }
  for (const p of agg.payouts) {
    if (p.voidedAt == null && !nonDeletedUsers.has(p.userId)) {
      orphanCount++;
    }
  }
  for (const adj of agg.adjustments) {
    if (adj.voidedAt == null && !nonDeletedUsers.has(adj.userId)) {
      orphanCount++;
    }
  }
  for (const trf of agg.transfers) {
    if (trf.voidedAt != null) continue;
    if (
      (trf.fromId && !nonDeletedUsers.has(trf.fromId)) ||
      (trf.toId && !nonDeletedUsers.has(trf.toId))
    ) {
      orphanCount++;
    }
  }
  for (const exp of agg.expenses) {
    if (exp.voidedAt != null) continue;
    if (exp.payerId && exp.payerId !== "shared" && !nonDeletedUsers.has(exp.payerId)) {
      orphanCount++;
    }
  }
  if (orphanCount > 0) {
    orphanDetails.push(
      `تعداد ${toFaDigits(
        orphanCount
      )} رکورد به کاربران حذف‌شده اشاره می‌کنند و با دکمه «پاکسازی» قابل اصلاح هستند.`
    );
  }
  rules.push({
    id: "orphan_records",
    number: 5,
    title: "رکوردهای یتیم و بدون کاربر معتبر",
    severity: orphanCount === 0 ? "ok" : "warn",
    message:
      orphanCount === 0
        ? "سالم است"
        : `${toFaDigits(orphanCount)} رکورد یتیم شناسایی شد.`,
    details: orphanDetails,
    targetNav: "health",
    canCleanOrphans: orphanCount > 0,
    orphanCount,
  });

  // Rule 6: Uncategorized expenses (warn)
  const validCatIds = new Set(agg.categories.map((c) => c.id));
  const uncategorizedCount = agg.expenses.filter(
    (e) =>
      e.voidedAt == null &&
      e.active &&
      (!e.categoryId || !validCatIds.has(e.categoryId))
  ).length;
  rules.push({
    id: "uncategorized_expenses",
    number: 6,
    title: "دسته‌بندی هزینه‌ها",
    severity: uncategorizedCount === 0 ? "ok" : "warn",
    message:
      uncategorizedCount === 0
        ? "سالم است"
        : `${toFaDigits(uncategorizedCount)} هزینه بدون دسته‌بندی ثبت شده است.`,
    details:
      uncategorizedCount > 0
        ? ["افزودن دسته به هزینه‌ها دقت نمودارها و گزارش جامع را بالا می‌برد."]
        : [],
    targetNav: "expenses",
  });

  // Rule 7: Negative/empty amount or invalid date in Exp/Rec/Pay/Trf/Adj (err)
  const invalidTxDetails: string[] = [];
  for (const e of agg.expenses) {
    if (e.voidedAt != null) continue;
    if (BigInt(e.amount || "0") <= B0 || !isValidGregIso(e.date)) {
      invalidTxDetails.push(`هزینه نامعتبر: «${e.description || e.id}»`);
    }
  }
  for (const r of agg.receipts) {
    if (r.voidedAt != null) continue;
    if (
      BigInt(r.amount || "0") <= B0 ||
      !isValidGregIso(r.dateFrom) ||
      !isValidGregIso(r.dateTo) ||
      r.dateFrom > r.dateTo
    ) {
      invalidTxDetails.push(`واریزی نامعتبر یا بازه معکوس: «${r.description || r.id}»`);
    }
  }
  for (const p of agg.payouts) {
    if (p.voidedAt != null) continue;
    if (BigInt(p.amount || "0") <= B0 || !isValidGregIso(p.date)) {
      invalidTxDetails.push(`پرداختی نامعتبر: «${p.description || p.id}»`);
    }
  }
  rules.push({
    id: "valid_tx_amounts_dates",
    number: 7,
    title: "اعتبار مبالغ و تاریخ‌های تراکنش‌ها",
    severity: invalidTxDetails.length === 0 ? "ok" : "error",
    message:
      invalidTxDetails.length === 0
        ? "سالم است"
        : `${toFaDigits(invalidTxDetails.length)} تراکنش دارای مبلغ یا تاریخ نامعتبر است.`,
    details: invalidTxDetails.slice(0, 10),
    targetNav: "expenses",
  });

  // Rule 8: Apprentice overpayment check (warn)
  const overpaidStaff = R.staff.filter((s) => s.debt < B0);
  rules.push({
    id: "staff_overpayment",
    number: 8,
    title: "کنترل اضافه‌پرداخت به شاگردان",
    severity: overpaidStaff.length === 0 ? "ok" : "warn",
    message:
      overpaidStaff.length === 0
        ? "سالم است"
        : `${toFaDigits(overpaidStaff.length)} نفر دریافتی بیش از دستمزد استحقاقی دارند.`,
    details: overpaidStaff.map(
      (s) => `«${s.user.name}» مبلغ بیشتری نسبت به کارکرد ثبت‌شده دریافت کرده است.`
    ),
    targetNav: "payouts",
  });

  // Rule 9: Payout recorded to Master (err)
  const masterPayouts = agg.payouts.filter((p) => {
    if (p.voidedAt != null || !p.active) return false;
    const u = nonDeletedUsers.get(p.userId);
    return u?.type === "master";
  });
  rules.push({
    id: "no_master_payout",
    number: 9,
    title: "عدم ثبت پرداختی شاگرد برای اوستا",
    severity: masterPayouts.length === 0 ? "ok" : "error",
    message:
      masterPayouts.length === 0
        ? "سالم است"
        : `${toFaDigits(
            masterPayouts.length
          )} پرداختی به نام اوستا ثبت شده و محاسبه نشد.`,
    details:
      masterPayouts.length > 0
        ? ["برای اوستا از بخش «پیش‌برداشت از صندوق» یا «انتقال بین اوستاها» استفاده کنید."]
        : [],
    targetNav: "payouts",
  });

  // Rule 10: Negative Master Balance / Unallocated Profit (warn)
  const negCount = R.negativeMasters.length;
  rules.push({
    id: "negative_master_balance",
    number: 10,
    title: "تراز نهایی اوستاها",
    severity: negCount === 0 ? "ok" : "warn",
    message:
      negCount === 0
        ? "سالم است"
        : `${toFaDigits(negCount)} اوستا دارای مانده نهایی منفی هستند.`,
    details: R.negativeMasters.map(
      (m) => `مانده نهایی «${m.user.name}» منفی است؛ از جادوگر تسویه اقدام کنید.`
    ),
    targetNav: "settlement",
  });

  const warnCount = rules.filter((r) => r.severity === "warn").length;
  const errorCount = rules.filter((r) => r.severity === "error").length;

  return {
    totalChecks: rules.length,
    warnCount,
    errorCount,
    rules,
  };
}

/**
 * Builds a realistic Iranian construction workshop Sample Project (buildSampleProject)
 * or Practice Sandbox Project (isSandbox = true).
 */
export function buildSampleProjectAggregate(options?: {
  projectId?: string;
  name?: string;
  isSandbox?: boolean;
  anchorDateIso?: string;
}): ProjectAggregate {
  const now = Date.now();
  const pid = options?.projectId ?? (options?.isSandbox ? "prj_sandbox" : "prj_sample");
  const anchor = options?.anchorDateIso ?? todayGregIso();
  const d0 = addDaysGregIso(anchor, -6);
  const d1 = addDaysGregIso(anchor, -5);
  const d2 = addDaysGregIso(anchor, -4);
  const d3 = addDaysGregIso(anchor, -3);
  const d4 = addDaysGregIso(anchor, -2);
  const d5 = addDaysGregIso(anchor, -1);
  const d6 = anchor;

  const project: DomainProject = {
    id: pid,
    name:
      options?.name ??
      (options?.isSandbox
        ? "کارگاه آموزشی (محیط تمرینی)"
        : "پروژه نمونه — بازسازی ساختمان نیاوران"),
    createdAt: now,
    isSandbox: Boolean(options?.isSandbox),
    rangeFrom: "",
    rangeTo: "",
    theme: "system",
    overtimeFactor: "1.25",
    absentPenalty: "0.5",
    profitBasis: "cash",
    locked: false,
    enableAttachments: true,
  };

  const categories: DomainCategory[] = DEFAULT_CATEGORIES.map((name, idx) => ({
    projectId: pid,
    id: `cat_${idx + 1}`,
    name,
  }));

  const users: DomainUser[] = [
    {
      projectId: pid,
      id: "usr_reza",
      name: "اوستا رضا کریمی",
      role: "اوستا کاشی‌کار",
      type: "master",
      workFactor: "1.2",
      active: true,
      main: true,
      createdAt: now - 5000,
      deletedAt: null,
    },
    {
      projectId: pid,
      id: "usr_hassan",
      name: "اوستا حسن محمدی",
      role: "اوستا بنا",
      type: "master",
      workFactor: "1",
      active: true,
      main: false,
      createdAt: now - 4000,
      deletedAt: null,
    },
    {
      projectId: pid,
      id: "usr_ali",
      name: "علی رضایی",
      role: "شاگرد اول",
      type: "apprentice",
      workFactor: "1",
      active: true,
      main: false,
      createdAt: now - 3000,
      deletedAt: null,
    },
    {
      projectId: pid,
      id: "usr_mehdi",
      name: "مهدی حسینی",
      role: "کارگر ساده",
      type: "apprentice",
      workFactor: "1",
      active: true,
      main: false,
      createdAt: now - 2000,
      deletedAt: null,
    },
  ];

  const wages: DomainWage[] = [
    {
      projectId: pid,
      id: "wg_ali_1",
      userId: "usr_ali",
      rate: "1200000",
      effectiveDate: d0,
    },
    {
      projectId: pid,
      id: "wg_ali_2",
      userId: "usr_ali",
      rate: "1350000",
      effectiveDate: d4,
    },
    {
      projectId: pid,
      id: "wg_mehdi_1",
      userId: "usr_mehdi",
      rate: "950000",
      effectiveDate: d0,
    },
  ];

  const attendance: DomainAttendance[] = [
    // Day 0..5 realistic workshop schedule
    { projectId: pid, date: d0, userId: "usr_reza", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d0, userId: "usr_hassan", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d0, userId: "usr_ali", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d0, userId: "usr_mehdi", kind: "FULL", halfHours: 16 },

    { projectId: pid, date: d1, userId: "usr_reza", kind: "HOURS", halfHours: 20 }, // 10h (2h OT)
    { projectId: pid, date: d1, userId: "usr_hassan", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d1, userId: "usr_ali", kind: "HOURS", halfHours: 20 }, // 10h
    { projectId: pid, date: d1, userId: "usr_mehdi", kind: "HALF", halfHours: 8 },

    { projectId: pid, date: d2, userId: "usr_reza", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d2, userId: "usr_hassan", kind: "HALF", halfHours: 8 },
    { projectId: pid, date: d2, userId: "usr_ali", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d2, userId: "usr_mehdi", kind: "ABSENT", halfHours: 0 },

    { projectId: pid, date: d3, userId: "usr_reza", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d3, userId: "usr_hassan", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d3, userId: "usr_ali", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d3, userId: "usr_mehdi", kind: "FULL", halfHours: 16 },

    { projectId: pid, date: d4, userId: "usr_reza", kind: "HOURS", halfHours: 22 }, // 11h
    { projectId: pid, date: d4, userId: "usr_hassan", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d4, userId: "usr_ali", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d4, userId: "usr_mehdi", kind: "FULL", halfHours: 16 },

    { projectId: pid, date: d5, userId: "usr_reza", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d5, userId: "usr_hassan", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d5, userId: "usr_ali", kind: "HALF", halfHours: 8 },
    { projectId: pid, date: d5, userId: "usr_mehdi", kind: "FULL", halfHours: 16 },

    { projectId: pid, date: d6, userId: "usr_reza", kind: "FULL", halfHours: 16 },
    { projectId: pid, date: d6, userId: "usr_ali", kind: "FULL", halfHours: 16 },
  ];

  const receipts: DomainReceipt[] = [
    {
      projectId: pid,
      id: "rec_1",
      dateFrom: d0,
      dateTo: d3,
      amount: "45000000",
      description: "قسط اول علی‌الحساب کارفرما (جناب مهندس راد)",
      active: true,
      createdAt: now - 3500,
      updatedAt: now - 3500,
      voidedAt: null,
    },
    {
      projectId: pid,
      id: "rec_2",
      dateFrom: d4,
      dateTo: d6,
      amount: "38000000",
      description: "واریزی مرحله دوم بابت کاشی‌کاری و زیرسازی",
      active: true,
      createdAt: now - 1500,
      updatedAt: now - 1500,
      voidedAt: null,
    },
  ];

  const expenses: DomainExpense[] = [
    {
      projectId: pid,
      id: "exp_1",
      date: d0,
      description: "خرید ۴۰ کیسه چسب کاشی و پودر بندکشی",
      categoryId: "cat_1",
      payerId: "shared",
      amount: "9800000",
      active: true,
      createdAt: now - 3400,
      updatedAt: now - 3400,
      voidedAt: null,
    },
    {
      projectId: pid,
      id: "exp_2",
      date: d1,
      description: "کرایه وانت حمل مصالح و نخاله",
      categoryId: "cat_2",
      payerId: "usr_reza",
      amount: "2400000",
      active: true,
      createdAt: now - 3200,
      updatedAt: now - 3200,
      voidedAt: null,
    },
    {
      projectId: pid,
      id: "exp_3",
      date: d3,
      description: "خرید صفحه فرز الماسه و تراز لیزری کمکی",
      categoryId: "cat_3",
      payerId: "shared",
      amount: "3650000",
      active: true,
      createdAt: now - 2500,
      updatedAt: now - 2500,
      voidedAt: null,
    },
    {
      projectId: pid,
      id: "exp_4",
      date: d5,
      description: "صبحانه و ناهار کارگاه (هفتگی)",
      categoryId: "cat_4",
      payerId: "usr_hassan",
      amount: "1950000",
      active: true,
      createdAt: now - 1200,
      updatedAt: now - 1200,
      voidedAt: null,
    },
  ];

  const payouts: DomainPayout[] = [
    {
      projectId: pid,
      id: "pay_1",
      date: d3,
      userId: "usr_ali",
      amount: "4500000",
      description: "پرداخت علی‌الحساب هفتگی علی",
      active: true,
      createdAt: now - 2000,
      updatedAt: now - 2000,
      voidedAt: null,
    },
    {
      projectId: pid,
      id: "pay_2",
      date: d4,
      userId: "usr_mehdi",
      amount: "3000000",
      description: "کارت‌به‌کارت دستمزد مهدی",
      active: true,
      createdAt: now - 1800,
      updatedAt: now - 1800,
      voidedAt: null,
    },
  ];

  const transfers: DomainTransfer[] = [
    {
      projectId: pid,
      id: "trf_1",
      date: d2,
      fromId: null,
      toId: "usr_hassan",
      amount: "8000000",
      description: "پیش‌برداشت اوستا حسن از صندوق کارگاه",
      kind: "advance",
      active: true,
      createdAt: now - 2200,
      updatedAt: now - 2200,
      voidedAt: null,
    },
  ];

  const adjustments: DomainAdjustment[] = [
    {
      projectId: pid,
      id: "adj_1",
      date: d4,
      userId: "usr_ali",
      kind: "bonus",
      amount: "500000",
      description: "پاداش دقت و سرعت در بندکشی",
      active: true,
      createdAt: now - 1600,
      updatedAt: now - 1600,
      voidedAt: null,
    },
    {
      projectId: pid,
      id: "adj_2",
      date: d2,
      userId: "usr_mehdi",
      kind: "assistance",
      amount: "700000",
      description: "مساعده نقدی بین‌هفته‌ای",
      active: true,
      createdAt: now - 2100,
      updatedAt: now - 2100,
      voidedAt: null,
    },
  ];

  return {
    project,
    users,
    wages,
    attendance,
    categories,
    expenses,
    receipts,
    payouts,
    transfers,
    adjustments,
    auditLog: [
      {
        id: `aud_init_${pid}`,
        projectId: pid,
        entity: "project",
        entityId: pid,
        action: "CREATE",
        beforeJson: null,
        afterJson: JSON.stringify({ name: project.name }),
        at: now - 5000,
      },
    ],
    attachments: [],
  };
}

export function buildEmptyProjectAggregate(
  projectId: string,
  name: string,
  isSandbox = false
): ProjectAggregate {
  const now = Date.now();
  return {
    project: {
      id: projectId,
      name: name.trim() || "پروژه جدید",
      createdAt: now,
      isSandbox,
      rangeFrom: "",
      rangeTo: "",
      theme: "system",
      overtimeFactor: "1",
      absentPenalty: "0.5",
      profitBasis: "cash",
      locked: false,
      enableAttachments: true,
    },
    users: [
      {
        projectId,
        id: "usr_main_master",
        name: "اوستای اصلی",
        role: "اوستا",
        type: "master",
        workFactor: "1",
        active: true,
        main: true,
        createdAt: now,
        deletedAt: null,
      },
    ],
    categories: DEFAULT_CATEGORIES.map((cName, idx) => ({
      projectId,
      id: `cat_${idx + 1}`,
      name: cName,
    })),
    wages: [],
    attendance: [],
    expenses: [],
    receipts: [],
    payouts: [],
    transfers: [],
    adjustments: [],
    auditLog: [
      {
        id: `aud_init_${projectId}`,
        projectId,
        entity: "project",
        entityId: projectId,
        action: "CREATE",
        beforeJson: null,
        afterJson: JSON.stringify({ name }),
        at: now,
      },
    ],
    attachments: [],
  };
}

export interface BackupImportValidationResult {
  valid: boolean;
  errors: string[];
  projects: ProjectAggregate[];
}

function normalizeLegacyAmount(raw: unknown): string {
  if (typeof raw === "bigint") return raw.toString();
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return "0";
    // Legacy Room v1 REAL -> Long via roundJs
    const r = Rational.fromDecimalString(String(raw), Rational.ZERO).roundJs();
    return r > MAX_MONEY ? MAX_MONEY.toString() : r.toString();
  }
  if (typeof raw === "string") {
    const asRat = Rational.fromDecimalString(raw, Rational.ZERO).roundJs();
    if (asRat !== B0) {
      return asRat > MAX_MONEY ? MAX_MONEY.toString() : asRat.toString();
    }
    return parseMoney(raw).amount.toString();
  }
  return "0";
}

function normalizeLegacyAttendance(
  projectId: string,
  rec: Record<string, unknown>
): DomainAttendance | null {
  const date = normalizeToGregIso(String(rec.date ?? ""));
  const userId = String(rec.userId ?? "").trim();
  if (!date || !userId) return null;

  if (typeof rec.kind === "string" && ["FULL", "HALF", "ABSENT", "HOURS"].includes(rec.kind)) {
    return {
      projectId,
      date,
      userId,
      kind: rec.kind as DomainAttendance["kind"],
      halfHours: Number(rec.halfHours ?? 0),
    };
  }

  // Legacy valueJson migration: 1 -> FULL, 0.5 -> HALF, 0 -> ABSENT, { hours: h } -> HOURS(h*2)
  let val: unknown = rec.value ?? rec.valueJson;
  if (typeof val === "string") {
    try {
      val = JSON.parse(val);
    } catch {
      // plain string
    }
  }
  if (val === 1 || val === "1" || val === "FULL") {
    return { projectId, date, userId, kind: "FULL", halfHours: 16 };
  }
  if (val === 0.5 || val === "0.5" || val === "HALF") {
    return { projectId, date, userId, kind: "HALF", halfHours: 8 };
  }
  if (val === 0 || val === "0" || val === "ABSENT") {
    return { projectId, date, userId, kind: "ABSENT", halfHours: 0 };
  }
  if (val && typeof val === "object" && "hours" in (val as Record<string, unknown>)) {
    const hRat = Rational.fromDecimalString(
      String((val as Record<string, unknown>).hours ?? "8"),
      Rational.fromInt(8)
    );
    const hh = Number(hRat.mulInt(B2).roundJs());
    return { projectId, date, userId, kind: "HOURS", halfHours: hh };
  }
  return null;
}

/**
 * Normalizes & validates both Format v2 backups and Legacy Stayar v1 JSON backups
 * (Jalali YYYY/MM/DD dates -> Greg ISO, REAL floats -> exact Long via roundJs, valueJson -> kind+halfHours).
 */
export function normalizeAndValidateBackupPayload(
  payload: unknown
): BackupImportValidationResult {
  const errors: string[] = [];
  if (!payload || typeof payload !== "object") {
    return {
      valid: false,
      errors: ["ساختار فایل پشتیبان نامعتبر است (JSON غیرمعتبر)."],
      projects: [],
    };
  }

  const root = payload as Record<string, unknown>;
  let rawProjects: unknown[] = [];

  if (Array.isArray(root.projects)) {
    rawProjects = root.projects;
  } else if (root.project && typeof root.project === "object") {
    rawProjects = [root];
  } else if (typeof root.id === "string" && Array.isArray(root.users)) {
    rawProjects = [root];
  } else {
    return {
      valid: false,
      errors: ["هیچ پروژه‌ای در فایل پشتیبان یافت نشد."],
      projects: [],
    };
  }

  if (rawProjects.length === 0 || rawProjects.length > 100) {
    return {
      valid: false,
      errors: [`تعداد پروژه‌ها (${toFaDigits(rawProjects.length)}) خارج از محدوده مجاز (۱ تا ۱۰۰) است.`],
      projects: [],
    };
  }

  const normalized: ProjectAggregate[] = [];
  const now = Date.now();

  rawProjects.forEach((rawItem, pIdx) => {
    const item = rawItem as Record<string, unknown>;
    const pObj = (item.project && typeof item.project === "object"
      ? item.project
      : item) as Record<string, unknown>;
    const pid = String(pObj.id ?? `prj_imp_${pIdx + 1}`).trim();
    if (!isValidEntityId(pid)) {
      errors.push(`پروژه #${toFaDigits(pIdx + 1)}: شناسه «${pid}» نامعتبر است.`);
      return;
    }

    const nameRaw = String(pObj.name ?? "پروژه بازیابی‌شده").trim();
    const legacySandboxPrefix = nameRaw.startsWith("__sandbox__");
    const cleanName = legacySandboxPrefix
      ? nameRaw.replace(/^__sandbox__/, "").trim() || "محیط تمرینی"
      : nameRaw;

    const settings = (pObj.settings && typeof pObj.settings === "object"
      ? pObj.settings
      : pObj) as Record<string, unknown>;

    const project: DomainProject = {
      id: pid,
      name: cleanName.slice(0, 100),
      createdAt: Number(pObj.createdAt ?? now),
      isSandbox: Boolean(pObj.isSandbox ?? legacySandboxPrefix),
      rangeFrom: normalizeToGregIso(String(settings.rangeFrom ?? "")),
      rangeTo: normalizeToGregIso(String(settings.rangeTo ?? "")),
      theme: ["system", "light", "dark"].includes(String(settings.theme))
        ? (String(settings.theme) as DomainProject["theme"])
        : "system",
      overtimeFactor: Rational.fromDecimalString(
        String(settings.overtimeFactor ?? "1"),
        Rational.ONE
      ).toDecimalString(4),
      absentPenalty: Rational.fromDecimalString(
        String(settings.absentPenalty ?? "0.5"),
        Rational.HALF
      ).toDecimalString(4),
      profitBasis:
        settings.profitBasis === "commitment" ? "commitment" : "cash",
      locked: Boolean(settings.locked ?? false),
      enableAttachments: Boolean(settings.enableAttachments ?? true),
    };

    const rawUsers = Array.isArray(item.users) ? item.users : [];
    const users: DomainUser[] = rawUsers.map((uRaw, uIdx) => {
      const u = uRaw as Record<string, unknown>;
      const uid = String(u.id ?? `usr_${uIdx + 1}`).trim();
      if (!isValidEntityId(uid)) {
        errors.push(`پروژه «${cleanName}» کاربر #${toFaDigits(uIdx + 1)}: شناسه نامعتبر.`);
      }
      return {
        projectId: pid,
        id: uid,
        name: String(u.name ?? "کاربر").slice(0, 60),
        role: String(u.role ?? "").slice(0, 40),
        type: ["master", "apprentice", "custom"].includes(String(u.type))
          ? (String(u.type) as DomainUser["type"])
          : "apprentice",
        workFactor: Rational.fromDecimalString(
          String(u.workFactor ?? "1"),
          Rational.ONE
        ).toDecimalString(4),
        active: u.active !== false && u.active !== 0,
        main: Boolean(u.main),
        createdAt: Number(u.createdAt ?? now),
        deletedAt: u.deletedAt != null ? Number(u.deletedAt) : null,
      };
    });

    const rawCategories = Array.isArray(item.categories) ? item.categories : [];
    const categories: DomainCategory[] =
      rawCategories.length > 0
        ? rawCategories.map((cRaw, cIdx) => {
            const c = cRaw as Record<string, unknown>;
            return {
              projectId: pid,
              id: String(c.id ?? `cat_${cIdx + 1}`).trim(),
              name: String(c.name ?? "متفرقه").slice(0, 60),
            };
          })
        : DEFAULT_CATEGORIES.map((cName, idx) => ({
            projectId: pid,
            id: `cat_${idx + 1}`,
            name: cName,
          }));

    const rawWages = Array.isArray(item.wages) ? item.wages : [];
    const wages: DomainWage[] = rawWages.map((wRaw, wIdx) => {
      const w = wRaw as Record<string, unknown>;
      const eff = normalizeToGregIso(String(w.effectiveDate ?? ""));
      if (!eff) {
        errors.push(`پروژه «${cleanName}» دستمزد #${toFaDigits(wIdx + 1)}: تاریخ نامعتبر.`);
      }
      return {
        projectId: pid,
        id: String(w.id ?? `wg_${wIdx + 1}`).trim(),
        userId: String(w.userId ?? "").trim(),
        rate: normalizeLegacyAmount(w.rate),
        effectiveDate: eff || todayGregIso(),
      };
    });

    const rawAtt = Array.isArray(item.attendance) ? item.attendance : [];
    const attendance: DomainAttendance[] = [];
    rawAtt.forEach((aRaw, aIdx) => {
      const norm = normalizeLegacyAttendance(
        pid,
        aRaw as Record<string, unknown>
      );
      if (!norm) {
        errors.push(`پروژه «${cleanName}» حضور #${toFaDigits(aIdx + 1)}: مقدار یا تاریخ نامعتبر.`);
      } else {
        attendance.push(norm);
      }
    });

    const rawExp = Array.isArray(item.expenses) ? item.expenses : [];
    const expenses: DomainExpense[] = rawExp.map((eRaw, eIdx) => {
      const e = eRaw as Record<string, unknown>;
      const dt = normalizeToGregIso(String(e.date ?? ""));
      if (!dt) {
        errors.push(`پروژه «${cleanName}» هزینه #${toFaDigits(eIdx + 1)}: تاریخ نامعتبر.`);
      }
      return {
        projectId: pid,
        id: String(e.id ?? `exp_${eIdx + 1}`).trim(),
        date: dt || todayGregIso(),
        description: String(e.description ?? "").slice(0, 200),
        categoryId: e.categoryId ? String(e.categoryId) : null,
        payerId: String(e.payerId ?? "shared"),
        amount: normalizeLegacyAmount(e.amount),
        active: e.active !== false && e.active !== 0,
        createdAt: Number(e.createdAt ?? now),
        updatedAt: Number(e.updatedAt ?? now),
        voidedAt: e.voidedAt != null ? Number(e.voidedAt) : null,
      };
    });

    const rawRec = Array.isArray(item.receipts) ? item.receipts : [];
    const receipts: DomainReceipt[] = rawRec.map((rRaw, rIdx) => {
      const r = rRaw as Record<string, unknown>;
      const df = normalizeToGregIso(String(r.dateFrom ?? r.date ?? ""));
      const dt = normalizeToGregIso(String(r.dateTo ?? r.dateFrom ?? r.date ?? ""));
      if (!df || !dt) {
        errors.push(`پروژه «${cleanName}» واریزی #${toFaDigits(rIdx + 1)}: تاریخ نامعتبر.`);
      }
      return {
        projectId: pid,
        id: String(r.id ?? `rec_${rIdx + 1}`).trim(),
        dateFrom: df || todayGregIso(),
        dateTo: dt || df || todayGregIso(),
        amount: normalizeLegacyAmount(r.amount),
        description: String(r.description ?? "").slice(0, 200),
        active: r.active !== false && r.active !== 0,
        createdAt: Number(r.createdAt ?? now),
        updatedAt: Number(r.updatedAt ?? now),
        voidedAt: r.voidedAt != null ? Number(r.voidedAt) : null,
      };
    });

    const rawPay = Array.isArray(item.payouts) ? item.payouts : [];
    const payouts: DomainPayout[] = rawPay.map((pRaw, payIdx) => {
      const p = pRaw as Record<string, unknown>;
      const dt = normalizeToGregIso(String(p.date ?? ""));
      if (!dt) {
        errors.push(`پروژه «${cleanName}» پرداختی #${toFaDigits(payIdx + 1)}: تاریخ نامعتبر.`);
      }
      return {
        projectId: pid,
        id: String(p.id ?? `pay_${payIdx + 1}`).trim(),
        date: dt || todayGregIso(),
        userId: String(p.userId ?? "").trim(),
        amount: normalizeLegacyAmount(p.amount),
        description: String(p.description ?? "").slice(0, 200),
        active: p.active !== false && p.active !== 0,
        createdAt: Number(p.createdAt ?? now),
        updatedAt: Number(p.updatedAt ?? now),
        voidedAt: p.voidedAt != null ? Number(p.voidedAt) : null,
      };
    });

    const rawTrf = Array.isArray(item.transfers) ? item.transfers : [];
    const transfers: DomainTransfer[] = rawTrf.map((tRaw, tIdx) => {
      const t = tRaw as Record<string, unknown>;
      const dt = normalizeToGregIso(String(t.date ?? ""));
      return {
        projectId: pid,
        id: String(t.id ?? `trf_${tIdx + 1}`).trim(),
        date: dt || todayGregIso(),
        fromId: t.fromId ? String(t.fromId) : null,
        toId: t.toId ? String(t.toId) : null,
        amount: normalizeLegacyAmount(t.amount),
        description: String(t.description ?? "").slice(0, 200),
        kind: t.kind === "advance" ? "advance" : "peer",
        active: t.active !== false && t.active !== 0,
        createdAt: Number(t.createdAt ?? now),
        updatedAt: Number(t.updatedAt ?? now),
        voidedAt: t.voidedAt != null ? Number(t.voidedAt) : null,
      };
    });

    const rawAdj = Array.isArray(item.adjustments) ? item.adjustments : [];
    const adjustments: DomainAdjustment[] = rawAdj.map((adjRaw, adjIdx) => {
      const adj = adjRaw as Record<string, unknown>;
      const dt = normalizeToGregIso(String(adj.date ?? ""));
      const k = String(adj.kind ?? "bonus");
      return {
        projectId: pid,
        id: String(adj.id ?? `adj_${adjIdx + 1}`).trim(),
        date: dt || todayGregIso(),
        userId: String(adj.userId ?? "").trim(),
        kind: ["bonus", "penalty", "assistance", "settle"].includes(k)
          ? (k as DomainAdjustment["kind"])
          : "bonus",
        amount: normalizeLegacyAmount(adj.amount),
        description: String(adj.description ?? "").slice(0, 200),
        active: adj.active !== false && adj.active !== 0,
        createdAt: Number(adj.createdAt ?? now),
        updatedAt: Number(adj.updatedAt ?? now),
        voidedAt: adj.voidedAt != null ? Number(adj.voidedAt) : null,
      };
    });

    normalized.push({
      project,
      users,
      wages,
      attendance,
      categories,
      expenses,
      receipts,
      payouts,
      transfers,
      adjustments,
      auditLog: Array.isArray(item.auditLog)
        ? (item.auditLog as ProjectAggregate["auditLog"])
        : [],
      attachments: [],
    });
  });

  return {
    valid: errors.length === 0 && normalized.length > 0,
    errors,
    projects: normalized,
  };
}
