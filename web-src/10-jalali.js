'use strict';
/* ==========================================================================
   Pure Jalali (Persian) calendar engine — jalaali-js algorithm, no dependencies
   ========================================================================== */
window.jalaali = (function () {
  var breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
  function div(a, b) { return ~~(a / b); }
  function mod(a, b) { return a - ~~(a / b) * b; }

  /* Jalaali year info: leap = years since last leap year (0 => this year is leap), gy, march day */
  function jalCal(jy, withoutLeap) {
    var bl = breaks.length, gy = jy + 621, leapJ = -14, jp = breaks[0], jm, jump = 0, leap, leapG, march, n, i;
    if (jy < jp || jy >= breaks[bl - 1]) throw new Error('Invalid Jalaali year ' + jy);
    for (i = 1; i < bl; i += 1) {
      jm = breaks[i]; jump = jm - jp;
      if (jy < jm) break;
      leapJ = leapJ + div(jump, 33) * 8 + div(mod(jump, 33), 4);
      jp = jm;
    }
    n = jy - jp;
    leapJ = leapJ + div(n, 33) * 8 + div(mod(n, 33) + 3, 4);
    if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;
    leapG = div(gy, 4) - div((div(gy, 100) + 1) * 3, 4) - 150;
    march = 20 + leapJ - leapG;
    if (withoutLeap) return { gy: gy, march: march };
    if (jump - n < 6) n = n - jump + div(jump + 4, 33) * 33;
    leap = mod(mod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return { leap: leap, gy: gy, march: march };
  }
  function g2d(gy, gm, gd) {
    var d = div((gy + div(gm - 8, 6) + 100100) * 1461, 4) + div(153 * mod(gm + 9, 12) + 2, 5) + gd - 34840408;
    d = d - div(div(gy + 100100 + div(gm - 8, 6), 100) * 3, 4) + 752;
    return d;
  }
  function d2g(jdn) {
    var j = 4 * jdn + 139361631;
    j = j + div(div(4 * jdn + 183187720, 146097) * 3, 4) * 4 - 3908;
    var i = div(mod(j, 1461), 4) * 5 + 308;
    var gd = div(mod(i, 153), 5) + 1, gm = mod(div(i, 153), 12) + 1, gy = div(j, 1461) - 100100 + div(8 - gm, 6);
    return { gy: gy, gm: gm, gd: gd };
  }
  function j2d(jy, jm, jd) {
    var r = jalCal(jy, true);
    return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - div(jm, 7) * (jm - 7) + jd - 1;
  }
  function d2j(jdn) {
    var gy = d2g(jdn).gy, jy = gy - 621, r = jalCal(jy, false), jdn1f = g2d(gy, 3, r.march), jd, jm, k;
    k = jdn - jdn1f;
    if (k >= 0) {
      if (k <= 185) { jm = 1 + div(k, 31); jd = mod(k, 31) + 1; return { jy: jy, jm: jm, jd: jd }; }
      k -= 186;
    } else { jy -= 1; k += 179; if (r.leap === 1) k += 1; }
    jm = 7 + div(k, 30); jd = mod(k, 30) + 1;
    return { jy: jy, jm: jm, jd: jd };
  }
  function toJalaali(gy, gm, gd) {
    if (gy instanceof Date) { gd = gy.getDate(); gm = gy.getMonth() + 1; gy = gy.getFullYear(); }
    return d2j(g2d(gy, gm, gd));
  }
  function toGregorian(jy, jm, jd) { return d2g(j2d(jy, jm, jd)); }
  function isLeapJalaaliYear(jy) { return jalCal(jy).leap === 0; }
  function jalaaliMonthLength(jy, jm) {
    if (jm <= 6) return 31;
    if (jm <= 11) return 30;
    return isLeapJalaaliYear(jy) ? 30 : 29;
  }
  function isValidJalaaliDate(jy, jm, jd) {
    return Number.isInteger(jy) && Number.isInteger(jm) && Number.isInteger(jd) &&
      jy >= -61 && jy <= 3177 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= jalaaliMonthLength(jy, jm);
  }
  return { toJalaali: toJalaali, toGregorian: toGregorian, isLeapJalaaliYear: isLeapJalaaliYear,
    jalaaliMonthLength: jalaaliMonthLength, isValidJalaaliDate: isValidJalaaliDate, jalCal: jalCal, j2d: j2d, d2j: d2j };
})();

/* ==========================================================================
   Jalali helper utilities
   ========================================================================== */
const { toJalaali, toGregorian, isLeapJalaaliYear, jalaaliMonthLength, isValidJalaaliDate } = window.jalaali;
const DOW_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']; // index = Date#getDay()
const MONTHS_FA = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const pad2 = n => String(n).padStart(2, '0');

/* Persian/Arabic-Indic digits -> ASCII digits (and separators) */
function fa2en(str) {
  return String(str == null ? '' : str)
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.').replace(/[٬،]/g, ',');
}
/* HTML escape for every piece of user text that reaches innerHTML */
function esc(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function jNowParts() {
  const d = new Date(), j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return { jy: j.jy, jm: j.jm, jd: j.jd, h: d.getHours(), mi: d.getMinutes(), dow: d.getDay(), dowName: DOW_FA[d.getDay()] };
}
function jFmt(jy, jm, jd) { return jy + '/' + pad2(jm) + '/' + pad2(jd); }
function jTodayStr() { const n = jNowParts(); return jFmt(n.jy, n.jm, n.jd); }
function jNowStr() { const n = jNowParts(); return jFmt(n.jy, n.jm, n.jd) + ' ' + pad2(n.h) + ':' + pad2(n.mi); }
function jParse(str) {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(fa2en(String(str == null ? '' : str)).trim());
  if (!m) return null;
  const jy = +m[1], jm = +m[2], jd = +m[3];
  return isValidJalaaliDate(jy, jm, jd) ? { jy, jm, jd } : null;
}
function jToTs(str) {
  const p = jParse(str); if (!p) return null;
  const g = toGregorian(p.jy, p.jm, p.jd);
  return Date.UTC(g.gy, g.gm - 1, g.gd);
}
function jDowStr(str) { const ts = jToTs(str); return ts == null ? '' : DOW_FA[new Date(ts).getUTCDay()]; }
function jFromTs(ts) { const d = new Date(ts), j = toJalaali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); return jFmt(j.jy, j.jm, j.jd); }
function jAddDays(str, n) { const ts = jToTs(str); return ts == null ? str : jFromTs(ts + n * 86400000); }
function jAddMonths(monthStr, delta) {
  const m = /^(\d{4})\/(\d{1,2})/.exec(fa2en(monthStr)); if (!m) return monthStr;
  let idx = (+m[1]) * 12 + (+m[2] - 1) + delta;
  return Math.floor(idx / 12) + '/' + pad2((idx % 12 + 12) % 12 + 1);
}
function jDaysBetween(a, b) { const x = jToTs(a), y = jToTs(b); return x == null || y == null ? 0 : Math.round((y - x) / 86400000); }
function jHuman(str) { const p = jParse(str); return p ? p.jd + ' ' + MONTHS_FA[p.jm - 1] + ' ' + p.jy : (str || '—'); }
