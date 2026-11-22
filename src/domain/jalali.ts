// Pure Integer Jalali <-> Gregorian Calendar Engine (j2d, d2j, g2d, d2g, jalCal)
// Matches Kazimierz M. Borkowski / legacy Stayar index.html bit-for-bit across leap boundaries (1399, 1403, 30 Esfand).

import { toEnDigits, toFaDigits } from "./math";

const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
] as const;

export const JALALI_MONTH_NAMES = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

// Persian week starts Saturday (شنبه = 0 .. جمعه = 6)
export const JALALI_WEEKDAYS_SHORT = [
  "ش",
  "ی",
  "د",
  "س",
  "چ",
  "پ",
  "ج",
] as const;

export const JALALI_WEEKDAYS_FULL = [
  "شنبه",
  "یکشنبه",
  "دوشنبه",
  "سه‌شنبه",
  "چهارشنبه",
  "پنجشنبه",
  "جمعه",
] as const;

function div(a: number, b: number): number {
  return Math.trunc(a / b);
}

function mod(a: number, b: number): number {
  return a - Math.trunc(a / b) * b;
}

export interface JalCalResult {
  leap: number; // 0 means leap year (30 Esfand)
  gy: number;
  march: number;
}

export function jalCal(jy: number, withoutLeap = false): JalCalResult {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp: number = BREAKS[0];

  if (jy < jp || jy >= BREAKS[bl - 1]) {
    throw new Error(`Invalid Jalali year: ${jy}`);
  }

  let jump = 0;
  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i];
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;

  leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) {
    leapJ += 1;
  }

  const leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
  const march = 20 + leapJ - leapG;

  if (withoutLeap) {
    return { leap: 0, gy, march };
  }

  if (jump - n < 6) {
    n = n - jump + div(jump + 4, 33) * 33;
  }
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) {
    leap = 4;
  }

  return { leap, gy, march };
}

export function isLeapJalaaliYear(jy: number): boolean {
  return jalCal(jy, false).leap === 0;
}

export function jalaaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isLeapJalaaliYear(jy) ? 30 : 29;
}

export function g2d(gy: number, gm: number, gd: number): number {
  let d =
    div((gy + div(gm - 8, 6) + 100100) * 1461, 4) +
    div(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
  return d;
}

export function d2g(jdn: number): { gy: number; gm: number; gd: number } {
  let j = 4 * jdn + 139361631;
  j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
  const i = div(mod(j, 1461), 4) * 5 + 308;
  const gd = div(mod(i, 153), 5) + 1;
  const gm = mod(div(i, 153), 12) + 1;
  const gy = div(j, 1461) - 100100 + div(8 - gm, 6);
  return { gy, gm, gd };
}

export function j2d(jy: number, jm: number, jd: number): number {
  const r = jalCal(jy, true);
  return (
    g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1
  );
}

export function d2j(jdn: number): { jy: number; jm: number; jd: number } {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy, false);
  const jdn1f = g2d(gy, 3, r.march);
  let k = jdn - jdn1f;
  if (k >= 0) {
    if (k <= 185) {
      const jm = 1 + div(k, 31);
      const jd = mod(k, 31) + 1;
      return { jy, jm, jd };
    } else {
      k -= 186;
    }
  } else {
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  const jm = 7 + div(k, 30);
  const jd = mod(k, 30) + 1;
  return { jy, jm, jd };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function pad4(n: number): string {
  return String(n).padStart(4, "0");
}

export function parseGregIso(
  iso: string | null | undefined
): { gy: number; gm: number; gd: number; jdn: number } | null {
  if (!iso) return null;
  const s = toEnDigits(String(iso)).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const gy = Number(m[1]);
  const gm = Number(m[2]);
  const gd = Number(m[3]);
  if (gy < 1900 || gy > 2200 || gm < 1 || gm > 12 || gd < 1 || gd > 31) {
    return null;
  }
  const jdn = g2d(gy, gm, gd);
  const round = d2g(jdn);
  if (round.gy !== gy || round.gm !== gm || round.gd !== gd) {
    return null;
  }
  return { gy, gm, gd, jdn };
}

export function isValidGregIso(iso: string | null | undefined): boolean {
  return parseGregIso(iso) !== null;
}

export function parseJalaliString(
  jal: string | null | undefined
): { jy: number; jm: number; jd: number; jdn: number } | null {
  if (!jal) return null;
  const s = toEnDigits(String(jal)).trim().replace(/-/g, "/");
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
  if (!m) return null;
  const jy = Number(m[1]);
  const jm = Number(m[2]);
  const jd = Number(m[3]);
  if (jy < 1300 || jy > 1550 || jm < 1 || jm > 12 || jd < 1) {
    return null;
  }
  if (jd > jalaaliMonthLength(jy, jm)) {
    return null;
  }
  const jdn = j2d(jy, jm, jd);
  return { jy, jm, jd, jdn };
}

/**
 * Normalizes either a Gregorian ISO date (YYYY-MM-DD) or legacy Jalali date (YYYY/MM/DD)
 * into canonical Gregorian ISO YYYY-MM-DD for Room/PostgreSQL v2 storage.
 */
export function normalizeToGregIso(raw: string | null | undefined): string {
  if (!raw) return "";
  const en = toEnDigits(String(raw)).trim();
  const asGreg = parseGregIso(en);
  if (asGreg && asGreg.gy >= 1950) {
    return `${pad4(asGreg.gy)}-${pad2(asGreg.gm)}-${pad2(asGreg.gd)}`;
  }
  const asJal = parseJalaliString(en);
  if (asJal) {
    const g = d2g(asJal.jdn);
    return `${pad4(g.gy)}-${pad2(g.gm)}-${pad2(g.gd)}`;
  }
  return "";
}

export function gregIsoToJalaliLatin(iso: string): string {
  const g = parseGregIso(iso);
  if (!g) return "";
  const j = d2j(g.jdn);
  return `${pad4(j.jy)}/${pad2(j.jm)}/${pad2(j.jd)}`;
}

export function formatJalaliDisplay(iso: string | null | undefined): string {
  if (!iso) return "—";
  const lat = gregIsoToJalaliLatin(iso);
  if (!lat) return toFaDigits(iso);
  return toFaDigits(lat);
}

export function formatJalaliVerbose(iso: string | null | undefined): string {
  if (!iso) return "—";
  const g = parseGregIso(iso);
  if (!g) return toFaDigits(iso);
  const j = d2j(g.jdn);
  // JDN mod 7: JDN 0 is Monday -> Saturday is (jdn + 2) mod 7
  const wdIdx = ((g.jdn % 7) + 7 + 2) % 7;
  const wd = JALALI_WEEKDAYS_FULL[wdIdx];
  const monthName = JALALI_MONTH_NAMES[j.jm - 1];
  return `${wd} ${toFaDigits(j.jd)} ${monthName} ${toFaDigits(j.jy)}`;
}

export function jalaliToGregIso(jal: string): string {
  const parsed = parseJalaliString(jal);
  if (!parsed) return "";
  const g = d2g(parsed.jdn);
  return `${pad4(g.gy)}-${pad2(g.gm)}-${pad2(g.gd)}`;
}

export function todayGregIso(): string {
  const now = new Date();
  const gy = now.getFullYear();
  const gm = now.getMonth() + 1;
  const gd = now.getDate();
  return `${pad4(gy)}-${pad2(gm)}-${pad2(gd)}`;
}

export function addDaysGregIso(iso: string, deltaDays: number): string {
  const g = parseGregIso(iso);
  if (!g) return iso;
  const target = d2g(g.jdn + deltaDays);
  return `${pad4(target.gy)}-${pad2(target.gm)}-${pad2(target.gd)}`;
}

/**
 * Exact 0-based JDN offset: JDN(b) - JDN(a)
 */
export function diffDaysGregIso(aIso: string, bIso: string): number | null {
  const a = parseGregIso(aIso);
  const b = parseGregIso(bIso);
  if (!a || !b) return null;
  return b.jdn - a.jdn;
}

export interface JalaliMonthDayCell {
  jd: number;
  iso: string;
  weekdayIdx: number; // 0 = شنبه .. 6 = جمعه
}

export function buildJalaliMonthCells(jy: number, jm: number): {
  leadingBlanks: number;
  days: JalaliMonthDayCell[];
} {
  const len = jalaaliMonthLength(jy, jm);
  const firstJdn = j2d(jy, jm, 1);
  const firstWd = ((firstJdn % 7) + 7 + 2) % 7;
  const days: JalaliMonthDayCell[] = [];
  for (let d = 1; d <= len; d++) {
    const jdn = firstJdn + (d - 1);
    const g = d2g(jdn);
    const iso = `${pad4(g.gy)}-${pad2(g.gm)}-${pad2(g.gd)}`;
    days.push({
      jd: d,
      iso,
      weekdayIdx: (firstWd + d - 1) % 7,
    });
  }
  return { leadingBlanks: firstWd, days };
}
