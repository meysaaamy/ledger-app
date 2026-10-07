/* ==========================================================================
   Sanity check (QA), Enhanced Interactive Onboarding, guide, settings and app bootstrap
   ========================================================================== */
function sanityCheck() {
  const p = P(), items = [], live = new Set(liveUsers().map(u => u.id)), R = compute({ from: '', to: '' });
  const rules = [];
  const rule = (code, title, fn) => { const start = items.length; fn(); if (items.length === start) items.push({ sev: 'ok', code, msg: title + ' \u2014 \u0633\u0627\u0644\u0645 \u0627\u0633\u062a', page: null }); rules.push(code); };
  const add = (sev, code, msg, page, fix) => items.push({ sev, code, msg, page, fix });
  const many = (arr, max) => arr.slice(0, max).join('\u060c ') + (arr.length > max ? ` \u0648 ${arr.length - max} \u0645\u0648\u0631\u062f \u062f\u06cc\u06af\u0631` : '');

  rule('master', '\u062d\u0636\u0648\u0631 \u06cc\u0646 \u0627\u0648\u0633\u062a\u0627\u0646\u06cc \u0641\u0639\u0627\u0644', () => { if (!liveUsers().some(u => u.type === 'master' && u.active !== false)) add('error', 'master', '\u0647\u06cc\u0686 \u0627\u0648\u0633\u062a\u0627\u0646\u06cc \u0641\u0639\u0627\u0644\u06cc \u0628\u0631\u0627\u0646\u062f \u0633\u0648\u062f \u0648\u062c\u0648\u062f \u0646\u062f\u0627\u0631\u062f.', 'users'); });
  rule('wage', '\u0646\u0631\u062e \u062f\u0633\u062a\u0645\u0632\u062f \u0634\u0627\u06af\u0631\u062f\u0647\u0627', () => {
    const idx = buildWageIndex(p), bad = liveUsers().filter(u => u.type !== 'master' && u.active !== false && !(idx[u.id] || []).length && Object.keys(p.attendance).some(d => p.attendance[d][u.id] !== undefined));
    if (bad.length) add('error', 'wage', '\u062d\u0636\u0648\u0631 \u062b\u0628\u062a \u0634\u062f\u0647 \u0627\u0645\u0627 \u0647\u06cc\u0686 \u0646\u0631\u062e \u062f\u0633\u062a\u0645\u0632\u062f\u06cc \u062a\u0639\u0631\u06cc\u0641 \u0646\u0634\u0648\u062f\u0647: ' + many(bad.map(u => u.name), 5), 'wages');
  });
  rule('hours', '\u0645\u0642\u0627\u062f\u06cc\u0644 \u062d\u0636\u0648\u0631', () => {
    const bad = [];
    Object.keys(p.attendance).forEach(d => Object.keys(p.attendance[d]).forEach(u => { const v = p.attendance[d][u]; if (attFraction(v, 1.4) === null || (v && v.t === 'h' && v.h > 24)) bad.push(`${userName(u)} (${d})`); }));
    if (bad.length) add('error', 'hours', '\u0633\u0627\u0639\u062a \u0645\u0646\u0641\u06cc\u060c \u0628\u06cc\u0634 \u0627\u0632 \u06f2\u06f4 \u0633\u0627\u0639\u062a\u062a \u0646\u0627\u0645\u0639\u062a\u0628\u062f\u0647: ' + many(bad, 4), 'attendance');
  });
  rule('orphan', '\u0631\u06a9\u0648\u0631\u062f\u0647\u0627\u06cc \u06cc\u062a\u06cc\u0645\u0644', () => {
    let n = 0; const parts = [];
    const cnt = (label, c) => { if (c) { n += c; parts.push(`${c} ${label}`); } };
    let att = 0; Object.keys(p.attendance).forEach(d => Object.keys(p.attendance[d]).forEach(u => { if (!live.has(u)) att++; }));
    cnt('\u062d\u0636\u0648\u0631', att); cnt('\u0646\u0631\u062e', p.wages.filter(w => !live.has(w.userId)).length); cnt('\u067e\u0631\u062f\u0627\u062e\u062a\u06cc', p.payouts.filter(x => !live.has(x.userId)).length);
    cnt('\u062a\u0639\u062f\u06cc\u0644', p.adjustments.filter(x => !live.has(x.userId)).length); cnt('\u0627\u0646\u062a\u0642\u0627\u0644', p.transfers.filter(t => (t.fromId && !live.has(t.fromId)) || (t.toId && !live.has(t.toId))).length);
    cnt('\u0647\u0632\u06cc\u0646\u0647 \u0628\u0627 \u067e\u0631\u062f\u0627\u062e\u062a\u06cc\u0620\u06a9\u0646\u0646\u062f\u0647\u0627\u0648\u062c', p.expenses.filter(e => e.payerId && e.payerId !== 'shared' && !live.has(e.payerId)).length);
    if (n) add('warn', 'orphan', '\u0631\u06a9\u0648\u0631\u062f\u0647\u0627\u06cc\u06cc \u0628\u0627\u0642\u06cc\u0645\u0627\u0646 \u0627\u0632 \u06a9\u0627\u0648\u0631\u0627\u0646\u0627\u062a\u0645\u062f: ' + parts.join('\u060c '), null, 'orphans');
  });
  rule('cat', '\u062f\u0633\u062a\u0647\u200c\u0628\u0646\u062f\u06cc\u06cc \u0647\u0632\u06cc\u0646\u0647\u200c\u0647\u0627', () => {
    const no = p.expenses.filter(e => !e.categoryId || !p.categories.some(c => c.id === e.categoryId));
    if (no.length) add('warn', 'cat', `${no.length} \u0647\u0632\u06cc\u0646\u0647 \u0628\u062f\u0648\u0646 \u062f\u0633\u062a\u0647\u200c\u0628\u0646\u062f\u06cc: ` + many(no.map(e => e.description), 3), 'expenses');
  });
  rule('amount', '\u0645\u0628\u0644\u063a \u0648 \u062a\u0627\u0631\u06cc\u062e \u0631\u06a9\u0648\u0631\u062f\u0647\u0627', () => {
    const bad = [];
    const chk = (label, r, dateKey) => { const a = Number(r.amount); if (r.amount == null || r.amount === '' || !isFinite(a) || a <= 0) bad.push(`${label}: \u0645\u0628\u0644\u063a \u0646\u0627\u0645\u0639\u062a\u0628\u0631`); if (!r[dateKey] || !jParse(r[dateKey])) bad.push(`${label}: \u062a\u0627\u0631\u06cc\u062e \u0646\u0627\u0645\u0639\u062a\u0628\u0631`); };
    p.expenses.forEach(e => chk('\u0647\u0632\u06cc\u0646\u0647 \u00ab' + (e.description || '\u061f') + '\u00bb', e, 'date')); p.receipts.forEach(r => chk('\u0648\u0627\u0631\u06cc\u0632\u06cc ' + (r.dateFrom || ''), r, 'dateFrom')); p.payouts.forEach(x => chk('\u067e\u0631\u062f\u0627\u062e\u062a\u06cc ' + userName(x.userId), x, 'date'));
    if (bad.length) add('error', 'amount', '\u0645\u0628\u0644\u063a \u0645\u0646\u0641\u06cc\u060c\u0627\u0627\u062a \u0645\u0646\u062a\u0642\u062f\u0645\u0627\u0646\u062f: ' + many(bad, 3), 'expenses');
  });
  rule('overpay', '\u0627\u0636\u0627\u0641\u0647\u200c\u067e\u0631\u062f\u0627\u062e\u062a \u0628\u0647 \u0634\u0627\u06af\u0631\u062f\u0647\u0627', () => {
    const over = R.staff.filter(a => a.debt < 0);
    if (over.length) add('warn', 'overpay', '\u067e\u0631\u062f\u0627\u062e\u062a\u06cc \u0628\u06cc\u0634\u062a\u0631 \u0627\u0632 \u0627\u0633\u062a\u062d\u0642\u0627\u0642: ' + over.map(a => `${a.name} (${fmt(-a.debt)})`).join('\u060c '), 'payouts');
  });
  rule('share', '\u062a\u0642\u0633\u06cc\u0645 \u0633\u0648\u062f', () => { if (R.totalWorkFinal === 0 && (R.profit !== 0 || Object.keys(p.attendance).length)) add('warn', 'share', '\u06a9\u0627\u0631\u06a9\u0631\u062f \u0627\u0648\u0633\u062a\u0627\u0646\u0647\u0627\u06cc \u0641\u0639\u0627\u0644 \u0635\u0641\u0631 \u0627\u0633\u062a \u0648 \u0633\u0648\u062f \u0646\u0645\u06cc\u200c\u0634\u0648\u062f.', 'attendance'); });
  return { items, stats: { total: rules.length, warn: items.filter(i => i.sev === 'warn').length, error: items.filter(i => i.sev === 'error').length } };
}
function cleanOrphans() {
  if (guardLocked()) return;
  confirmDialog('\u067e\u0627\u06a9\u200c\u0633\u0627\u0632\u06cc \u0631\u06a9\u0648\u0631\u062f\u0647\u0627\u06cc \u06cc\u062a\u06cc\u0645\u0644', '\u0647\u0645\u0647 \u0631\u06a9\u0648\u0631\u062f\u0647\u0627\u06cc \u0645\u0631\u0628\u0648\u062a\u062f \u0628\u0627 \u06a9\u0627\u0648\u0631\u0627\u0646 \u0646\u0627\u0645\u0648\u062c\u0648\u062f \u062d\u0630\u0641 \u0645\u06cc\u200c\u0634\u0648\u062f. \u067e\u06cc\u0634 \u0627\u0632 \u0622\u0646 \u0646\u0633\u062e\u0647 \u0627\u0645\u0646 \u0630\u062e\u06cc\u0631\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f.', { danger: true, ok: '\u067e\u0627\u06a9\u200c\u0633\u0627\u0632\u06cc' }).then(ok => {
    if (!ok) return; saveRecoverySnapshot('\u067e\u0627\u06a9\u200c\u0633\u0627\u0632\u06cc \u0631\u06a9\u0648\u0631\u062f\u0647\u0627\u06cc \u06cc\u062a\u06cc\u0645\u0644');
    const p = P(), live = new Set(liveUsers().map(u => u.id));
    p.wages = p.wages.filter(w => live.has(w.userId)); p.payouts = p.payouts.filter(x => live.has(x.userId)); p.adjustments = p.adjustments.filter(x => live.has(x.userId));
    p.transfers = p.transfers.filter(t => (!t.fromId || live.has(t.fromId)) && (!t.toId || live.has(t.toId)));
    p.expenses.forEach(e => { if (e.payerId && e.payerId !== 'shared' && !live.has(e.payerId)) e.payerId = 'shared'; });
    Object.keys(p.attendance).forEach(d => { Object.keys(p.attendance[d]).forEach(u => { if (!live.has(u)) delete p.attendance[d][u]; }); if (!Object.keys(p.attendance[d]).length) delete p.attendance[d]; });
    saveState(); toast('\u0631\u06a9\u0648\u0631\u062f\u0647\u0627\u06cc\u06cc \u06cc\u062a\u06cc\u0645\u0644 \u067e\u0627\u06a9 \u0634\u062f', 'ok'); render();
  });
}
PAGES.health = box => {
  const { items, stats } = sanityCheck(), icon = { error: 'alert', warn: 'alert', ok: 'check' };
  box.innerHTML = `<p class="dim" style="margin-bottom:12px">\u067e\u06cc\u0634 \u0627\u0632 \u062a\u0633\u0648\u06cc\u0647 \u0646\u0647\u0627\u06cc\u06cc\u060c \u062f\u0627\u062f\u0647\u200c\u0647\u0627\u06cc \u0627\u06cc\u0646 \u067e\u0631\u0648\u0698\u0647 \u0628\u0627 \u0642\u0648\u0627\u0639\u062f \u062d\u0633\u0627\u0628\u062f\u0647\u0627 \u0628\u0631\u0631\u0633\u06cc\u0645\u0627\u0644\u060c \u0645\u06cc\u200c\u0634\u0648\u062f. \u0631\u0648\u06cc \u06a9\u0627\u0644\u0627\u0646 \u06cc\u0627 \u062e\u0637\u0627 \u0648\u062c\u0648\u0631\u0647\u0627\u062a\u0645\u062f \u062a\u0627 \u0628\u0647 \u062d\u0633\u0627\u0628\u0646\u062f.</p>
    <div class="qa-stats"><button class="qa-stat" data-qa="all"><b class="num">${stats.total}</b>\u06a9\u0644 \u0628\u0631\u0631\u0633\u06cc\u060c\u0647\u0627</button><button class="qa-stat" data-qa="warn"><b class="num warn-c">${stats.warn}</b>\u0647\u0634\u062f\u0627\u0631\u0631</button><button class="qa-stat" data-qa="error"><b class="num neg">${stats.error}</b>\u062e\u0637\u0627</button></div>
    <div id="qaList">${items.map((it, i) => `<div class="qa-row" data-sev="${it.sev}" id="qa${i}"><span class="${it.sev === 'error' ? 'neg' : it.sev === 'warn' ? 'warn-c' : 'pos'}">${ico(icon[it.sev], 22)}</span>
      <div class="grow">${esc(it.msg)}</div>${it.fix === 'orphans' ? `<button class="btn btn-sm btn-danger" data-fix="1">\u067e\u0627\u06a9\u200c\u0633\u0627\u0632\u06cc</button>` : ''}${it.page ? `<button class="btn btn-sm" data-pg="${it.page}">\u0645\u0634\u0627\u0647\u062f\u0647</button>` : ''}</div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="render()">${ico('refresh', 18)} \u0628\u0631\u0631\u0633\u06cc \u062f\u0648\u0622\u0627\u0646\u062f</button></div>`;
  $$('[data-qa]', box).forEach(b => b.onclick = () => {
    const sev = b.dataset.qa, target = sev === 'all' ? $('.qa-row', box) : $(`.qa-row[data-sev="${sev}"]`, box);
    if (!target) { toast(sev === 'all' ? '' : '\u0645\u0648\u0631\u062f\u06cc \u0648\u062c\u0648\u062f \u0646\u062f\u0627\u0631\u062f', 'ok'); return; }
    target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
    target.classList.remove('qa-focus'); void target.offsetWidth; target.classList.add('qa-focus'); vibrate(8);
  });
  $$('[data-pg]', box).forEach(b => b.onclick = () => go(b.dataset.pg));
  const fx = $('[data-fix]', box); if (fx) fx.onclick = cleanOrphans;
};

/* ==========================================================================
   ENHANCED INTERACTIVE ONBOARDING SYSTEM
   ========================================================================== */

// Enhanced onboarding steps with element selectors, page associations, and practice actions
const OB_STEPS = [
  {
    t: '\u067e\u0631\u0648\u0698\u0647\u200c\u0647\u0627',
    i: 'folder',
    page: 'projects',
    selector: '[data-go="projects"]',
    a: '\u0647\u0631 \u0633\u0627\u062e\u062a\u0645\u0627\u0646 \u06cc\u0627 \u06a9\u0627\u0631 \u0633\u0627\u062e\u062a\u0645\u0627\u0646\u06cc \u0645\u0633\u062a\u0644\u060c \u06cc\u06a9 \u00ab\u067e\u0631\u0648\u0698\u0647\u00bb \u0627\u0633\u062a.',
    b: '\u0627\u0632 \u0628\u062e\u0634 \u067e\u0631\u0648\u0698\u0647\u200c\u0647\u0627\u060c \u067e\u0631\u0648\u0698\u0647 \u062c\u062f\u06cc\u062f \u0628\u0633\u0627\u0632\u06cc\u062f \u06cc\u0627 \u0628\u0627 \u00ab\u062a\u06a9\u062b\u06cc\u0631 \u0633\u0627\u062e\u0627\u0631\u00bb \u0647\u0645\u0627\u0646 \u0627\u0648\u0633\u0627\u0647\u0627 \u0648 \u0634\u0627\u06af\u0631\u062f\u0647\u0627 \u0628\u0639\u062f\u06cc \u0628\u0622\u0646 \u0644\u0645\u0633 \u0628\u06cc\u0646 \u067e\u0631\u0648\u0698\u0647\u200c\u0647\u0627 \u062c\u0627\u0628\u0647\u200c\u062c\u0627 \u0645\u06cc\u200c\u0634\u0648\u062f.',
    c: '\u062d\u0633\u0627\u0628\u200c\u0647\u0627 \u0647\u0644\u06af\u0632 \u0628\u0627 \u0647\u0645 \u0642\u0627\u0637\u06cc \u0646\u0645\u06cc\u200c\u0634\u0648\u062f\u061b \u0633\u0648\u062f \u0648 \u062a\u0631\u0627\u0632 \u0647\u0644 \u067e\u0631\u0648\u0698\u0647 \u062c\u062f\u0627\u06af\u0627\u0646\u0647 \u0645\u062d\u0627\u0633\u0628\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f.',
    practice: null
  },
  {
    t: '\u0631\u0627\u0647\u0646\u0645\u0627 \u0648 \u062f\u0627\u0634\u0628\u0648\u0631\u062f',
    i: 'home',
    page: 'dashboard',
    selector: '[data-go="dashboard"]',
    a: '\u062f\u0627\u0634\u0628\u0648\u0631\u062f \u0646\u0645\u0627\u06cc \u06a9\u0644\u06cc \u0627\u0648\u0636\u0627\u0639 \u06a9\u0627\u0631 \u0627\u0633\u062a: \u0648\u0627\u0631\u06cc\u0632\u06cc\u060c \u0647\u0632\u06cc\u0646\u0647\u060c \u062f\u0633\u062a\u0645\u0632\u062f \u0648 \u0645\u0627\u0646\u062f\u0647 \u0642\u0627\u0628\u0644 \u062a\u0642\u0633\u06cc\u0645.',
    b: '\u06a9\u0627\u0631\u062a\u200c\u0647\u0627 \u0631\u0627 \u0644\u0645\u0633 \u06a9\u0646\u06cc\u062f \u062a\u0627 \u0641\u0631\u0645\u0648\u0644 \u0647\u0644 \u0639\u062f\u0647 \u0628\u0627\u0632 \u0634\u0648\u062f. \u0646\u0645\u0648\u062f\u0627\u0631\u0647\u0627 \u0633\u0647\u0645 \u0647\u0644 \u0646\u0641\u0648 \u0648 \u0631\u0648\u0646\u062f \u0646\u0642\u062f\u06cc\u0646\u06af\u06cc \u0631\u0627 \u0646\u0634\u0627\u0646 \u0645\u06cc\u200c\u062f\u0647\u0646\u062f.',
    c: '\u0641\u0642\u0637 \u0646\u0645\u0627\u06cc\u0634 \u0627\u0633\u062a \u0648 \u0686\u06cc\u0632\u06cc \u0631\u0627 \u062a\u063a\u06cc\u06cc\u0631 \u0646\u0645\u06cc\u200c\u062f\u0647\u0646\u061b \u0627\u0645\u0627 \u062c\u0645\u0639\u062c\u0628\u0646\u062f\u06cc \u0647\u0645\u0647 \u0628\u062e\u0634\u200c\u0647\u0627\u0633\u062a.',
    practice: null
  },
  {
    t: '\u06a9\u0627\u0631\u0628\u0631\u0627\u0646',
    i: 'users',
    page: 'users',
    selector: '[data-go="users"]',
    a: '\u0627\u06cc\u0646\u062c\u0627 \u0627\u0648\u0633\u062a\u0627\u0647\u0627\u060c \u0634\u0627\u06af\u0631\u062f\u0647\u0627 \u0648 \u067e\u0631\u0633\u0646\u0644 \u0633\u0627\u06cc\u0631 (\u0645\u062b\u0644 \u06a9\u0627\u0631\u06af\u0631 \u0633\u0627\u062f\u0647) \u0631\u0627 \u062a\u0639\u0631\u06cc\u0641 \u0645\u06cc\u200c\u06a9\u0646\u06cc\u062f.',
    b: '\u0628\u0631\u0627\u06cc \u0627\u0648\u0633\u062a\u0627 \u00ab\u0636\u0631\u06cc\u0628 \u06a9\u0627\u0631\u06a9\u0631\u062f\u00bb \u0645\u06cc\u200c\u06af\u0630\u0627\u0631\u06cc\u062f (\u067e\u06cc\u0634\u200c\u0641\u0631\u0636 \u06f1). \u0634\u0627\u06af\u0631\u062f \u0648 \u067e\u0631\u0633\u0646\u0644 \u062f\u0633\u062a\u0645\u0632\u062f \u0631\u0648\u0632\u0627\u0646\u0647 \u0645\u06cc\u200c\u06af\u06cc\u0631\u0646\u062f.',
    c: '\u0627\u0648\u0633\u062a\u0627\u0647\u0627 \u0628\u0647 \u0646\u0633\u0628\u062a \u06a9\u0627\u0631\u06a9\u0631\u062f \u00d7 \u0636\u0631\u06cc\u0628 \u062f\u0631 \u0633\u0648\u062f \u0634\u0646\u0627\u0646 \u0631\u0627 \u0641\u0642\u0637 \u0637\u0644\u0628 \u062f\u0633\u062a\u0645\u0632\u062f \u062a\u063e\u062f\u0627\u0644 \u0645\u06cc\u200c\u0634\u0648\u062f.',
    practice: { type: 'action', text: '\u062a\u0633\u0644 \u0627\u0648\u0633\u062a\u0627 \u062c\u062f\u06cc\u062f \u06a9\u0646\u06cc\u062f', action: () => crudAdd('users') }
  },
  {
    t: '\u062f\u0633\u062a\u0645\u0632\u062f\u0647\u0627',
    i: 'layers',
    page: 'wages',
    selector: '[data-go="wages"]',
    a: '\u0646\u0631\u062e \u0631\u0648\u0632\u0627\u0646\u0647 \u0647\u0631 \u0634\u0627\u06af\u0631\u062f \u06cc\u0627 \u067e\u0631\u0633\u0646\u0644 \u0631\u0627 \u0628\u0627 \u00ab\u062a\u0627\u0631\u06cc\u062e \u0634\u0648\u0639 \u0627\u0639\u062a\u0628\u0627\u0631\u00bb \u062b\u0628\u062a \u0645\u06cc\u200c\u06a9\u0646\u06cc\u062f.',
    b: '\u0627\u06af\u0631 \u0646\u0631\u062e \u0639\u0648\u0636 \u0634\u062f\u060c \u0646\u0631\u062e \u062c\u062f\u06cc\u062f \u0631\u0627 \u0628\u0627 \u062a\u0627\u0631\u06cc\u062e \u062c\u062f\u06cc\u062f \u0627\u0636\u0627\u0641\u0647 \u06a9\u0646\u06cc\u062f\u061b \u0646\u0631\u062e \u0642\u062f\u06cc\u0645\u06cc \u067e\u0627\u06a9 \u0646\u0645\u06cc\u200c\u0634\u0648\u062f.',
    c: '\u0647\u0631 \u0631\u0648\u0632 \u06a9\u0627\u0631\u06a9\u0631\u062f \u0628\u0627 \u0646\u0632\u062f\u06cc\u06a9\u200c\u062a\u0631\u06cc\u0646 \u0646\u0631\u062e \u0642\u0628\u0644 \u0627\u0632 \u0647\u0645\u0627\u0646 \u0631\u0648\u0632 \u062d\u0633\u0627\u0628 \u0645\u06cc\u200c\u0634\u0648\u062f\u061b \u067e\u0633 \u062f\u0633\u062a\u0645\u0632\u062f \u06af\u0630\u0634\u0627\u0647 \u062e\u0631\u0627\u0628 \u0646\u0645\u06cc\u200c\u0634\u0648\u062f.',
    practice: { type: 'action', text: '\u0627\u0636\u0627\u0641\u0647 \u0646\u0631\u062e \u062c\u062f\u06cc\u062f \u06a9\u0646\u06cc\u062f', action: () => crudAdd('wages') }
  },
  {
    t: '\u062d\u0636\u0648\u0631 \u0648 \u063a\u06cc\u0627\u0628',
    i: 'calendar',
    page: 'attendance',
    selector: '[data-go="attendance"]',
    a: '\u062b\u0628\u062a \u062f\u0642\u06cc\u0642 \u06a9\u0627\u0631\u06a9\u0631\u062f \u0647\u0631 \u0631\u0648\u0632: \u06a9\u0627\u0645\u0644 (\u06f8 \u0633\u0627\u0639\u062a)\u060c \u0646\u0635\u0641\u0647 (\u06f4 \u0633\u0627\u0639\u062a)\u060c \u0633\u0627\u0639\u062a\u06cc \u06cc\u0627 \u063a\u0627\u06cc\u0628.',
    b: '\u062f\u0631 \u0645\u0648\u0622\u0644 \u0628\u0627 \u062f\u06a9\u0645\u0647\u200c\u0647\u0627\u06cc \u0628\u0632\u0631\u06af\u060c \u062f\u0631 \u0645\u0627\u062a\u0631\u0633 \u0628\u0627 \u06cc\u06a9 \u0644\u0645\u0633 (\u0686\u0631\u062e\u0634 \u0648\u0636\u0639\u06cc\u062a) \u06cc\u0627 \u0646\u06af\u0647\u200c\u062f\u0627\u0634\u062a\u0646 \u0628\u0631\u0627\u06cc \u0633\u0627\u0639\u062a \u062f\u0642\u06cc\u0642. \u0633\u0627\u0639\u062a \u0628\u06cc\u0634\u062a\u0631 \u0627\u0632 \u06f8 \u0627\u0636\u0627\u0641\u0647\u200c\u06a9\u0627\u0631 \u0627\u0633\u062a.',
    c: '\u067e\u0627\u06cc\u0647 \u0645\u062d\u0627\u0633\u0628\u0647 \u062f\u0633\u062a\u0645\u0632\u062f \u0634\u0627\u06af\u0631\u062f\u0627\u0646 \u0648 \u0633\u0647\u0645 \u0627\u0648\u0633\u062a\u0627\u0646\u0627\u0633\u062a. \u0627\u0636\u0627\u0641\u0647\u200c\u06a9\u0627\u0631 \u0628\u0627 \u0636\u0631\u06cc\u0628 \u062a\u0646\u0638\u0627\u0644 (\u067e\u06cc\u0634\u200c\u0641\u0631\u0636 \u06f1\u066b\u06f4) \u062d\u0633\u0627\u0628 \u0645\u06cc\u200c\u0634\u0648\u062f.',
    practice: { type: 'action', text: '\u062b\u0628\u062a \u0627\u0645\u0631\u0648\u0632 \u062d\u0636\u0648\u0631', action: () => markAllPresent(jTodayStr()) }
  },
  {
    t: '\u0648\u0627\u0631\u06cc\u0632\u06cc\u200c\u0647\u0627',
    i: 'wallet',
    page: 'receipts',
    selector: '[data-go="receipts"]',
    a: '\u067e\u0648\u0644\u06cc \u06a9\u0647 \u0627\u0632 \u06a9\u0627\u0631\u0641\u0645\u0627 \u062f\u0631\u06cc\u0627\u0641\u062a \u0645\u06cc\u200c\u06a9\u0646\u0646\u062f.',
    b: '\u0647\u0631 \u0648\u0627\u0631\u06cc\u0632\u06cc \u06cc\u06a9 \u0628\u0627\u0632\u0647 \u062a\u0627\u0631\u06cc\u062e \u0648 \u0645\u0628\u0644\u063a \u062f\u0627\u0631\u062f\u061b \u0645\u0628\u0644\u063a \u0632\u06cc\u0631 \u0641\u06cc\u0644\u062f \u0628\u0647 \u062d\u0645\u0648\u0644 \u0646\u0648\u0634\u062a\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f \u062a\u0627 \u0627\u0634\u062a\u0628\u0627\u0647 \u0646\u0634\u0648\u062f.',
    c: '\u0645\u062c\u0645\u0648\u0639 \u0648\u0627\u0631\u06cc\u0632\u06cc\u200c\u0647\u0627 \u0646\u0642\u0637\u0647 \u0634\u0648\u0639 \u0633\u0648\u062f \u062a\u0642\u0633\u06cc\u0645 \u0627\u0633\u062a.',
    practice: { type: 'action', text: '\u0627\u0636\u0627\u0641\u0647 \u0648\u0627\u0631\u06cc\u0632 \u062c\u062f\u06cc\u062f \u06a9\u0646\u06cc\u062f', action: () => crudAdd('receipts') }
  },
  {
    t: '\u0647\u0632\u06cc\u0646\u0647\u200c\u0647\u0627 \u0648 \u062f\u0633\u062a\u0647\u200c\u0647\u0627',
    i: 'cart',
    page: 'expenses',
    selector: '[data-go="expenses"]',
    a: '\u0647\u0631 \u062e\u0631\u062c\u06cc \u06a9\u0647 \u0628\u0631\u0627\u06cc \u06a9\u0627\u0631 \u0634\u062f\u0647\u061b \u0628\u0627 \u062f\u0633\u062a\u0647\u200c\u0628\u0646\u062f\u06cc \u0645\u062e\u0644 \u0645\u0635\u0627\u0644\u062d\u060c \u062d\u0644 \u0648 \u0627\u0628\u0632\u0627\u0631.',
    b: '\u0627\u06af\u0631 \u0627\u0632 \u0635\u0646\u062f\u0648\u0642 \u067e\u0631\u062f\u0627\u062e\u062a \u0634\u062f\u0647 \u00ab\u0645\u0634\u062a\u0631\u0640\u00bb \u0628\u0632\u0646\u06cc\u062f\u061b \u0627\u06af\u0631 \u0627\u0648\u0633\u062a\u0627 \u0627\u0632 \u062c\u06cc\u0628 \u0627\u0644\u0646 \u0648 \u0645\u0627\u0646\u062f\u0647 \u0627\u0646\u062a\u062e\u0627\u0628 \u06a9\u0646\u06cc\u062f.',
    c: '\u0647\u0632\u06cc\u0646\u0647 \u0645\u0634\u062a\u0631\u06a9 \u0627\u0632 \u0633\u0648\u062f \u06a9\u0645 \u0645\u06cc\u200c\u0634\u0648\u062f. \u0647\u0632\u06cc\u0646\u0647 \u0634\u062e\u0635\u06cc \u0627\u0648\u0633\u062a\u0627 \u0628\u0647 \u062e\u0648\u062f \u0628\u0631\u0645\u06cc\u06af\u06cc\u062f \u0648 \u0628\u06cc\u0646 \u0627\u0648\u0633\u062a\u0627\u0647\u0627 \u062a\u0642\u0633\u06cc\u0645 \u0645\u06cc\u200c\u0634\u0648\u062f.',
    practice: { type: 'action', text: '\u0627\u0636\u0627\u0641\u0647 \u0647\u0632\u06cc\u0646\u0647 \u062c\u062f\u06cc\u062f \u06a9\u0646\u06cc\u062f', action: () => crudAdd('expenses') }
  },
  {
    t: '\u067e\u0631\u062f\u0627\u062e\u062a\u06cc \u0634\u0627\u06af\u0631\u062f\u0647\u0627',
    i: 'receipt',
    page: 'payouts',
    selector: '[data-go="payouts"]',
    a: '\u067e\u0648\u0644 \u0646\u0642\u062f\u06cc \u06a9\u0647 \u0628\u0647 \u0634\u0627\u06af\u0631\u062f \u06cc\u0627 \u067e\u0631\u0633\u0646\u0644 \u062f\u0627\u062f\u0647\u200c\u0627\u06cc\u062f.',
    b: '\u0647\u0631 \u0628\u0627\u0631 \u067e\u0631\u062f\u0627\u062e\u062a \u0631\u0627 \u0628\u0627 \u062a\u0627\u0631\u06cc\u062e \u0648 \u0645\u0628\u0644\u063a \u062b\u0628\u062a \u06a9\u0646\u06cc\u062f.',
    c: '\u0627\u0632 \u0637\u0644\u0628 \u0647\u0645\u0627\u0646 \u0646\u0641\u0631 \u06a9\u0645 \u0645\u06cc\u200c\u0634\u0648\u062f \u0648 \u0645\u0627\u0646\u062f\u0647 \u062d\u0633\u0627\u0628\u0634 \u062f\u0631 \u062f\u0627\u0634\u0628\u0648\u0631\u062f \u0628\u0647\u200c\u0631\u0648\u0632 \u0627\u0633\u062a. \u0627\u06af\u0631 \u0628\u06cc\u0634\u062a\u0631 \u0628\u062f\u0647\u06cc\u062f\u060c \u00ab\u0627\u0636\u0627\u0641\u0647\u200c\u067e\u0631\u062f\u0627\u062e\u062a\u00bb \u0647\u0634\u062f\u0627\u0631 \u0645\u06cc\u200c\u06af\u06cc\u0631\u062f.',
    practice: { type: 'action', text: '\u0627\u0636\u0627\u0641\u0647 \u067e\u0631\u062f\u0627\u062e\u062a \u062c\u062f\u06cc\u062f \u06a9\u0646\u06cc\u062f', action: () => crudAdd('payouts') }
  },
  {
    t: '\u0627\u0646\u062a\u0642\u0627\u0644 \u0628\u06cc\u0646 \u0627\u0648\u0633\u062a\u0627\u0646',
    i: 'transfer',
    page: 'transfers',
    selector: '[data-go="transfers"]',
    a: '\u067e\u0631\u062f\u0627\u062e\u062a \u0645\u0633\u062a\u0642\u06cc\u0645 \u06cc\u06a9 \u0627\u0648\u0633\u062a\u0627 \u0628\u0647 \u0627\u0648\u0633\u062a\u0627\u06cc \u062f\u06cc\u06af\u0631\u060c \u06cc\u0627 \u067e\u06cc\u0634\u200c\u0628\u0631\u062f\u0627\u0634\u062a \u0627\u0648\u0633\u062a\u0627 \u0627\u0632 \u0635\u0646\u062f\u0648\u0642.',
    b: '\u0646\u0648\u0639 \u00ab\u0627\u0646\u062a\u0642\u0627\u0644\u00bb \u0631\u0627 \u0628\u0627 \u067e\u0631\u062f\u0627\u062e\u062a\u06cc\u0620\u06a9\u0646\u0646\u062f\u0647\u0627 \u0648 \u062f\u0631\u06cc\u0627\u0641\u062a\u06cc\u0620\u06a9\u0646\u0646\u062f\u0647\u0627 \u062b\u0628\u062a \u06a9\u0646\u06cc\u062f\u061b \u0628\u0631\u0627\u06cc \u0628\u0631\u062f\u0627\u0634\u062a \u0627\u0632 \u0635\u0646\u062f\u0648\u0642 \u0646\u0648\u0639 \u00ab\u067e\u06cc\u0634\u200c\u0628\u0631\u062f\u0627\u0634\u062a\u00bb \u0631\u0627 \u0628\u0632\u0646\u06cc\u062f.',
    c: '\u062a\u0633\u0648\u06cc\u0647 \u062f\u0627\u062e\u0644 \u0627\u0633\u062a \u0648 \u062f\u0631\u0622\u0645\u062f \u06a9\u0627\u0631\u06af\u0627\u0646 \u0631\u0627 \u062a\u063a\u06cc\u06cc\u0631 \u0646\u0645\u06cc\u200c\u062f\u0647\u0646\u061b \u0641\u0642\u0637 \u062a\u0631\u0627\u0632 \u062f\u0648 \u0627\u0648\u0633\u062a\u0627 \u0631\u0627 \u062c\u0627\u0628\u0647\u200c\u062c\u0627 \u0645\u06cc\u200c\u06a9\u0646\u0646\u062f.',
    practice: { type: 'action', text: '\u0627\u0636\u0627\u0641\u0647 \u0627\u0646\u062a\u0642\u0627\u0644 \u062c\u062f\u06cc\u062f \u06a9\u0646\u06cc\u062f', action: () => crudAdd('transfers') }
  },
  {
    t: '\u067e\u0627\u062f\u0627\u0634\u060c \u062c\u0631\u06cc\u0645\u0647 \u0648 \u0645\u0633\u0627\u0639\u062f\u0647',
    i: 'bolt',
    page: 'adjustments',
    selector: '[data-go="adjustments"]',
    a: '\u0627\u0642\u0644\u0627\u0645 \u0645\u0633\u062a\u0642\u0644 \u0627\u0632 \u062d\u0636\u0648\u0631 \u0648 \u063a\u06cc\u0627\u0628.',
    b: '\u067e\u0627\u062f\u0627\u0634 \u0648 \u062c\u0631\u06cc\u0645\u0647 \u062a\u0631\u0627\u0632 \u0641\u0631\u062f \u0631\u0627 \u0632\u06cc\u0627\u062f \u0648 \u06a9\u0645 \u0645\u06cc\u200c\u06a9\u0646\u0646\u062f\u061b \u0645\u0633\u0627\u0639\u062f\u0647 \u067e\u0648\u0644 \u0646\u0642\u062f \u0641\u0648\u0631\u06cc \u0627\u0632 \u0635\u0646\u062f\u0648\u0642 \u0627\u0633\u062a\u061b \u00ab\u062a\u0633\u0648\u06cc\u0647 \u0646\u0642\u062f\u06cc\u00bb \u0628\u0631\u0627\u06cc \u0627\u0648\u0633\u062a\u0627\u06cc \u0628\u062f\u0647\u06a9\u0627\u0631 \u0627\u0633\u062a.',
    c: '\u0628\u062f\u0648\u0646 \u062f\u0633\u062a \u0632\u062f\u0646 \u0628\u0647 \u062d\u0636\u0648\u0631 \u0648 \u063a\u06cc\u0627\u0628\u060c \u062f\u0633\u062a\u0645\u0632\u062f \u06cc\u0627 \u0633\u0647\u0645 \u0641\u0631\u062f \u0631\u0627 \u062a\u0639\u062f\u06cc\u0644 \u0645\u06cc\u200c\u06a9\u0646\u0646\u062f.',
    practice: { type: 'action', text: '\u0627\u0636\u0627\u0641\u0647 \u062a\u0639\u062f\u06cc\u0644 \u062c\u062f\u06cc\u062f \u06a9\u0646\u06cc\u062f', action: () => crudAdd('adjustments') }
  },
  {
    t: '\u06af\u0632\u0627\u0631\u0634\u200c\u0647\u0627 \u0648 \u0633\u0646\u062c\u0634 \u0633\u0644\u0627\u0645\u062a',
    i: 'shield',
    page: 'health',
    selector: '[data-go="health"]',
    a: '\u062e\u0631\u0648\u062c\u06cc PDF\u060c \u0627\u06a9\u0633\u0644 \u0648 \u062a\u0635\u0648\u06cc\u0644 \u0635\u0648\u0631\u062a\u200c\u062d\u0633\u0627\u0628 \u0647\u0644 \u0646\u0641\u0631\u060c \u0628\u0647\u200c\u0639\u0644\u0627\u0648\u0647 \u0628\u0631\u0633\u06cc \u062e\u0648\u062f\u06a9\u0627\u0631 \u062e\u0637\u0627\u0647\u0647\u0627.',
    b: '\u0642\u0628\u0644 \u0627\u0632 \u062a\u0633\u0648\u06cc\u0647\u060c \u00ab\u0633\u0646\u062c\u0634 \u0633\u0644\u0627\u0645\u062a \u062f\u0627\u062f\u0647\u00bb \u0631\u0627 \u0627\u062c\u0631\u0627 \u06a9\u0646\u06cc\u062f \u062a\u0627 \u0646\u0631\u062e\u200c\u0647\u0627\u06cc \u062c\u0627\u0627\u0641\u062a\u0627\u062f\u0647\u060c \u0631\u06a9\u0648\u0631\u062f\u0647\u0627\u06cc \u06cc\u062a\u0644 \u0648 \u0645\u0628\u0627\u0644\u063a \u063a\u0644\u0637 \u067e\u06cc\u062f\u0627 \u0634\u0648\u062f.',
    c: '\u0627\u0634\u062a\u0628\u0627\u0647\u200c\u0647\u0627 \u0642\u0628\u0644 \u0627\u0632 \u062a\u0642\u0633\u06cc\u0645 \u067e\u0648\u0644 \u067e\u06cc\u062f\u0627 \u0645\u06cc\u200c\u0634\u0648\u062f\u060c \u0646\u0647 \u0627\u0632 \u0622\u0646.',
    practice: null
  },
  {
    t: '\u062a\u0646\u0638\u06cc\u0645\u0627\u062a \u0648 \u0627\u0645\u0646\u06cc\u062a',
    i: 'settings',
    page: 'settings',
    selector: '[data-go="settings"]',
    a: '\u0645\u0628\u0646\u0627\u06cc \u0633\u0648\u062f\u060c \u0636\u0631\u06cc\u0628 \u0627\u0636\u0627\u0641\u0647\u200c\u06a9\u0627\u0631\u060c \u067e\u0648\u0633\u062a\u0647\u060c \u067e\u0634\u062a\u06cc\u0628\u0627\u0646\u200c\u06af\u06cc\u0631\u06cc \u0648 \u0642\u0641\u0644 \u0645\u0627\u0644\u06cc.',
    b: '\u062d\u062a\u0645\u0627\u064b \u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u06a9\u0627\u0645\u0644 \u0631\u0627 \u062e\u0627\u0644 \u0627\u0632 \u06af\u0648\u0634\u06cc \u0646\u0627\u0644\u06cc. \u0628\u0639\u062f \u0627\u0632 \u062a\u0633\u0648\u06cc\u0647 \u0646\u0647\u0627\u06cc\u06cc\u060c \u00ab\u0642\u0641\u0644 \u062f\u0648\u0631\u0647 \u0645\u0627\u0644\u06cc\u00bb \u0631\u0627 \u0631\u0648\u0634\u0646 \u06a9\u0646\u06cc\u062f.',
    c: '\u0642\u0641\u0644 \u0645\u0627\u0644\u06cc \u062c\u0644\u0648\u06cc \u0647\u0631 \u062a\u063a\u06cc\u06cc\u0631 \u062a\u0635\u0627\u0641\u0645\u06cc \u0631\u0627 \u0645\u06cc\u200c\u06af\u06cc\u0631\u062f \u0648 \u067e\u0634\u062a\u06cc\u0628\u0627\u0646\u200c\u0647\u0627 \u0627\u0632 \u062f\u0633\u062a \u0631\u0641\u062a\u0646 \u0627\u0637\u0644\u0627\u0639\u0627\u062a \u0631\u0627 \u062c\u0628\u0644\u0627\u0646 \u0645\u0648\u0646\u0645\u0646.',
    practice: null
  }
];

// Enhanced Onboarding State
const OB = { step: 0, done: false, tourActive: false, highlightedElement: null };

// Persist onboarding state
function persistOnboarding(v) { 
  S.onboarding = v; 
  saveState(); 
  window.saveFlush(); 
}

// Check if onboarding should be shown
function maybeShowOnboarding() { 
  if (!S || S.onboarding) return; 
  showOnboardingIntro(); 
}

// Show the initial onboarding introduction
function showOnboardingIntro() {
  OB.done = false;
  modal(`<div class="ob-icon">${ico('help', 34)}</div><h2>\u0628\u0647 \u0627\u0633\u062a\u0627\u06cc\u0627\u0631 \u062e\u0648\u0634 \u0622\u0645\u062f\u06cc\u062f</h2>
    <p class="dim" style="margin-bottom:16px">\u0627\u0633\u062a\u0627\u06cc\u0627\u0631 \u062f\u0641\u062a\u0631 \u062d\u0633\u0627\u0628 \u06a9\u0627\u0631\u06af\u0627\u0647 \u0634\u0645\u0627\u0633\u062a\u061b \u0628\u062f\u0648\u0646 \u0627\u06cc\u0646\u062a\u0631\u0646\u062a \u0648 \u0641\u0642\u0637 \u0631\u0648\u06cc \u0647\u0645\u0646\u0646\u062f. <b>\u0628\u0631\u0627\u06cc \u0627\u0633\u062a\u0641\u0627\u062f \u0627\u0632 \u0628\u0631\u0646\u0627\u0645\u0647 \u0622\u0645\u0648\u0632\u0634 \u0644\u0627\u0632\u0645 \u062f\u0627\u0631\u06cc\u062f\u061f</b> \u0622\u0645\u0648\u0632\u0634 \u06f1\u06f2 \u0645\u062d\u0644\u0647 \u06a9\u0648\u062a\u0627\u0647 \u0627\u0633\u062a \u0648 \u0647\u0644 \u0648\u0642\u062a \u062e\u0648\u0627\u0647\u0627 \u0648 \u0622\u0645\u0645\u0627\u0645\u0645 \u062f\u0627\u0631\u06cc\u0645\u060c \u062a\u0645\u0648\u0627\u0646\u00d7\u0646\u0645\u0627\u0645\u06cc\u0645\u06cc</p>
    <div class="stack"><button class="btn btn-primary" data-y>\u0628\u0644\u0647\u060c \u0622\u0645\u0648\u0632\u0634 \u0631\u0627 \u0634\u0648\u0639 \u06a9\u0646</button><button class="btn" data-n>\u0641\u0639\u0644\u0627\u064b \u0628\u062f\u0648\u0646 \u0622\u0645\u0648\u0632\u0634</button></div>`,
    (sh, m) => {
      $('[data-y]', sh).onclick = () => { 
        OB.done = true; 
        closeModal(m); 
        OB.step = 0; 
        setTimeout(showObStep, 260); 
      };
      $('[data-n]', sh).onclick = () => { 
        OB.done = true; 
        persistOnboarding('skipped'); 
        closeModal(m); 
        toast('\u0647\u0632 \u0632\u0645\u0627\u0646 \u0628\u062e\u0648\u0627\u0647\u06cc\u062f \u0627\u0632 \u00ab\u0631\u0627\u0647\u0646\u0645\u0627 \u0648 \u0622\u0645\u0648\u0632\u0634\u00bb \u0634\u0631\u0648\u0639 \u06a9\u0646\u06cc\u062f'); 
      };
    }, 
    null, 
    { 
      label: '\u062e\u0648\u0634 \u0622\u0645\u062f\u06cc\u062f', 
      onClose: () => { if (!OB.done) persistOnboarding('skipped'); } 
    }
  );
}

// Start onboarding from beginning
function startOnboarding() { 
  OB.step = 0; 
  OB.tourActive = false; 
  closeAllModals(); 
  setTimeout(showObStep, 120); 
}

// Start guided tour with element highlighting
function startGuidedTour() { 
  OB.step = 0; 
  OB.tourActive = true; 
  closeAllModals(); 
  setTimeout(showGuidedStep, 120); 
}

// Show individual onboarding step
function showObStep() { 
  const i = OB.step, s = OB_STEPS[i], last = i === OB_STEPS.length - 1, pct = Math.round((i + 1) / OB_STEPS.length * 100);
  
  modal(`<div class="row between dim" style="font-size:12.5px"><span>\u06af\u0627\u0645 <b class="num">${i + 1}</b> \u0627\u0632 ${OB_STEPS.length}</span><span class="num">${pct}%</span></div>
    <div class="ob-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <div class="ob-icon">${ico(s.i, 32)}</div><h2>${s.t}</h2>
    <div class="ob-q"><b>\u0627\u06cc\u0646 \u0628\u062e\u0634 \u0686\u06cc\u0633\u062a\u061f</b><br>${s.a}</div><div class="ob-q"><b>\u0686\u0637\u0648\u0631 \u06a9\u0627\u0631 \u0645\u06cc\u200c\u06a9\u0646\u0646\u062f\u061f</b><br>${s.b}</div><div class="ob-q"><b>\u0686\u0647 \u0627\u062b\u0631\u06cc \u062f\u0631 \u062d\u0633\u0627\u0628 \u062f\u0627\u0631\u062f\u061f</b><br>${s.c}</div>
    ${s.practice ? `<div class="ob-practice" style="margin:12px 0;background:var(--bg-elev2);padding:12px;border-radius:12px"><b style="color:var(--accent)">\u062a\u0645\u0631\u06cc\u0646 \u062e\u0648\u062f\u06a9\u0627\u0646:</b> <button class="btn btn-primary btn-sm" data-practice>${s.practice.text}</button></div>` : ''}
    <div class="row wrap" style="margin-top:14px"><button class="btn" data-prev ${i === 0 ? 'disabled' : ''}>\u0642\u0628\u0644\u06cc</button><button class="btn btn-ghost" data-skip>\u0631\u062f \u06a9\u0644\u062f\u0646 \u0627\u06cc\u0646 \u0645\u062d\u0644\u0647</button><span class="grow"></span><button class="btn btn-primary" data-next>${last ? '\u067e\u0627\u06cc\u0627\u0646 \u0622\u0645\u0648\u0632\u0634' : '\u0628\u0639\u062f\u06cc'}</button></div>
    <div style="text-align:center;margin-top:8px"><button class="btn btn-ghost btn-sm" data-all>\u0631\u062f \u06a9\u0644\u062f\u0646 \u06a9\u0644 \u0622\u0645\u0648\u0632\u0634</button></div>`,
    (sh, m) => {
      const to = n => { 
        OB.done = true; 
        closeModal(m); 
        OB.step = n; 
        if (n >= OB_STEPS.length) { 
          persistOnboarding('completed'); 
          toast('\u0622\u0645\u0648\u0632\u0634 \u062a\u0645\u0627\u0645 \u0634\u062f. \u0645\u0648\u0641\u0642 \u0628\u0627\u0634\u06cc\u062f!', 'ok'); 
        } else setTimeout(showObStep, 220); 
      };
      $('[data-prev]', sh).onclick = () => to(i - 1); 
      $('[data-next]', sh).onclick = () => to(i + 1); 
      $('[data-skip]', sh).onclick = () => to(i + 1);
      $('[data-all]', sh).onclick = () => { 
        OB.done = true; 
        if (!S.onboarding) persistOnboarding('skipped'); 
        closeModal(m); 
        toast('\u0622\u0645\u0648\u0632\u0634 \u0628\u0633\u062a\u0647 \u0634\u062f'); 
      };
      if (s.practice) {
        $('[data-practice]', sh).onclick = () => {
          closeModal(m);
          s.practice.action();
          toast('\u062a\u0645\u0631\u06cc\u0646 \u062e\u0648\u062f\u06a9\u0627\u0646 \u0628\u0627 \u0645\u0648\u0641\u0642\u06cc\u062a \u0627\u0646\u062c\u0627\u0645 \u0634\u062f!', 'ok');
          setTimeout(() => showObStep(), 500);
        };
      }
    }, 
    null, 
    { 
      label: '\u0622\u0645\u0648\u0632\u0634 \u06af\u0627\u0645 ' + (i + 1), 
      onClose: () => { 
        if (!OB.done && !S.onboarding) persistOnboarding('skipped'); 
        OB.done = false; 
      } 
    }
  );
}

// Show guided tour step with element highlighting
function showGuidedStep() { 
  const i = OB.step, s = OB_STEPS[i], last = i === OB_STEPS.length - 1, pct = Math.round((i + 1) / OB_STEPS.length * 100);
  
  // Remove previous highlight
  if (OB.highlightedElement) {
    OB.highlightedElement.classList.remove('ob-highlight');
    OB.highlightedElement = null;
  }
  
  // Find and highlight the element
  const targetElement = s.selector ? document.querySelector(s.selector) : null;
  if (targetElement) {
    targetElement.classList.add('ob-highlight');
    OB.highlightedElement = targetElement;
    // Scroll to element
    targetElement.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
  }
  
  modal(`<div class="row between dim" style="font-size:12.5px"><span>\u06af\u0627\u0645 <b class="num">${i + 1}</b> \u0627\u0632 ${OB_STEPS.length}</span><span class="num">${pct}%</span></div>
    <div class="ob-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <div class="ob-icon">${ico(s.i, 32)}</div><h2>${s.t}</h2>
    <div class="ob-q"><b>\u0627\u06cc\u0646 \u0628\u062e\u0634 \u0686\u06cc\u0633\u062a\u061f</b><br>${s.a}</div><div class="ob-q"><b>\u0686\u0637\u0648\u0631 \u06a9\u0627\u0631 \u0645\u06cc\u200c\u06a9\u0646\u0646\u062f\u061f</b><br>${s.b}</div><div class="ob-q"><b>\u0686\u0647 \u0627\u062b\u0631\u06cc \u062f\u0631 \u062d\u0633\u0627\u0628 \u062f\u0627\u0631\u062f\u061f</b><br>${s.c}</div>
    ${s.practice ? `<div class="ob-practice" style="margin:12px 0;background:var(--bg-elev2);padding:12px;border-radius:12px"><b style="color:var(--accent)">\u062a\u0645\u0631\u06cc\u0646 \u062e\u0648\u062f\u06a9\u0627\u0646:</b> <button class="btn btn-primary btn-sm" data-practice>${s.practice.text}</button></div>` : ''}
    <div class="row wrap" style="margin-top:14px"><button class="btn" data-prev ${i === 0 ? 'disabled' : ''}>\u0642\u0628\u0644\u06cc</button><button class="btn btn-ghost" data-skip>\u0631\u062f \u06a9\u0645 \u0627\u06cc\u0646 \u0645\u062d\u0644\u0647</button><span class="grow"></span><button class="btn btn-primary" data-next>${last ? '\u067e\u0627\u06cc\u0627\u0646 \u0622\u0645\u0648\u0632\u0634' : '\u0628\u0639\u062f\u06cc'}</button></div>
    <div style="text-align:center;margin-top:8px"><button class="btn btn-ghost btn-sm" data-all>\u0631\u062f \u06a9\u0645 \u0627\u06cc\u0646 \u0645\u062d\u0644\u0647</button></div>`,
    (sh, m) => {
      const to = n => { 
        // Remove highlight before navigating
        if (OB.highlightedElement) {
          OB.highlightedElement.classList.remove('ob-highlight');
          OB.highlightedElement = null;
        }
        OB.done = true; 
        closeModal(m); 
        OB.step = n; 
        if (n >= OB_STEPS.length) { 
          OB.tourActive = false;
          persistOnboarding('completed'); 
          toast('\u062a\u0648\u0631 \u0627\u062f\u0627\u0645\u06cc \u062a\u0645\u0627\u0645 \u0634\u062f. \u0645\u0648\u0641\u0642 \u0628\u0627\u0634\u06cc\u062f!', 'ok'); 
        } else setTimeout(showGuidedStep, 220); 
      };
      $('[data-prev]', sh).onclick = () => to(i - 1); 
      $('[data-next]', sh).onclick = () => to(i + 1); 
      $('[data-skip]', sh).onclick = () => to(i + 1);
      $('[data-all]', sh).onclick = () => { 
        if (OB.highlightedElement) {
          OB.highlightedElement.classList.remove('ob-highlight');
          OB.highlightedElement = null;
        }
        OB.done = true; 
        OB.tourActive = false;
        if (!S.onboarding) persistOnboarding('skipped'); 
        closeModal(m); 
        toast('\u062a\u0648\u0631 \u0628\u0633\u062a\u0647 \u0634\u062f'); 
      };
      if (s.practice) {
        $('[data-practice]', sh).onclick = () => {
          closeModal(m);
          s.practice.action();
          toast('\u062a\u0645\u0631\u06cc\u0646 \u062e\u0648\u062f\u06a9\u0627\u0646 \u0628\u0627 \u0645\u0648\u0641\u0642\u06cc\u062a \u0627\u0646\u062c\u0627\u0645 \u0634\u062f!', 'ok');
          setTimeout(showGuidedStep, 500);
        };
      }
    }, 
    null, 
    { 
      label: '\u062a\u0648\u0631 \u06af\u0627\u0645 ' + (i + 1), 
      onClose: () => { 
        if (OB.highlightedElement) {
          OB.highlightedElement.classList.remove('ob-highlight');
          OB.highlightedElement = null;
        }
        if (!OB.done && !S.onboarding) persistOnboarding('skipped'); 
        OB.done = false; 
        OB.tourActive = false;
      } 
    }
  );
}

// Enhanced Guide Page
PAGES.guide = box => {
  box.innerHTML = `<div class="card" style="margin-bottom:14px"><div class="row wrap between"><div class="grow"><h3>\u0622\u0645\u0648\u0632\u0634 \u06af\u0627\u0645\u0644 \u0628\u0647\u200c\u0628\u0631\u0646\u0627\u0645\u0647 \u0641\u06f2 \u0645\u062d\u0644\u0647\u060c\u0627\u06cc</h3><p class="dim">\u0647\u0631 \u0628\u062e\u0634 \u0631\u0627 \u0628\u0647 \u0632\u0628\u0627\u0646 \u06a9\u0627\u0631\u06af\u0627\u0647\u06cc \u062a\u0648\u0636\u06cc\u062d \u0645\u06cc\u200c\u062f\u0647\u0646\u060c \u0686\u06cc\u0633\u062a\u060c \u0686\u0637\u0648\u0631 \u06a9\u0627\u0631 \u0645\u06cc\u200c\u06a9\u0646\u0646\u062f \u0648 \u0686\u0647 \u0627\u062b\u0631\u06cc \u062f\u0631 \u062d\u0633\u0627\u0628 \u062f\u0627\u0631\u062f.</p></div><div class="stack"><button class="btn btn-primary" onclick="startOnboarding()">${ico('bolt', 18)} \u0627\u062c\u0631\u0627\u06cc \u062f\u0648\u0622\u0645\u0648\u0632\u0634</button><button class="btn btn-primary" onclick="startGuidedTour()">${ico('target', 18)} \u062a\u0648\u0631 \u0627\u062f\u0627\u0645\u06cc</button></div></div></div>
    <div class="master-grid">${OB_STEPS.map((s, i) => `<div class="card guide-card" data-step="${i}" onclick="go('${s.page}')" style="cursor:pointer">
      <div class="row"><span class="ob-icon" style="width:44px;height:44px;margin:0;border-radius:14px">${ico(s.i, 22)}</span><b>${i + 1}. ${s.t}</b></div>
      <p style="margin-top:8px"><b>\u0686\u06cc\u0633\u062a\u061f</b> ${s.a}</p>
      <p class="dim" style="margin-top:4px"><b>\u0627\u062b\u0631 \u062f\u0631 \u062d\u0633\u0627\u0628:</b> ${s.c}</p>
      ${s.practice ? `<div style="margin-top:8px"><button class="btn btn-sm btn-ghost" onclick="event.stopPropagation();${s.practice.action.name}();">\u062a\u0645\u0631\u06cc\u0646</button></div>` : ''}
    </div>`).join('')}</div>
    <div class="card" style="margin-top:14px"><h3>\u0641\u0631\u0645\u0648\u0644\u200c\u0647\u0627\u06cc \u0627\u0635\u0644\u06cc</h3><ul class="dim" style="margin:0;padding-right:20px"><li>\u0631\u0648\u0632 \u06a9\u0627\u0645\u0644 = \u06f8 \u0633\u0627\u0639\u062a\u061b \u0646\u0635\u0641\u0647 = \u06f4 \u0633\u0627\u0639\u062a\u061b \u0633\u0627\u0639\u062a\u06cc = \u0633\u0627\u0639\u062a \u00f7 \u06f8.</li><li>\u0627\u0636\u0627\u0641\u0647\u200c\u06a9\u0627\u0631: (\u06f8 + \u0633\u0627\u0639\u062a\u060c\u0647\u0627\u06cc \u0627\u0636\u0627\u0641\u0647 \u00d7 \u0636\u0631\u06cc\u0628) \u00f7 \u06f8 \u2014 \u0636\u0631\u06cc\u0628 \u067e\u06cc\u0634\u200c\u0641\u0631\u0636 \u06f1\u066b\u06f4.</li><li>\u0633\u0648\u062f \u0646\u0642\u062f\u06cc = \u0648\u0627\u0631\u06cc\u0632\u06cc \u2212 \u0647\u0632\u06cc\u0646\u0647 \u0645\u0634\u062a\u0631\u06a9 \u2212 \u067e\u0631\u062f\u0627\u062e\u062a\u06cc\u200c\u0647\u0627 \u0648 \u0645\u0633\u0627\u0639\u062f\u0647\u200c\u0647\u0627 \u2212 \u067e\u0627\u062f\u0627\u0634 \u0627\u0648\u0633\u062a\u0627 + \u062c\u0631\u06cc\u0645\u0647 \u0627\u0648\u0633\u062a\u0627.</li><li>\u0633\u0648\u062f \u062a\u0639\u0647\u062f\u06cc = \u0648\u0627\u0631\u06cc\u0632\u06cc \u2212 \u0647\u0632\u06cc\u0646\u0647 \u0645\u0634\u062a\u0631\u06a9 \u2212 \u06a9\u0644 \u062f\u0633\u062a\u0645\u0632\u062f \u0627\u0633\u062a\u062d\u0642\u0627\u0642\u06cc \u2212 \u067e\u0627\u062f\u0627\u0634 \u0627\u0648\u0633\u062a\u0627 + \u062c\u0631\u06cc\u0645\u0647 \u0627\u0648\u0633\u062a\u0627.</li><li>\u0633\u0647\u0645 \u0647\u0631 \u0627\u0648\u0633\u062a\u0627 = \u0633\u0648\u062f \u00d7 (\u06a9\u0627\u0631\u06a9\u0631\u062f \u00d7 \u0636\u0631\u06cc\u0628 \u00f7 \u062c\u0645\u0639 \u06a9\u0627\u0631\u06a9\u0631\u062f\u0647\u0627\u06cc \u0646\u0647\u0627\u06cc\u06cc).</li></ul></div>`;
};

/* ---------- settings ---------- */
PAGES.settings = box => {
  const s = P().settings, rec = ENV.recovery, snaps = ENV.snaps;
  box.innerHTML = `${lockBanner()}
    <div class="card"><h3>${ico('settings', 18)} \u062a\u0646\u0638\u06cc\u0645\u0627\u062a \u067e\u0631\u0648\u0698\u0647 \u00ab${esc(P().name)}\u00bb</h3>
      <div class="form-grid"><label class="fld"><span>\u0645\u0628\u0646\u0627\u06cc \u0645\u062d\u0627\u0633\u0628\u0647 \u0633\u0648\u062f</span><select id="sBasis" ${s.locked ? 'disabled' : ''}><option value="cash" ${s.profitBasis === 'cash' ? 'selected' : ''}>\u0646\u0642\u062f\u06cc (\u067e\u06cc\u0634\u200c\u0641\u0631\u0636)</option><option value="commitment" ${s.profitBasis === 'commitment' ? 'selected' : ''}>\u062a\u0639\u0647\u062f\u06cc \u2014 \u062a\u0633\u0648\u06cc\u0647 \u0646\u0647\u0627\u06cc\u06cc</option></select></label>
      <label class="fld"><span>\u0636\u0631\u06cc\u0628 \u0627\u0636\u0627\u0641\u0647\u200c\u06a9\u0627\u0631 (\u0633\u0627\u0639\u062a \u0628\u06cc\u0634 \u0627\u0632 \u06f8)</span><input id="sOt" data-num inputmode="decimal" value="${fa2en(s.overtimeFactor)}" ${s.locked ? 'disabled' : ''}></label>
      <label class="fld"><span>\u067e\u0648\u0633\u062a\u0647</span><select id="sTheme"><option value="system" ${s.theme === 'system' ? 'selected' : ''}>\u062e\u0648\u062f\u06a9\u0627\u0631 (\u0633\u06cc\u0633\u062a\u0645)</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>\u0631\u0648\u0634\u0646 (\u06a9\u0631\u0645)</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>\u062a\u06cc\u0631\u0647</option></select></label>
      <label class="fld"><span>\u0628\u0627\u0632\u0647 \u06af\u0632\u0627\u0631\u0634</span><button class="btn" type="button" onclick="openRangeModal()">${ico('calendar', 18)} ${rangeText({ from: s.rangeFrom, to: s.rangeTo })}</button></label></div>
      <div class="row wrap"><button class="btn ${s.locked ? '' : 'btn-primary'}" onclick="togglePeriodLock()">${ico(s.locked ? 'unlock' : 'lock', 18)} ${s.locked ? '\u0628\u0627\u0632 \u06a9\u0646\u062f\u0646 \u0642\u0641\u0644 \u062f\u0648\u0631\u0647 \u0645\u0627\u0644\u06cc' : '\u0642\u0641\u0644 \u06a9\u0646\u062f\u0646 \u062f\u0648\u0631\u0647 \u0645\u0627\u0644\u06cc'}</button>
      <button class="btn" onclick="renameProject('${P().id}')">${ico('pen', 18)} \u062a\u063a\u06cc\u06cc\u0631 \u0646\u0627\u0645 \u067e\u0631\u0648\u0698\u0647</button></div></div>
    <div class="card" style="margin-top:14px"><h3>${ico('shield', 18)} \u067e\u0634\u062a\u06cc\u0628\u0627\u0646\u200c\u06af\u06cc\u0631\u06cc \u0648 \u0628\u0627\u0632\u06cc\u0627\u0628\u06cc</h3><p class="dim" style="margin-bottom:12px">\u067e\u0634\u062a\u06cc\u0628\u0627\u0646\u200c\u0647\u0627 \u0631\u0627 \u062e\u0627\u0644\u062f \u0627\u0632 \u06af\u0648\u0634\u06cc (\u0627\u06cc\u0645\u06cc\u0644\u060c \u0641\u0636\u0627\u06cc \u0627\u0628\u0631\u06cc \u06cc\u0627 \u0631\u0627\u0645\u0648\u0634) \u0646\u06af\u0647 \u062f\u0627\u0646\u0646\u062f\u061b \u0627\u06af\u0631 \u06af\u0648\u0634\u06cc \u06af\u0635 \u06cc\u0627 \u062e\u0648\u062f\u06a9\u0627\u0631 \u062e\u0637\u0627\u0647\u0627\u060c \u0641\u0642\u0637 \u0647\u0645\u0627\u0646 \u0641\u0627\u0631\u062a\u062a\u0645\u060c \u062d\u0633\u0627\u0628 \u0634\u0645\u0627 \u0631\u0627 \u0628\u0631\u0645\u06cc\u200c\u06af\u0631\u062f\u0647\u0627\u0646\u0646\u062f.</p>
      <div class="row wrap"><button class="btn btn-primary" onclick="exportFullDatabaseJson()">${ico('download', 18)} \u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u06a9\u0627\u0645\u0644 (\u0647\u0645\u0647 \u067e\u0631\u0648\u0698\u0647\u200c\u0647\u0627)</button><button class="btn" onclick="exportProjectJson()">${ico('download', 18)} \u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u067e\u0631\u0648\u0698\u0647 \u0641\u0639\u0627\u0644</button>
      <button class="btn" onclick="pickBackup(true)">${ico('upload', 18)} \u0628\u0627\u0632\u06cc\u0627\u0628\u06cc \u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u06a9\u0627\u0645\u0644</button><button class="btn" onclick="pickBackup(false)">${ico('upload', 18)} \u0648\u0631\u0648\u062f \u067e\u0631\u0648\u0698\u0647 \u0627\u0632 \u0641\u0627\u06cc\u0644</button></div>
      <div class="card" style="margin-top:14px;background:var(--bg-elev2);box-shadow:none"><div class="row wrap between"><div class="grow"><b>\u0646\u0633\u062e\u0647 \u0627\u0645\u0646 \u0627\u0636\u0637\u0631\u06cc\u0645\u06cc</b><div class="dim" style="font-size:13px">${rec ? \`${tsText(rec.ts)} \u2014 ${esc(rec.reason || '')}\` : '\u067e\u06cc\u0634 \u0627\u0632 \u0647\u0631 \u0648\u0631\u0648\u062f \u067e\u0634\u062a\u06cc\u0628\u0627\u0646\u060c \u062d\u0630\u0641 \u06a9\u0627\u0631\u0628\u0631 \u06cc\u0627 \u062d\u0630\u0641 \u067e\u0631\u0648\u0698\u0647 \u0628\u0647\u200c\u0637\u0648\u0631 \u062e\u0648\u062f\u06a9\u0627\u0631 \u0633\u0627\u062e\u062a\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f.'}</div></div>
      <button class="btn" onclick="restoreRecovery()" ${rec ? '' : 'disabled'}>${ico('refresh', 18)} \u0628\u0627\u0632\u06af\u0631\u062f\u0627\u0646\u06cc \u0622\u062e\u0644\u0646 \u0646\u0633\u062e\u0647 \u0627\u0645\u0646</button></div></div>
      <div class="card" style="margin-top:12px;background:var(--bg-elev2);box-shadow:none"><div class="row wrap between"><div class="grow"><b>\u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u062e\u0648\u062f\u06a9\u0627\u0631 \u0686\u0631\u062e\u0634\u06cc (\u06f3 \u0646\u0633\u062e\u0647 \u0622\u062e\u0644)</b></div>
      <select class="inp" id="sAuto" style="width:auto" aria-label="\u0641\u0627\u0635\u0644\u0647 \u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u062e\u0648\u062f\u06a9\u0627\u0631">${[[0, '\u062e\u0627\u0645\u0648\u0634'], [5, '\u0647\u0631 \u06f5 \u062f\u0642\u06cc\u0642\u0647'], [15, '\u0647\u0631 \u06f1\u06f5 \u062f\u0642\u06cc\u0642\u0647'], [30, '\u0647\u0631 \u06f3\u06f0 \u062f\u0642\u06cc\u0642\u0647'], [60, '\u0647\u0631 \u06f6\u06f0 \u062f\u0642\u06cc\u0642\u0647']].map(o => \`<option value="${o[0]}" ${ENV.intervalMin === o[0] ? 'selected' : ''}>${o[1]}</option>\`).join('')}</select></div>
      <div style="margin-top:10px">${snaps.length ? snaps.map((sn, i) => \`<div class="row between" style="padding:6px 0;border-top:1px dashed var(--border)"><span class="num">${tsText(sn.ts)}</span><button class="btn btn-sm" data-snap="${i}">\u0628\u0627\u0632\u06cc\u0627\u0628\u06cc</button></div>\`).reverse().join('') : '<div class="dim" style="font-size:13px">\u0647\u0646\u0648\u0632 \u0646\u0633\u062e\u0647\u200c\u0627\u06cc \u0633\u0627\u062e\u062a\u0647 \u0646\u0634\u062f\u0647 \u0627\u0633\u062a.</div>'}</div>
      <button class="btn btn-sm" style="margin-top:8px" onclick="autoBackupTick(true);toast('\u0646\u0633\u062e\u0647 \u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u0633\u0627\u062e\u062a\u0647 \u0634\u062f','ok');render()">\u0627\u06a9\u0646\u0648\u0646 \u0646\u0633\u062e\u0647 \u0628\u0633\u0627\u0632</button></div></div>
    <div class="card" style="margin-top:14px"><h3>${ico('help', 18)} \u0633\u0627\u06cc\u0631</h3><div class="row wrap"><button class="btn" onclick="startOnboarding()">\u0627\u062c\u0631\u0627\u06cc \u062f\u0648\u0622\u0645\u0648\u0632\u0634</button><button class="btn" onclick="startGuidedTour()">\u062a\u0648\u0631 \u0627\u062f\u0627\u0645\u06cc</button><button class="btn" onclick="loadSampleProject()">\u0633\u0627\u062e\u062a \u067e\u0631\u0648\u0698\u0647 \u0646\u0645\u0648\u0646\u0647</button>
      <button class="btn btn-danger" onclick="resetProjectData()">${ico('trash', 18)} \u067e\u0627\u06a9\u200c\u06a9\u0631\u062f\u0646 \u062f\u0627\u062f\u0647\u060c\u0647\u0627\u06cc \u0645\u0627\u0644\u06cc \u067e\u0631\u0648\u0698\u0647</button></div>
      <p class="dim" style="margin-top:12px;font-size:12.5px">\u0627\u0633\u062a\u0627\u06cc\u0627\u0631 \u0647\u06cc\u0686 \u062f\u0633\u062a\u0631\u0633\u06cc \u0627\u06cc\u0646\u062a\u0641\u0646\u062a\u06cc \u0646\u062f\u0627\u0631\u062f\u061b \u0647\u0645\u0647 \u0627\u0637\u0644\u0627\u0639\u0627\u062a \u0641\u0642\u0637 \u0631\u0648\u06cc \u0647\u0645\u0646 \u062f\u0633\u062a\u06af\u0627\u0647 \u0630\u062e\u06cc\u0631\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f. \u0646\u0633\u062e\u0647 \u06f1\u066b\u06f0</p></div>`;
  $('#sBasis', box).onchange = e => { if (guardLocked()) return; s.profitBasis = e.target.value; saveState(); toast('\u0645\u0628\u0646\u0627\u06cc \u0633\u0648\u062f \u062a\u063a\u06cc\u06cc\u0631 \u06a9\u0631\u062f', 'ok'); };
  $('#sOt', box).onchange = e => { if (guardLocked()) return; const v = Number(fa2en(e.target.value).replace(',', '.')); if (!isFinite(v) || v < 1 || v > 5) { toast('\u0636\u0631\u06cc\u0628 \u0628\u0627\u06cc\u062f \u0628\u06cc\u0646 \u06f1 \u062a\u0627 \u06f5 \u0628\u0627\u0634\u062f', 'err'); e.target.value = fa2en(s.overtimeFactor); return; } s.overtimeFactor = v; saveState(); toast('\u0636\u0631\u06cc\u0628 \u0627\u0636\u0627\u0641\u0647\u200c\u06a9\u0627\u0631 \u0630\u062e\u06cc\u0631\u0647 \u0634\u062f', 'ok'); };
  $('#sTheme', box).onchange = e => { s.theme = e.target.value; saveState(); applyTheme(); render(); };
  $('#sAuto', box).onchange = e => { ENV.intervalMin = +e.target.value; saveEnv(true); toast('\u062a\u0646\u0638\u06cc\u0645 \u067e\u0634\u062a\u06cc\u0628\u0627\u0646 \u062e\u0648\u062f\u06a9\u0627\u0631 \u0630\u062e\u06cc\u0631\u0647 \u0634\u062f', 'ok'); };
  $$('[data-snap]', box).forEach(b => b.onclick = () => restoreSnap(+b.dataset.snap));
};
function resetProjectData() {
  if (guardLocked()) return;
  confirmDialog('\u067e\u0627\u06a9\u200c\u06a9\u0631\u062f\u0646 \u062f\u0627\u062f\u0647\u060c\u0647\u0627\u06cc \u0645\u0627\u0644\u06cc', '\u062d\u0636\u0648\u0631\u060c \u0647\u0632\u06cc\u0646\u0647\u060c\u0647\u0627\u06cc \u0648\u0627\u0631\u06cc\u0632\u06cc\u060c\u0647\u0627\u06cc \u067e\u0631\u062f\u0627\u062e\u062a\u06cc\u060c\u0647\u0627\u060c \u0627\u0646\u062a\u0642\u0627\u0644\u060c\u0647\u0627 \u0648 \u062a\u0639\u062f\u06cc\u0644\u060c\u0647\u0627\u06cc \u0627\u06cc\u0646 \u067e\u0631\u0648\u0698\u0647 \u067e\u0627\u06a9 \u0645\u06cc\u200c\u0634\u0648\u062f\u061b \u06a9\u0627\u0631\u0628\u0631\u0627\u0646\u060c \u0646\u0631\u062e\u200c\u0647\u0627 \u0648 \u062f\u0633\u062a\u0647\u060c\u0647\u0627 \u0645\u06cc\u200c\u0645\u0627\u0646\u0646\u062f. \u067e\u06cc\u0634 \u0627\u0632 \u0622\u0646 \u0646\u0633\u062e\u0647 \u0627\u0645\u0646 \u0633\u0627\u062e\u062a\u0647 \u0645\u06cc\u200c\u0634\u0648\u062f.', { danger: true, ok: '\u067e\u0627\u06a9 \u06a9\u0646' }).then(ok => {
    if (!ok) return; saveRecoverySnapshot('\u0631\u06cc\u0633\u062a \u062f\u0627\u062f\u0647\u060c\u0647\u0627\u06cc \u067e\u0631\u0648\u0698\u0647 ' + P().name);
    const p = P(); p.attendance = {}; p.expenses = []; p.receipts = []; p.payouts = []; p.transfers = []; p.adjustments = [];
    saveState(); toast('\u062f\u0627\u062f\u0647\u060c\u0647\u0627\u06cc \u0645\u0627\u0644\u06cc \u067e\u0627\u06a9 \u0634\u062f'); render();
  });
}

/* ---------- bootstrap ---------- */
function bootstrap() {
  S = loadState();
  if (!S) {
    S = freshState(NB ? newProject('\u067e\u0631\u0648\u0698\u0647 \u0627\u0648\u0644') : buildSampleProject());   // browser demo starts with sample data
    if (!saveBlocked) { S.onboarding = null; saveState(); }
  }
  loadEnv(); applyTheme(); renderFab();
  if (!/^#\/\w+/.test(location.hash) || !PAGES[currentPage()]) history.replaceState({ i: 0 }, '', '#/dashboard'); else if (!history.state) history.replaceState({ i: 0 }, '', location.hash);
  render();
  const syncOnline = () => $('#offline').classList.toggle('hide', NB ? true : navigator.onLine);
  addEventListener('online', syncOnline); addEventListener('offline', syncOnline); syncOnline();
  setInterval(() => autoBackupTick(false), 30000);
  setTimeout(maybeShowOnboarding, 700);
}
bootstrap();
