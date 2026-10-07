/* ==========================================================================
   Config-driven CRUD pages: users, wages, receipts, expenses, payouts, transfers, adjustments
   ========================================================================== */
const staffUsers = () => liveUsers().filter(u => u.type !== 'master');
const masterUsers = () => liveUsers().filter(u => u.type === 'master');
const optUsers = (list, empty) => (empty ? [['', empty]] : []).concat(list.map(u => [u.id, u.name + ' (' + TYPE_FA[u.type] + ')']));
const dateCell = d => `<span class="num">${esc(d)}</span>`;
const offBadge = r => (r.active === false ? ' <span class="badge">غیرفعال</span>' : '');
const KIND_FA = { bonus: 'پاداش', penalty: 'جریمه', assistance: 'مساعده', settle: 'تسویه نقدی' };

const CRUD = {
  receipts: {
    title: 'واریزی‌های کارفرما', single: 'واریزی', icon: 'wallet', total: r => r.amount,
    intro: 'پولی که از کارفرما دریافت می‌کنید. هر واریزی یک بازه تاریخ دارد و اگر با بازه گزارش هم‌پوشانی داشته باشد در سود کارگاه حساب می‌شود.',
    sort: (a, b) => (a.dateFrom < b.dateFrom ? 1 : -1),
    fields: () => [{ k: 'dateFrom', label: 'از تاریخ', type: 'date', required: true, def: jTodayStr() }, { k: 'dateTo', label: 'تا تاریخ', type: 'date', required: true, def: jTodayStr() },
      { k: 'amount', label: 'مبلغ (تومان)', type: 'money', required: true, full: true }, { k: 'description', label: 'توضیحات', type: 'text', full: true, max: 200 }, { k: 'active', label: 'فعال در محاسبات', type: 'check', def: true, full: true }],
    validate: v => (v.dateFrom > v.dateTo ? 'تاریخ شروع نباید بعد از تاریخ پایان باشد' : ''),
    cols: [['از تاریخ', r => dateCell(r.dateFrom)], ['تا تاریخ', r => dateCell(r.dateTo)], ['مبلغ', r => nHtml(r.amount, 'pos')], ['توضیحات', r => esc(r.description || '—') + offBadge(r)]],
    text: r => r.description + r.dateFrom + r.amount
  },
  expenses: {
    title: 'هزینه‌ها', single: 'هزینه', icon: 'cart', total: r => r.amount,
    intro: 'هزینه «مشترک» از صندوق کارگاه پرداخت می‌شود و از سود کم می‌شود. هزینه «شخصی اوستا» را همان اوستا از جیب داده؛ به او برگردانده می‌شود و بین همه اوستاها به نسبت کارکرد تقسیم می‌شود.',
    sort: (a, b) => (a.date < b.date ? 1 : -1),
    fields: () => [{ k: 'date', label: 'تاریخ', type: 'date', required: true, def: jTodayStr() }, { k: 'amount', label: 'مبلغ (تومان)', type: 'money', required: true },
      { k: 'description', label: 'شرح هزینه', type: 'text', required: true, full: true, max: 200 },
      { k: 'categoryId', label: 'دسته‌بندی', type: 'select', options: () => [['', '— بدون دسته —']].concat(P().categories.map(c => [c.id, c.name])) },
      { k: 'payerId', label: 'پرداخت‌کننده', type: 'select', def: 'shared', options: () => [['shared', 'صندوق مشترک کارگاه']].concat(masterUsers().map(u => [u.id, 'شخصی: ' + u.name])) },
      { k: 'active', label: 'فعال در محاسبات', type: 'check', def: true, full: true }],
    cols: [['تاریخ', r => dateCell(r.date)], ['شرح', r => esc(r.description) + offBadge(r)], ['دسته', r => { const c = P().categories.find(x => x.id === r.categoryId); return c ? esc(c.name) : '<span class="badge warn">بدون دسته</span>'; }],
      ['پرداخت‌کننده', r => r.payerId && r.payerId !== 'shared' ? `<span class="badge info">${esc(userName(r.payerId))}</span>` : '<span class="badge">مشترک</span>'], ['مبلغ', r => nHtml(r.amount, 'neg')]],
    text: r => r.description + r.date + r.amount + userName(r.payerId),
    build: v => Object.assign(v, { categoryId: v.categoryId || null, payerId: v.payerId || 'shared' }),
    extraBtn: `<button class="btn" onclick="openCategoryManager()">${ico('layers', 18)} دسته‌ها</button>`
  },
  payouts: {
    title: 'پرداختی‌های شاگردها', single: 'پرداختی', icon: 'receipt', total: r => r.amount,
    intro: 'پول نقدی که به شاگرد یا پرسنل داده‌اید. این مبلغ از طلب او کم می‌شود؛ مانده حساب هر نفر در داشبورد دیده می‌شود.',
    sort: (a, b) => (a.date < b.date ? 1 : -1),
    fields: () => [{ k: 'date', label: 'تاریخ', type: 'date', required: true, def: jTodayStr() }, { k: 'userId', label: 'دریافت‌کننده', type: 'select', required: true, options: () => optUsers(staffUsers()) },
      { k: 'amount', label: 'مبلغ (تومان)', type: 'money', required: true, full: true }, { k: 'description', label: 'توضیحات', type: 'text', full: true, max: 200 }, { k: 'active', label: 'فعال در محاسبات', type: 'check', def: true, full: true }],
    validate: v => (!v.userId ? 'ابتدا یک شاگرد یا پرسنل تعریف کنید' : ''),
    cols: [['تاریخ', r => dateCell(r.date)], ['دریافت‌کننده', r => esc(userName(r.userId)) + offBadge(r)], ['مبلغ', r => nHtml(r.amount, 'neg')], ['توضیحات', r => esc(r.description || '—')]],
    text: r => r.description + r.date + userName(r.userId)
  },
  transfers: {
    title: 'انتقال بین اوستاها', single: 'انتقال', icon: 'transfer', total: null,
    intro: 'پرداخت مستقیم یک اوستا به اوستای دیگر (تسویه داخلی) از درآمد کارگاه جداست. «پیش‌برداشت» یعنی اوستا پیش از تقسیم سود از صندوق پول برداشته است.',
    sort: (a, b) => (a.date < b.date ? 1 : -1),
    fields: () => [{ k: 'date', label: 'تاریخ', type: 'date', required: true, def: jTodayStr() },
      { k: 'kind', label: 'نوع', type: 'select', def: 'peer', options: [['peer', 'انتقال بین دو اوستا'], ['advance', 'پیش‌برداشت از کار (صندوق)']] },
      { k: 'fromId', label: 'پرداخت‌کننده (اوستا)', type: 'select', options: () => optUsers(masterUsers()), showIf: { k: 'kind', v: 'peer' } },
      { k: 'toId', label: 'دریافت‌کننده (اوستا)', type: 'select', options: () => optUsers(masterUsers()) },
      { k: 'amount', label: 'مبلغ (تومان)', type: 'money', required: true, full: true }, { k: 'description', label: 'توضیحات', type: 'text', full: true, max: 200 }, { k: 'active', label: 'فعال در محاسبات', type: 'check', def: true, full: true }],
    validate: v => (!v.toId ? 'دریافت‌کننده را انتخاب کنید' : v.kind === 'peer' && (!v.fromId || v.fromId === v.toId) ? 'پرداخت‌کننده و دریافت‌کننده باید دو اوستای متفاوت باشند' : ''),
    build: v => Object.assign(v, v.kind === 'advance' ? { fromId: null } : {}),
    cols: [['تاریخ', r => dateCell(r.date)], ['نوع', r => (r.kind === 'advance' ? '<span class="badge warn">پیش‌برداشت</span>' : '<span class="badge info">انتقال</span>') + offBadge(r)],
      ['از', r => (r.fromId ? esc(userName(r.fromId)) : 'صندوق')], ['به', r => esc(userName(r.toId))], ['مبلغ', r => nHtml(r.amount, '')], ['توضیحات', r => esc(r.description || '—')]],
    text: r => r.description + r.date + userName(r.fromId) + userName(r.toId)
  },
  adjustments: {
    title: 'پاداش، جریمه و مساعده', single: 'تعدیل', icon: 'bolt', total: null,
    intro: 'اقلام مستقل از حضور و غیاب: پاداش و جریمه تراز فرد را کم و زیاد می‌کند؛ مساعده پول نقد فوری از صندوق است؛ «تسویه نقدی» پولی است که اوستای بدهکار به صندوق برمی‌گرداند.',
    sort: (a, b) => (a.date < b.date ? 1 : -1),
    fields: () => [{ k: 'date', label: 'تاریخ', type: 'date', required: true, def: jTodayStr() }, { k: 'userId', label: 'شخص', type: 'select', required: true, options: () => optUsers(liveUsers()) },
      { k: 'kind', label: 'نوع', type: 'select', def: 'bonus', options: [['bonus', 'پاداش'], ['penalty', 'جریمه'], ['assistance', 'مساعده (نقد فوری)'], ['settle', 'تسویه نقدی (فقط اوستا)']] },
      { k: 'amount', label: 'مبلغ (تومان)', type: 'money', required: true }, { k: 'description', label: 'توضیحات', type: 'text', full: true, max: 200 }, { k: 'active', label: 'فعال در محاسبات', type: 'check', def: true, full: true }],
    validate: v => { const u = P().users.find(x => x.id === v.userId); return !u ? 'شخص را انتخاب کنید' : v.kind === 'settle' && u.type !== 'master' ? 'تسویه نقدی فقط برای اوستا ثبت می‌شود' : ''; },
    cols: [['تاریخ', r => dateCell(r.date)], ['شخص', r => esc(userName(r.userId)) + offBadge(r)], ['نوع', r => `<span class="badge ${r.kind === 'penalty' ? 'bad' : r.kind === 'bonus' ? 'ok' : 'info'}">${KIND_FA[r.kind] || r.kind}</span>`], ['مبلغ', r => nHtml(r.amount, r.kind === 'penalty' ? 'neg' : '')], ['توضیحات', r => esc(r.description || '—')]],
    text: r => r.description + r.date + userName(r.userId) + (KIND_FA[r.kind] || '')
  },
  wages: {
    title: 'دستمزدها', single: 'نرخ دستمزد', icon: 'layers', total: null, noActive: true,
    intro: 'نرخ روزانه هر شاگرد یا پرسنل با تاریخ اعتبار. حساب هر روز کارکرد با نزدیک‌ترین نرخ قبل از همان روز انجام می‌شود؛ اگر پیش از اولین نرخ کار کرده باشد، اولین نرخ ثبت‌شده مبنا قرار می‌گیرد.',
    sort: (a, b) => (userName(a.userId) === userName(b.userId) ? (a.effectiveDate < b.effectiveDate ? 1 : -1) : userName(a.userId) < userName(b.userId) ? -1 : 1),
    fields: () => [{ k: 'userId', label: 'شاگرد / پرسنل', type: 'select', required: true, options: () => optUsers(staffUsers()), full: true }, { k: 'rate', label: 'دستمزد روزانه (تومان)', type: 'money', required: true }, { k: 'effectiveDate', label: 'تاریخ شروع اعتبار', type: 'date', required: true, def: jTodayStr() }],
    validate: v => (!v.userId ? 'ابتدا یک شاگرد یا پرسنل در بخش کاربران تعریف کنید' : ''),
    cols: [['شاگرد / پرسنل', r => esc(userName(r.userId))], ['نرخ روزانه', r => nHtml(r.rate, '')], ['معتبر از', r => dateCell(r.effectiveDate)]],
    text: r => userName(r.userId) + r.effectiveDate + r.rate
  },
  users: {
    title: 'کاربران', single: 'کاربر', icon: 'users', total: null,
    intro: 'اوستا در سود کارگاه سهیم است (به نسبت کارکرد × ضریب). شاگرد و پرسنل سایر دستمزد روزانه می‌گیرند. کاربر غیرفعال در حضور و غیاب دیده نمی‌شود اما سوابقش می‌ماند.',
    sort: (a, b) => (TYPE_ORDER[a.type] - TYPE_ORDER[b.type]) || (a.createdAt - b.createdAt),
    fields: () => [{ k: 'name', label: 'نام', type: 'text', required: true, full: true, max: 60 },
      { k: 'type', label: 'نوع', type: 'select', def: 'apprentice', options: [['master', 'اوستا (شریک در سود)'], ['apprentice', 'شاگرد'], ['custom', 'پرسنل سایر']] },
      { k: 'role', label: 'عنوان / نقش', type: 'text', max: 40, ph: 'مثلاً کارگر ساده' },
      { k: 'workFactor', label: 'ضریب کارکرد اوستا', type: 'number', def: 1, min: 0, max: 100, showIf: { k: 'type', v: 'master' } },
      { k: 'active', label: 'فعال', type: 'check', def: true, full: true }],
    cols: [['نام', r => `<b>${esc(r.name)}</b>${r.main ? ' <span class="badge ok">اصلی</span>' : ''}`], ['نوع', r => TYPE_FA[r.type] || r.type], ['نقش', r => esc(r.role || '—')], ['ضریب', r => (r.type === 'master' ? `<span class="num">${fa2en(r.workFactor)}</span>` : '—')], ['وضعیت', r => (r.active === false ? '<span class="badge">غیرفعال</span>' : '<span class="badge ok">فعال</span>')]],
    text: r => r.name + (r.role || '') + (TYPE_FA[r.type] || ''),
    build: (v, old) => { const t = old && old.main ? 'master' : v.type; return Object.assign(v, { type: t, role: v.role || TYPE_FA[t], workFactor: t === 'master' ? (isFinite(v.workFactor) ? v.workFactor : 1) : 1 }); },
    list: () => liveUsers(), noStatusCol: true
  }
};
function crudList(key) { const c = CRUD[key]; return c.list ? c.list() : P()[key]; }
function renderCrud(box, key) {
  const c = CRUD[key], list = crudList(key).slice().sort(c.sort), q = (renderCrud.q && renderCrud.q[key]) || '';
  const shown = q ? list.filter(r => fa2en(c.text(r)).toLowerCase().includes(fa2en(q).toLowerCase())) : list;
  const total = c.total ? shown.filter(r => r.active !== false).reduce((s, r) => s + num(c.total(r)), 0) : null;
  let hint = '';
  if (key === 'wages') {
    const missing = staffUsers().filter(u => u.active !== false && !P().wages.some(w => w.userId === u.id));
    if (missing.length) hint = `<div class="banner-lock">${ico('alert', 20)}<div class="grow">برای این افراد هنوز نرخ ثبت نشده: <b>${missing.map(u => esc(u.name)).join('، ')}</b></div></div>`;
  }
  box.innerHTML = `${lockBanner()}<div class="row wrap between" style="margin-bottom:6px"><div class="dim grow" style="min-width:220px">${c.intro}</div>
    <div class="row wrap">${c.extraBtn || ''}<button class="btn btn-primary" id="crudAdd">${ico('plus', 18)} ${key === 'users' ? 'کاربر جدید' : key === 'wages' ? 'نرخ جدید' : c.single + ' جدید'}</button></div></div>${hint}
    <div class="row" style="margin:12px 0;position:relative"><input class="inp" id="crudQ" placeholder="جستجو..." value="${esc(q)}" style="padding-right:40px"><span style="position:absolute;right:12px;top:12px;color:var(--text-dim)">${ico('search', 20)}</span></div>
    ${shown.length ? `<div class="table-wrap cards-md"><table class="tbl"><thead><tr>${c.cols.map(x => `<th>${x[0]}</th>`).join('')}<th></th></tr></thead><tbody>
    ${shown.map(r => `<tr class="${r.active === false ? 'off' : ''}">${c.cols.map(x => `<td data-label="${x[0]}">${x[1](r)}</td>`).join('')}
      <td class="acts"><button class="btn btn-sm btn-icon" data-edit="${r.id}" aria-label="ویرایش">${ico('pen', 17)}</button>
      ${key === 'users' && r.main ? '' : `<button class="btn btn-sm btn-icon btn-danger" data-del="${r.id}" aria-label="حذف">${ico('trash', 17)}</button>`}</td></tr>`).join('')}</tbody>
    ${total != null ? `<tfoot><tr><td colspan="${c.cols.length}">جمع (${shown.filter(r => r.active !== false).length} مورد فعال)</td><td>${nHtml(total, '')}</td></tr></tfoot>` : ''}</table></div>`
      : emptyState(c.icon, q ? 'موردی پیدا نشد' : 'هنوز چیزی ثبت نشده', q ? 'عبارت جستجو را تغییر دهید.' : 'با دکمه «' + c.single + ' جدید» شروع کنید.')}`;
  $('#crudAdd', box).onclick = () => crudAdd(key);
  $('#crudQ', box).oninput = e => { (renderCrud.q = renderCrud.q || {})[key] = e.target.value; const pos = e.target.selectionStart; renderCrud(box, key); const n = $('#crudQ', box); n.focus(); n.setSelectionRange(pos, pos); };
  $$('[data-edit]', box).forEach(b => b.onclick = () => crudEdit(key, b.dataset.edit, b));
  $$('[data-del]', box).forEach(b => b.onclick = () => crudDelete(key, b.dataset.del));
}
['receipts', 'expenses', 'payouts', 'transfers', 'adjustments', 'wages', 'users'].forEach(k => { PAGES[k] = box => renderCrud(box, k); });

function crudAdd(key, preset) {
  if (guardLocked()) return;
  const c = CRUD[key];
  if ((key === 'payouts' || key === 'wages') && !staffUsers().length) { toast('ابتدا یک شاگرد یا پرسنل در بخش «کاربران» تعریف کنید', 'err'); go('users'); return; }
  if (key === 'transfers' && !masterUsers().length) { toast('حداقل یک اوستا لازم است', 'err'); return; }
  openForm({ title: c.single + ' جدید', fields: c.fields(), values: preset || {}, validate: c.validate, onSubmit: v => crudSave(key, null, v) });
}
function crudEdit(key, id, src) {
  if (guardLocked()) return;
  const c = CRUD[key], rec = crudList(key).find(r => r.id === id); if (!rec) return;
  openForm({ title: 'ویرایش ' + c.single, fields: c.fields(), values: rec, validate: c.validate, src, onSubmit: v => crudSave(key, rec, v),
    onMount: key === 'users' && rec.main ? sh => { const t = $('#f_type', sh); t.value = 'master'; t.disabled = true; } : null });
}
function crudSave(key, rec, v) {
  const c = CRUD[key], now = Date.now(), stamped = key !== 'wages' && key !== 'users';   // wages/users have no updatedAt column
  if (c.noActive) delete v.active;
  const clean = c.build ? c.build(v, rec) : v;
  if (rec) Object.assign(rec, clean, stamped ? { updatedAt: now } : {});
  else {
    const item = Object.assign({ id: uid() }, stamped ? { createdAt: now, updatedAt: now } : {}, clean);
    if (key === 'users') Object.assign(item, { createdAt: now, main: false, deletedAt: null });
    P()[key].push(item);
  }
  saveState(); vibrate(10); toast(rec ? 'تغییرات ذخیره شد' : c.single + ' ثبت شد', 'ok'); render(); return true;
}
async function crudDelete(key, id) {
  if (guardLocked()) return;
  const c = CRUD[key], rec = crudList(key).find(r => r.id === id); if (!rec) return;
  let msg = 'این ' + c.single + ' برای همیشه حذف می‌شود.';
  if (key === 'users') msg = `کاربر «<b>${esc(rec.name)}</b>» و تمام سوابق او (حضور، نرخ‌ها، پرداختی‌ها، تعدیل‌ها و انتقال‌ها) حذف می‌شود.${rec.type === 'master' ? ' هزینه‌های شخصی او به صندوق مشترک منتقل می‌شود.' : ''} پیش از حذف یک نسخه امن ذخیره می‌شود.`;
  if (!(await confirmDialog('حذف ' + c.single, msg, { danger: true, ok: 'حذف' }))) return;
  if (key === 'users') { saveRecoverySnapshot('حذف کاربر ' + rec.name); deleteUserCascade(id); }
  else P()[key] = P()[key].filter(r => r.id !== id);
  saveState(); vibrate(15); toast('حذف شد'); render();
}
function deleteUserCascade(id) {
  const p = P();
  p.users = p.users.filter(u => u.id !== id);
  p.wages = p.wages.filter(w => w.userId !== id);
  p.payouts = p.payouts.filter(x => x.userId !== id);
  p.adjustments = p.adjustments.filter(x => x.userId !== id);
  p.transfers = p.transfers.filter(t => t.fromId !== id && t.toId !== id);
  p.expenses.forEach(e => { if (e.payerId === id) e.payerId = 'shared'; });
  Object.keys(p.attendance).forEach(d => { delete p.attendance[d][id]; if (!Object.keys(p.attendance[d]).length) delete p.attendance[d]; });
}

/* ---------- expense categories ---------- */
function openCategoryManager() {
  const draw = sh => {
    $('#catList', sh).innerHTML = P().categories.map(c => {
      const n = P().expenses.filter(e => e.categoryId === c.id).length;
      return `<div class="row" style="margin-bottom:8px"><input class="inp" data-cn="${c.id}" value="${esc(c.name)}" maxlength="40" aria-label="نام دسته"><span class="badge">${n}</span><button class="btn btn-sm btn-icon btn-danger" data-cd="${c.id}" aria-label="حذف دسته">${ico('trash', 16)}</button></div>`;
    }).join('') || '<div class="dim">دسته‌ای وجود ندارد</div>';
    $$('[data-cn]', sh).forEach(i => i.onchange = () => { if (guardLocked()) return; const c = P().categories.find(x => x.id === i.dataset.cn); if (i.value.trim()) { c.name = i.value.trim(); saveState(); render(); } });
    $$('[data-cd]', sh).forEach(b => b.onclick = () => {
      if (guardLocked()) return;
      P().categories = P().categories.filter(x => x.id !== b.dataset.cd); P().expenses.forEach(e => { if (e.categoryId === b.dataset.cd) e.categoryId = null; });
      saveState(); draw(sh); render();
    });
  };
  modal(`<h2>دسته‌بندی هزینه‌ها</h2><div id="catList"></div><div class="row"><input class="inp" id="catNew" placeholder="نام دسته جدید" maxlength="40"><button class="btn btn-primary" id="catAdd">افزودن</button></div>`, sh => {
    draw(sh);
    $('#catAdd', sh).onclick = () => { if (guardLocked()) return; const v = $('#catNew', sh).value.trim(); if (!v) return; P().categories.push({ id: uid(), name: v }); $('#catNew', sh).value = ''; saveState(); draw(sh); render(); };
  }, null, { label: 'دسته‌بندی هزینه‌ها' });
}
