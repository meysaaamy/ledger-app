// Pure Exact Financial & Decimal Math Engine for Stayar (استایار)
// STRICT RULE: Zero IEEE-754 Float/Double operations in any financial calculation path.

export const B0 = BigInt(0);
export const B1 = BigInt(1);
export const B2 = BigInt(2);
export const BN1 = BigInt(-1);
export const B10 = BigInt(10);
export const B1000 = BigInt(1000);

export const MAX_MONEY: bigint = BigInt("999999999999");
export const MAX_HOURS = 24;
export const BASE_HOURS = 8;

const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"] as const;

export function pow10BigInt(exp: number): bigint {
  let res = B1;
  for (let i = 0; i < exp; i++) {
    res = res * B10;
  }
  return res;
}

export function toEnDigits(input: string): string {
  let out = "";
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0x06f0 && code <= 0x06f9) {
      out += String(code - 0x06f0);
    } else if (code >= 0x0660 && code <= 0x0669) {
      out += String(code - 0x0660);
    } else {
      out += input[i];
    }
  }
  return out;
}

export function toFaDigits(input: string | number | bigint): string {
  const s = String(input);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      out += FA_DIGITS[code - 48];
    } else if (s[i] === ".") {
      out += "٫";
    } else {
      out += s[i];
    }
  }
  return out;
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < B0 ? -a : a;
  let y = b < B0 ? -b : b;
  while (y !== B0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === B0 ? B1 : x;
}

export function floorDivBigInt(p: bigint, q: bigint): bigint {
  if (q <= B0) {
    throw new Error("Denominator must be positive");
  }
  if (p >= B0) {
    return p / q;
  }
  return -((-p + q - B1) / q);
}

/**
 * Exact arbitrary-precision Rational number (num / den, den > 0).
 * Replaces IEEE-754 floating-point completely across attendance fractions,
 * overtime multipliers, absent penalties, receipt shares, and profit allocations.
 */
export class Rational {
  readonly num: bigint;
  readonly den: bigint;

  constructor(num: bigint, den: bigint = B1) {
    if (den === B0) {
      throw new Error("Division by zero in Rational");
    }
    const sign = den < B0 ? BN1 : B1;
    const n = num * sign;
    const d = den * sign;
    if (n === B0) {
      this.num = B0;
      this.den = B1;
    } else {
      const g = gcdBigInt(n, d);
      this.num = n / g;
      this.den = d / g;
    }
  }

  static readonly ZERO = new Rational(B0, B1);
  static readonly ONE = new Rational(B1, B1);
  static readonly HALF = new Rational(B1, B2);

  static fromInt(n: bigint | number): Rational {
    if (typeof n === "bigint") {
      return new Rational(n, B1);
    }
    if (!Number.isInteger(n)) {
      throw new Error("Rational.fromInt requires an integer; use fromDecimalString for decimals");
    }
    return new Rational(BigInt(n), B1);
  }

  static fromDecimalString(
    raw: string | null | undefined,
    fallback: Rational = Rational.ZERO
  ): Rational {
    if (raw == null) return fallback;
    const cleaned = toEnDigits(String(raw))
      .replace(/٫/g, ".")
      .replace(/[٬،,\s]/g, "")
      .trim();
    if (!cleaned) return fallback;
    const match = /^([+-])?(\d+)(?:\.(\d+))?$/.exec(cleaned);
    if (!match) return fallback;
    const neg = match[1] === "-" ? BN1 : B1;
    const intPart = match[2] || "0";
    const fracPart = match[3] || "";
    const scale = pow10BigInt(fracPart.length);
    const combined = BigInt(intPart + fracPart);
    return new Rational(neg * combined, scale);
  }

  isZero(): boolean {
    return this.num === B0;
  }

  isNegative(): boolean {
    return this.num < B0;
  }

  isPositive(): boolean {
    return this.num > B0;
  }

  neg(): Rational {
    return new Rational(-this.num, this.den);
  }

  abs(): Rational {
    return this.num < B0 ? new Rational(-this.num, this.den) : this;
  }

  add(other: Rational): Rational {
    return new Rational(
      this.num * other.den + other.num * this.den,
      this.den * other.den
    );
  }

  sub(other: Rational): Rational {
    return new Rational(
      this.num * other.den - other.num * this.den,
      this.den * other.den
    );
  }

  mul(other: Rational): Rational {
    return new Rational(this.num * other.num, this.den * other.den);
  }

  mulInt(k: bigint): Rational {
    return new Rational(this.num * k, this.den);
  }

  div(other: Rational): Rational {
    return new Rational(this.num * other.den, this.den * other.num);
  }

  divInt(k: bigint): Rational {
    return new Rational(this.num, this.den * k);
  }

  cmp(other: Rational): number {
    const lhs = this.num * other.den;
    const rhs = other.num * this.den;
    if (lhs < rhs) return -1;
    if (lhs > rhs) return 1;
    return 0;
  }

  static max(a: Rational, b: Rational): Rational {
    return a.cmp(b) >= 0 ? a : b;
  }

  static min(a: Rational, b: Rational): Rational {
    return a.cmp(b) <= 0 ? a : b;
  }

  floor(): bigint {
    return floorDivBigInt(this.num, this.den);
  }

  /**
   * Exact JS Math.round semantics: roundJs(x) = floor(x + 0.5)
   * Examples: 2.5 -> 3, -2.5 -> -2, -2.51 -> -3
   */
  roundJs(): bigint {
    return floorDivBigInt(B2 * this.num + this.den, B2 * this.den);
  }

  /**
   * Exact BigInt long-division decimal string (never touches IEEE-754 float).
   */
  toDecimalString(maxDecimals = 2, trimTrailingZeros = true): string {
    if (this.num === B0) return "0";
    const neg = this.num < B0;
    const absNum = neg ? -this.num : this.num;
    const scale = pow10BigInt(maxDecimals);
    const scaled = (B2 * absNum * scale + this.den) / (B2 * this.den);
    if (maxDecimals <= 0) {
      return (neg && scaled > B0 ? "-" : "") + scaled.toString();
    }
    const intPart = scaled / scale;
    let fracPart = (scaled % scale).toString().padStart(maxDecimals, "0");
    if (trimTrailingZeros) {
      fracPart = fracPart.replace(/0+$/, "");
    }
    const signStr = neg && (intPart > B0 || fracPart.length > 0) ? "-" : "";
    return fracPart.length > 0
      ? `${signStr}${intPart.toString()}.${fracPart}`
      : `${signStr}${intPart.toString()}`;
  }
}

export function roundJs(x: Rational | bigint): bigint {
  if (typeof x === "bigint") return x;
  return x.roundJs();
}

/**
 * Largest Remainder Allocation (Sec 3.3):
 * Sum ALWAYS equals roundJs(total).
 */
export function allocate(total: bigint | Rational, weights: Rational[]): bigint[] {
  const n = weights.length;
  if (n === 0) return [];
  const T = typeof total === "bigint" ? total : total.roundJs();
  let S = Rational.ZERO;
  for (const w of weights) {
    if (w.isPositive()) {
      S = S.add(w);
    }
  }
  if (S.isZero() || T === B0) {
    return weights.map(() => B0);
  }

  const sign = T < B0 ? BN1 : B1;
  const A = T < B0 ? -T : T;
  const aRat = Rational.fromInt(A);

  const floors: bigint[] = new Array(n);
  const items: { idx: number; frac: Rational }[] = new Array(n);
  let sumFloors = B0;

  for (let i = 0; i < n; i++) {
    const w = weights[i].isPositive() ? weights[i] : Rational.ZERO;
    const raw = aRat.mul(w).div(S);
    const fl = raw.floor();
    floors[i] = fl;
    sumFloors += fl;
    items[i] = {
      idx: i,
      frac: raw.sub(Rational.fromInt(fl)),
    };
  }

  const rem = Number(A - sumFloors);
  items.sort((a, b) => {
    const c = b.frac.cmp(a.frac);
    if (c !== 0) return c;
    return a.idx - b.idx;
  });

  for (let k = 0; k < rem && k < n; k++) {
    floors[items[k].idx] += B1;
  }

  return floors.map((v) => sign * v);
}

export interface ParsedMoney {
  amount: bigint;
  clamped: boolean;
  hadDecimals: boolean;
  isEmpty: boolean;
  formattedLatin: string;
  formattedFa: string;
}

/**
 * parseMoney(raw) — Exact Section 3.3 specification
 */
export function parseMoney(
  raw: string | number | bigint | null | undefined
): ParsedMoney {
  if (raw == null) {
    return {
      amount: B0,
      clamped: false,
      hadDecimals: false,
      isEmpty: true,
      formattedLatin: "",
      formattedFa: "",
    };
  }
  if (typeof raw === "bigint") {
    const neg = raw < B0 ? BN1 : B1;
    let abs = raw < B0 ? -raw : raw;
    let clamped = false;
    if (abs > MAX_MONEY) {
      abs = MAX_MONEY;
      clamped = true;
    }
    const val = neg * abs;
    return {
      amount: val,
      clamped,
      hadDecimals: false,
      isEmpty: false,
      formattedLatin: formatThousandsLatin(val),
      formattedFa: formatMoneyFa(val, false),
    };
  }

  let s = toEnDigits(String(raw))
    .replace(/٫/g, ".")
    .replace(/[٬،]/g, ",")
    .replace(/\s+/g, "");

  const isNegative = s.startsWith("-");
  let hadDecimals = false;
  const dotIdx = s.indexOf(".");
  if (dotIdx !== -1) {
    const afterDot = s.slice(dotIdx + 1);
    if (/\d/.test(afterDot)) {
      hadDecimals = true;
    }
    s = s.slice(0, dotIdx);
  }

  const digitsOnly = s.replace(/\D+/g, "").replace(/^0+/, "");
  if (digitsOnly.length === 0) {
    const hasZero = /\d/.test(s);
    return {
      amount: B0,
      clamped: false,
      hadDecimals,
      isEmpty: !hasZero,
      formattedLatin: hasZero ? "0" : "",
      formattedFa: hasZero ? "۰" : "",
    };
  }

  let v = BigInt(digitsOnly);
  let clamped = false;
  if (v > MAX_MONEY) {
    v = MAX_MONEY;
    clamped = true;
  }
  const signed = isNegative ? -v : v;
  return {
    amount: signed,
    clamped,
    hadDecimals,
    isEmpty: false,
    formattedLatin: formatThousandsLatin(signed),
    formattedFa: formatMoneyFa(signed, false),
  };
}

export function formatThousandsLatin(amount: bigint): string {
  const neg = amount < B0;
  const absStr = (neg ? -amount : amount).toString();
  const grouped = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return neg ? `-${grouped}` : grouped;
}

export function formatMoneyFa(amount: bigint, showPlus = false): string {
  const neg = amount < B0;
  const absStr = (neg ? -amount : amount).toString();
  const grouped = absStr.replace(/\B(?=(\d{3})+(?!\d))/g, "٬");
  const fa = toFaDigits(grouped);
  if (neg) return `−${fa}`;
  if (showPlus && amount > B0) return `+${fa}`;
  return fa;
}

const FA_ONES = [
  "",
  "یک",
  "دو",
  "سه",
  "چهار",
  "پنج",
  "شش",
  "هفت",
  "هشت",
  "نه",
  "ده",
  "یازده",
  "دوازده",
  "سیزده",
  "چهارده",
  "پانزده",
  "شانزده",
  "هفده",
  "هجده",
  "نوزده",
];

const FA_TENS = [
  "",
  "",
  "بیست",
  "سی",
  "چهل",
  "پنجاه",
  "شصت",
  "هفتاد",
  "هشتاد",
  "نود",
];

const FA_HUNDREDS = [
  "",
  "صد",
  "دویست",
  "سیصد",
  "چهارصد",
  "پانصد",
  "ششصد",
  "هفتصد",
  "هشتصد",
  "نهصد",
];

const FA_SCALES = ["", "هزار", "میلیون", "میلیارد", "تریلیون"];

function chunkToFaWords(n: number): string {
  if (n === 0) return "";
  const parts: string[] = [];
  const h = Math.trunc(n / 100);
  const rem = n % 100;
  if (h > 0) parts.push(FA_HUNDREDS[h]);
  if (rem > 0) {
    if (rem < 20) {
      parts.push(FA_ONES[rem]);
    } else {
      const t = Math.trunc(rem / 10);
      const o = rem % 10;
      parts.push(FA_TENS[t]);
      if (o > 0) parts.push(FA_ONES[o]);
    }
  }
  return parts.join(" و ");
}

/**
 * Converts exact BigInt Toman amount into idiomatic Persian words (numToFaWord).
 */
export function numToFaWord(amount: bigint, withUnit = true): string {
  if (amount === B0) {
    return withUnit ? "صفر تومان" : "صفر";
  }
  const neg = amount < B0;
  let abs = neg ? -amount : amount;
  const chunks: string[] = [];
  let scaleIdx = 0;

  while (abs > B0 && scaleIdx < FA_SCALES.length) {
    const chunk = Number(abs % B1000);
    if (chunk > 0) {
      const words = chunkToFaWords(chunk);
      const scale = FA_SCALES[scaleIdx];
      chunks.unshift(scale ? `${words} ${scale}` : words);
    }
    abs = abs / B1000;
    scaleIdx++;
  }

  const core = chunks.join(" و ");
  const signed = neg ? `منفی ${core}` : core;
  return withUnit ? `${signed} تومان` : signed;
}
