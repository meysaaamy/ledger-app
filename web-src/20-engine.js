/* ==========================================================================
   State model + financial engine (integer toman, remainder-safe allocation)
   ========================================================================== */
const BASE_HOURS = 8;
const DEFAULT_CATS = ['مصالح ساختمانی', 'حمل‌ونقل', 'ابزار و تجهیزات', 'غذا و پذیرایی', 'متفرقه'];
const TYPE_FA = { master: 'اوستا', apprentice: 'شاگرد', custom: 'پرسنل سایر' };
let S = null; // whole multi-project state
const P = () => (S && (S.projects.find(p => p.id === S.activeProjectId) || S.projects[0])) || null;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const num = v => { v = Number(v); return isFinite(v) ? v : 0; };
const fmt = n => { n = Math.round(num(n)); return (n < 0 ? '-' : '') + Math.abs(n).toLocaleString('en-US'); };
const signCls = n => (Math.round(n) > 0 ? 'pos' : Math.round(n) < 0 ? 'neg' : '');
const nHtml = (n, cls) => `<span class="num ${cls == null ? signCls(n) : cls}">${fmt(n)}</span>`;
const fmtDays = d => (Math.round(d * 100) / 100).toString();

function defaultSettings() {
  return { rangeFrom: '', rangeTo: '', theme: 'system', overtimeFactor: 1.4, profitBasis: 'cash', locked: false };
}
function newProject(name) {
  const now = Date.now();
  return {
    id: uid(), name: name || 'پروژه جدید', createdAt: now, settings: defaultSettings(),
    users: [{ id: uid(), name: 'اوستای اصلی', role: 'اوستا', type: 'master', workFactor: 1, active: true, main: true, createdAt: now, deletedAt: null }],
    wages: [], attendance: {}, expenses: [], receipts: [], payouts: [], transfers: [], adjustments: [],
    categories: DEFAULT_CATS.map(n => ({ id: uid(), name: n }))
  };
}
const liveUsers = p => (p || P()).users.filter(u => !u.deletedAt);
const userName = (id, p) => { const u = (p || P()).users.find(x => x.id === id); return u ? u.name : '— (حذف‌شده)'; };

/* ---- attendance value -> fraction of a working day (8h base) ---- */
function otFactor(p) {
  const q = p || P(), f = Number(q && q.settings ? q.settings.overtimeFactor : NaN);
  return isFinite(f) && f >= 1 ? f : 1.4;
}
function attFraction(v, overtimeFactor) {
  const ot = overtimeFactor == null ? otFactor() : overtimeFactor;
  if (v === 1 || v === '1') return 1;
  if (v === 0.5 || v === '0.5') return 0.5;
  if (v === 0 || v === '0') return 0;
  if (v && typeof v === 'object' && v.t === 'h') {
    const h = Number(v.h);
    if (!isFinite(h) || h < 0) return null;
    return h <= BASE_HOURS ? h / BASE_HOURS : (BASE_HOURS + (h - BASE_HOURS) * ot) / BASE_HOURS;
  }
  return null;
}
function attLabel(v) {
  if (v === 1) return 'کامل'; if (v === 0.5) return 'نصفه'; if (v === 0) return 'غایب';
  if (v && v.t === 'h') return fa2en(v.h) + ' ساعت';
  return '—';
}

/* ---- wage rate valid on a date; falls back to the oldest rate of that person ---- */
function buildWageIndex(p) {
  const m = {};
  ((p || P()).wages || []).forEach(w => { (m[w.userId] || (m[w.userId] = [])).push(w); });
  Object.keys(m).forEach(k => m[k].sort((a, b) => (a.effectiveDate < b.effectiveDate ? -1 : a.effectiveDate > b.effectiveDate ? 1 : 0)));
  return m;
}
function wageRateFor(userId, date, idx, p) {
  const list = (idx || buildWageIndex(p))[userId];
  if (!list || !list.length) return 0;
  let best = null;
  for (const w of list) { if (w.effectiveDate <= date) best = w; else break; } // ascending scan == nearest earlier date
  return num((best || list[0]).rate);                                         // fallback: oldest recorded rate
}

/* ---- largest-remainder allocation so shares always sum exactly to the total ---- */
function allocate(total, weights) {
  const T = Math.round(total), sum = weights.reduce((a, b) => a + b, 0);
  if (!sum || !weights.length) return weights.map(() => 0);
  const sign = T < 0 ? -1 : 1, abs = Math.abs(T);
  const raw = weights.map(w => abs * w / sum), fl = raw.map(Math.floor);
  let rem = abs - fl.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - fl[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rem > 0) { fl[i]++; rem--; } });
  return fl.map(v => v * sign);
}

/* ---- the comprehensive calculation engine ---- */
function compute(range, proj) {
  const p = proj || P(), st = p.settings, ot = otFactor(p);
  const rg = range || { from: st.rangeFrom || '', to: st.rangeTo || '' };
  const inR = d => !!d && (!rg.from || d >= rg.from) && (!rg.to || d <= rg.to);
  const basis = st.profitBasis === 'commitment' ? 'commitment' : 'cash';
  const R = {
    range: rg, ot, basis, acc: {}, errors: [], masters: [], staff: [], apprentices: [], others: [], negativeMasters: [],
    totalReceipts: 0, sharedExpenses: 0, personalExpTotal: 0, totalWages: 0, totalCashPayouts: 0, staffAssistance: 0,
    masterBonus: 0, masterPenalty: 0, profit: 0, unallocated: 0, totalWorkFinal: 0
  };
  liveUsers(p).forEach(u => {
    R.acc[u.id] = { id: u.id, name: u.name, role: u.role, type: u.type, active: u.active !== false, main: !!u.main, workFactor: num(u.workFactor) || 0,
      full: 0, half: 0, hourly: 0, overtimeHours: 0, absent: 0, days: 0, baseWage: 0, bonus: 0, penalty: 0, assistance: 0, settle: 0,
      paid: 0, given: 0, taken: 0, advance: 0, reimburse: 0 };
  });
  const widx = buildWageIndex(p);
  const isStaff = a => a.type !== 'master';

  /* A) attendance + gross wages */
  Object.keys(p.attendance || {}).sort().forEach(date => {
    if (!inR(date)) return;
    const day = p.attendance[date] || {};
    Object.keys(day).forEach(userId => {
      const a = R.acc[userId]; if (!a) return;
      const v = day[userId], f = attFraction(v, ot);
      if (f === null) { if (R.errors.length < 30) R.errors.push('مقدار حضور نامعتبر: ' + a.name + ' — ' + date); return; }
      if (v === 1) a.full++; else if (v === 0.5) a.half++; else if (v === 0) a.absent++;
      else { a.hourly++; if (v.h > BASE_HOURS) a.overtimeHours += v.h - BASE_HOURS; }
      a.days += f;
      if (isStaff(a)) a.baseWage += Math.round(f * wageRateFor(userId, date, widx));
    });
  });

  /* B) receipts / expenses / payouts */
  (p.receipts || []).forEach(r => {
    if (r.active === false) return;
    if (rg.from && r.dateTo < rg.from) return; if (rg.to && r.dateFrom > rg.to) return; // overlap with range
    R.totalReceipts += num(r.amount);
  });
  (p.expenses || []).forEach(e => {
    if (e.active === false || !inR(e.date)) return;
    const a = R.acc[e.payerId], amt = num(e.amount);
    if (a && a.type === 'master') { a.reimburse += amt; R.personalExpTotal += amt; } else R.sharedExpenses += amt;
  });
  (p.payouts || []).forEach(x => {
    if (x.active === false || !inR(x.date)) return;
    const a = R.acc[x.userId]; if (!a) return;
    if (isStaff(a)) { a.paid += num(x.amount); R.totalCashPayouts += num(x.amount); }
    else if (R.errors.length < 30) R.errors.push('پرداختی به اوستا ثبت شده است (' + a.name + ') و محاسبه نشد');
  });

  /* C) transfers + independent adjustments */
  (p.transfers || []).forEach(t => {
    if (t.active === false || !inR(t.date)) return;
    const amt = num(t.amount);
    if (t.kind === 'advance') { const a = R.acc[t.toId] || R.acc[t.fromId]; if (a && a.type === 'master') a.advance += amt; }
    else { const f = R.acc[t.fromId], to = R.acc[t.toId]; if (f) f.given += amt; if (to) to.taken += amt; }
  });
  (p.adjustments || []).forEach(j => {
    if (j.active === false || !inR(j.date)) return;
    const a = R.acc[j.userId]; if (!a) return;
    const amt = num(j.amount), master = a.type === 'master';
    if (j.kind === 'bonus') { a.bonus += amt; if (master) R.masterBonus += amt; }
    else if (j.kind === 'penalty') { a.penalty += amt; if (master) R.masterPenalty += amt; }
    else if (j.kind === 'assistance') { a.assistance += amt; if (!master) R.staffAssistance += amt; }
    else if (j.kind === 'settle') { a.settle += amt; }
  });

  /* F) staff balance */
  Object.values(R.acc).filter(isStaff).forEach(a => {
    a.entitled = a.baseWage + a.bonus - a.penalty;
    a.totalPaid = a.paid + a.assistance;
    a.debt = a.entitled - a.totalPaid;
    R.totalWages += a.entitled;
    R.staff.push(a);
    (a.type === 'apprentice' ? R.apprentices : R.others).push(a);
  });

  /* D) distributable profit */
  R.profit = basis === 'commitment'
    ? R.totalReceipts - R.sharedExpenses - R.totalWages - R.masterBonus + R.masterPenalty
    : R.totalReceipts - R.sharedExpenses - R.totalCashPayouts - R.staffAssistance - R.masterBonus + R.masterPenalty;

  /* E) profit sharing between active masters */
  const masters = Object.values(R.acc).filter(a => a.type === 'master');
  masters.forEach(a => { a.workFinal = a.active ? a.days * a.workFactor : 0; });
  R.totalWorkFinal = masters.reduce((s, a) => s + a.workFinal, 0);
  const weights = masters.map(a => a.workFinal);
  const shares = allocate(R.profit, weights), spe = allocate(R.personalExpTotal, weights);
  masters.forEach((a, i) => {
    a.percent = R.totalWorkFinal ? a.workFinal / R.totalWorkFinal : 0;
    a.share = shares[i]; a.sharedPersonalExp = spe[i];
    a.finalBalance = a.share + a.reimburse - a.sharedPersonalExp + a.given - a.taken - a.advance - a.assistance + a.bonus - a.penalty + a.settle;
    R.masters.push(a);
  });
  if (!R.totalWorkFinal) {
    R.unallocated = R.profit;
    if (R.profit !== 0 || masters.length) R.errors.push('مجموع کارکرد اوستاهای فعال صفر است؛ سود قابل تقسیم توزیع نشد');
  }
  /* G) negative-balance matrix */
  R.negativeMasters = R.masters.filter(a => Math.round(a.finalBalance) < 0);
  return R;
}

/* ==========================================================================
   Money to Persian words + live money input
   ========================================================================== */
const _ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
const _TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
const _TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const _HUNDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
const _SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'هزار میلیارد'];
function _tri(n) {
  const h = Math.floor(n / 100), r = n % 100, parts = [];
  if (h) parts.push(_HUNDS[h]);
  if (r >= 10 && r < 20) parts.push(_TEENS[r - 10]);
  else { const t = Math.floor(r / 10), o = r % 10; if (t) parts.push(_TENS[t]); if (o) parts.push(_ONES[o]); }
  return parts.join(' و ');
}
function numToFaWord(n, unit) {
  unit = unit == null ? 'تومان' : unit;
  n = Math.round(Number(n));
  if (!isFinite(n)) return '';
  if (n === 0) return 'صفر ' + unit;
  const neg = n < 0; n = Math.abs(n);
  if (n >= 1e15) return 'مبلغ بسیار بزرگ';
  const groups = [];
  while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
  const out = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (!groups[i]) continue;
    out.push(i === 1 && groups[i] === 1 ? 'هزار' : _tri(groups[i]) + (_SCALES[i] ? ' ' + _SCALES[i] : ''));
  }
  return (neg ? 'منفی ' : '') + out.join(' و ') + ' ' + unit;
}
const moneyVal = el => Number(fa2en(el.value).replace(/[^\d]/g, '')) || 0;
function bindMoneyInput(input) {
  if (input._money) return; input._money = true;
  const label = document.createElement('div');
  label.className = 'money-words'; label.setAttribute('aria-live', 'polite');
  input.insertAdjacentElement('afterend', label);
  const update = () => {
    const raw = fa2en(input.value).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
    const pos = input.selectionStart, before = input.value.length;
    input.value = raw ? Number(raw).toLocaleString('en-US') : '';
    try { const p = Math.max(0, (pos || 0) + input.value.length - before); input.setSelectionRange(p, p); } catch (e) { /* not focused */ }
    label.textContent = raw ? numToFaWord(raw) : '';
  };
  input.addEventListener('input', update);
  update();
}
