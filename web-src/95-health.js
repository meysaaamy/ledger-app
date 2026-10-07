/* ==========================================================================
   Sanity check (QA), 12-step onboarding, guide, settings and app bootstrap
   ========================================================================== */
function sanityCheck() {
  const p = P(), items = [], live = new Set(liveUsers().map(u => u.id)), R = compute({ from: '', to: '' });
  const rules = [];
  const rule = (code, title, fn) => { const start = items.length; fn(); if (items.length === start) items.push({ sev: 'ok', code, msg: title + ' — سالم است', page: null }); rules.push(code); };
  const add = (sev, code, msg, page, fix) => items.push({ sev, code, msg, page, fix });
  const many = (arr, max) => arr.slice(0, max).join('، ') + (arr.length > max ? ` و ${arr.length - max} مورد دیگر` : '');

  rule('master', 'حداقل یک اوستای فعال', () => { if (!liveUsers().some(u => u.type === 'master' && u.active !== false)) add('error', 'master', 'هیچ اوستای فعالی برای تقسیم سود وجود ندارد.', 'users'); });
  rule('wage', 'نرخ دستمزد شاگردان', () => {
    const idx = buildWageIndex(p), bad = liveUsers().filter(u => u.type !== 'master' && u.active !== false && !(idx[u.id] || []).length && Object.keys(p.attendance).some(d => p.attendance[d][u.id] !== undefined));
    if (bad.length) add('error', 'wage', 'حضور ثبت شده اما هیچ نرخ دستمزدی تعریف نشده: ' + many(bad.map(u => u.name), 5), 'wages');
  });
  rule('hours', 'مقادیر حضور', () => {
    const bad = [];
    Object.keys(p.attendance).forEach(d => Object.keys(p.attendance[d]).forEach(u => { const v = p.attendance[d][u]; if (attFraction(v, 1.4) === null || (v && v.t === 'h' && v.h > 24)) bad.push(`${userName(u)} (${d})`); }));
    if (bad.length) add('error', 'hours', 'ساعت منفی، بیش از ۲۴ یا مقدار نامعتبر در حضور: ' + many(bad, 4), 'attendance');
  });
  rule('orphan', 'رکوردهای یتیم', () => {
    let n = 0; const parts = [];
    const cnt = (label, c) => { if (c) { n += c; parts.push(`${c} ${label}`); } };
    let att = 0; Object.keys(p.attendance).forEach(d => Object.keys(p.attendance[d]).forEach(u => { if (!live.has(u)) att++; }));
    cnt('حضور', att); cnt('نرخ', p.wages.filter(w => !live.has(w.userId)).length); cnt('پرداختی', p.payouts.filter(x => !live.has(x.userId)).length);
    cnt('تعدیل', p.adjustments.filter(x => !live.has(x.userId)).length); cnt('انتقال', p.transfers.filter(t => (t.fromId && !live.has(t.fromId)) || (t.toId && !live.has(t.toId))).length);
    cnt('هزینه با پرداخت‌کننده ناموجود', p.expenses.filter(e => e.payerId && e.payerId !== 'shared' && !live.has(e.payerId)).length);
    if (n) add('warn', 'orphan', 'رکورد باقی‌مانده از کاربران حذف‌شده: ' + parts.join('، '), null, 'orphans');
  });
  rule('cat', 'دسته‌بندی هزینه‌ها', () => {
    const no = p.expenses.filter(e => !e.categoryId || !p.categories.some(c => c.id === e.categoryId));
    if (no.length) add('warn', 'cat', `${no.length} هزینه بدون دسته‌بندی: ` + many(no.map(e => e.description), 3), 'expenses');
  });
  rule('amount', 'مبلغ و تاریخ رکوردها', () => {
    const bad = [];
    const chk = (label, r, dateKey) => { const a = Number(r.amount); if (r.amount == null || r.amount === '' || !isFinite(a) || a <= 0) bad.push(`${label}: مبلغ نامعتبر`); if (!r[dateKey] || !jParse(r[dateKey])) bad.push(`${label}: تاریخ نامعتبر`); };
    p.expenses.forEach(e => chk('هزینه «' + (e.description || '؟') + '»', e, 'date')); p.receipts.forEach(r => chk('واریزی ' + (r.dateFrom || ''), r, 'dateFrom')); p.payouts.forEach(x => chk('پرداختی ' + userName(x.userId), x, 'date'));
    if (bad.length) add('error', 'amount', 'مبلغ منفی/تهی یا تاریخ نامعتبر: ' + many(bad, 3), 'expenses');
  });
  rule('overpay', 'اضافه‌پرداخت به شاگردان', () => {
    const over = R.staff.filter(a => a.debt < 0);
    if (over.length) add('warn', 'overpay', 'پرداختی بیشتر از استحقاق: ' + over.map(a => `${a.name} (${fmt(-a.debt)})`).join('، '), 'payouts');
  });
  rule('share', 'تقسیم سود', () => { if (R.totalWorkFinal === 0 && (R.profit !== 0 || Object.keys(p.attendance).length)) add('warn', 'share', 'کارکرد اوستاهای فعال صفر است و سود تقسیم نمی‌شود.', 'attendance'); });
  return { items, stats: { total: rules.length, warn: items.filter(i => i.sev === 'warn').length, error: items.filter(i => i.sev === 'error').length } };
}
function cleanOrphans() {
  if (guardLocked()) return;
  confirmDialog('پاک‌سازی رکوردهای یتیم', 'همه رکوردهای مربوط به کاربران ناموجود حذف می‌شود. پیش از آن یک نسخه امن ذخیره می‌شود.', { danger: true, ok: 'پاک‌سازی' }).then(ok => {
    if (!ok) return; saveRecoverySnapshot('پاک‌سازی رکوردهای یتیم');
    const p = P(), live = new Set(liveUsers().map(u => u.id));
    p.wages = p.wages.filter(w => live.has(w.userId)); p.payouts = p.payouts.filter(x => live.has(x.userId)); p.adjustments = p.adjustments.filter(x => live.has(x.userId));
    p.transfers = p.transfers.filter(t => (!t.fromId || live.has(t.fromId)) && (!t.toId || live.has(t.toId)));
    p.expenses.forEach(e => { if (e.payerId && e.payerId !== 'shared' && !live.has(e.payerId)) e.payerId = 'shared'; });
    Object.keys(p.attendance).forEach(d => { Object.keys(p.attendance[d]).forEach(u => { if (!live.has(u)) delete p.attendance[d][u]; }); if (!Object.keys(p.attendance[d]).length) delete p.attendance[d]; });
    saveState(); toast('رکوردهای یتیم پاک شد', 'ok'); render();
  });
}
PAGES.health = box => {
  const { items, stats } = sanityCheck(), icon = { error: 'alert', warn: 'alert', ok: 'check' };
  box.innerHTML = `<p class="dim" style="margin-bottom:12px">پیش از تسویه نهایی، داده‌های این پروژه با قواعد حسابداری بررسی می‌شود. روی کارت‌های خطا یا هشدار بزنید تا به اولین مورد بروید.</p>
    <div class="qa-stats"><button class="qa-stat" data-qa="all"><b class="num">${stats.total}</b>کل بررسی‌ها</button><button class="qa-stat" data-qa="warn"><b class="num warn-c">${stats.warn}</b>هشدار</button><button class="qa-stat" data-qa="error"><b class="num neg">${stats.error}</b>خطا</button></div>
    <div id="qaList">${items.map((it, i) => `<div class="qa-row" data-sev="${it.sev}" id="qa${i}"><span class="${it.sev === 'error' ? 'neg' : it.sev === 'warn' ? 'warn-c' : 'pos'}">${ico(icon[it.sev], 22)}</span>
      <div class="grow">${esc(it.msg)}</div>${it.fix === 'orphans' ? `<button class="btn btn-sm btn-danger" data-fix="1">پاک‌سازی</button>` : ''}${it.page ? `<button class="btn btn-sm" data-pg="${it.page}">مشاهده</button>` : ''}</div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn" onclick="render()">${ico('refresh', 18)} بررسی دوباره</button></div>`;
  $$('[data-qa]', box).forEach(b => b.onclick = () => {
    const sev = b.dataset.qa, target = sev === 'all' ? $('.qa-row', box) : $(`.qa-row[data-sev="${sev}"]`, box);
    if (!target) { toast(sev === 'all' ? '' : 'موردی وجود ندارد', 'ok'); return; }
    target.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
    target.classList.remove('qa-focus'); void target.offsetWidth; target.classList.add('qa-focus'); vibrate(8);
  });
  $$('[data-pg]', box).forEach(b => b.onclick = () => go(b.dataset.pg));
  const fx = $('[data-fix]', box); if (fx) fx.onclick = cleanOrphans;
};

/* ---------- 12-step workshop walkthrough ---------- */
const OB_STEPS = [
  { t: 'پروژه‌ها', i: 'folder', a: 'هر ساختمان یا کار ساختمانی مستقل، یک «پروژه» است.', b: 'از بخش پروژه‌ها، پروژه جدید بسازید یا با «تکثیر ساختار» همان اوستاها و شاگردها را به پروژه بعدی ببرید. با یک لمس بین پروژه‌ها جابه‌جا می‌شوید.', c: 'حساب‌ها هرگز با هم قاطی نمی‌شوند؛ سود و تراز هر پروژه جداگانه محاسبه می‌شود.' },
  { t: 'راهنما و داشبورد', i: 'home', a: 'داشبورد نمای کلی اوضاع کار است: واریزی، هزینه، دستمزد و مانده قابل تقسیم.', b: 'کارت‌ها را لمس کنید تا فرمول هر عدد باز شود. نمودارها سهم هر نفر و روند نقدینگی را نشان می‌دهند.', c: 'فقط نمایش است و چیزی را تغییر نمی‌دهد؛ اما جمع‌بندی همه بخش‌هاست.' },
  { t: 'کاربران', i: 'users', a: 'اینجا اوستاها، شاگردها و پرسنل سایر (مثل کارگر ساده) را تعریف می‌کنید.', b: 'برای اوستا «ضریب کارکرد» می‌گذارید (پیش‌فرض ۱). شاگرد و پرسنل دستمزد روزانه می‌گیرند.', c: 'اوستاها به نسبت کارکرد × ضریب در سود شریک می‌شوند؛ شاگردها فقط طلب دستمزد دارند.' },
  { t: 'دستمزدها', i: 'layers', a: 'نرخ روزانه هر شاگرد یا پرسنل را با «تاریخ شروع اعتبار» ثبت می‌کنید.', b: 'اگر نرخ عوض شد، نرخ جدید را با تاریخ جدید اضافه کنید؛ نرخ قدیمی پاک نمی‌شود.', c: 'هر روز کارکرد با نزدیک‌ترین نرخ قبل از همان روز حساب می‌شود؛ پس دستمزد گذشته خراب نمی‌شود.' },
  { t: 'حضور و غیاب', i: 'calendar', a: 'ثبت دقیق کارکرد هر روز: کامل (۸ ساعت)، نصفه (۴ ساعت)، ساعتی یا غایب.', b: 'در موبایل با دکمه‌های بزرگ، در ماتریس با یک لمس (چرخش وضعیت) یا نگه‌داشتن برای ساعت دقیق. ساعت بیشتر از ۸ اضافه‌کار است.', c: 'پایه محاسبه دستمزد شاگردان و سهم اوستاهاست. اضافه‌کار با ضریب تنظیمات (پیش‌فرض ۱٫۴) حساب می‌شود.' },
  { t: 'واریزی‌ها', i: 'wallet', a: 'پولی که از کارفرما دریافت می‌کنید.', b: 'هر واریزی یک بازه تاریخ و مبلغ دارد؛ مبلغ زیر فیلد به حروف نوشته می‌شود تا اشتباه نشود.', c: 'مجموع واریزی‌ها نقطه شروع سود قابل تقسیم است.' },
  { t: 'هزینه‌ها و دسته‌ها', i: 'cart', a: 'هر خرجی که برای کار شده؛ با دسته‌بندی مثل مصالح، حمل و ابزار.', b: 'اگر از صندوق پرداخت شده «مشترک» بزنید؛ اگر اوستا از جیبش داده، نام او را به‌عنوان پرداخت‌کننده انتخاب کنید.', c: 'هزینه مشترک از سود کم می‌شود. هزینه شخصی اوستا به خودش برمی‌گردد و بین اوستاها تقسیم می‌شود.' },
  { t: 'پرداختی شاگردها', i: 'receipt', a: 'پول نقدی که به شاگرد یا پرسنل داده‌اید.', b: 'هر بار پرداخت را با تاریخ و مبلغ ثبت کنید.', c: 'از طلب همان نفر کم می‌شود و مانده حسابش در داشبورد به‌روز است. اگر بیشتر بدهید، «اضافه‌پرداخت» هشدار می‌گیرد.' },
  { t: 'انتقال بین اوستاها', i: 'transfer', a: 'پرداخت مستقیم یک اوستا به اوستای دیگر، یا پیش‌برداشت اوستا از صندوق.', b: 'نوع «انتقال» را با پرداخت‌کننده و دریافت‌کننده ثبت کنید؛ برای برداشت از صندوق نوع «پیش‌برداشت» را بزنید.', c: 'تسویه داخلی است و درآمد کارگاه را تغییر نمی‌دهد؛ فقط تراز دو اوستا را جابه‌جا می‌کند.' },
  { t: 'پاداش، جریمه و مساعده', i: 'bolt', a: 'اقلام مستقل از حضور و غیاب.', b: 'پاداش و جریمه تراز فرد را زیاد و کم می‌کند؛ مساعده پول نقد فوری از صندوق است؛ «تسویه نقدی» برای اوستای بدهکار است.', c: 'بدون دست زدن به حضور و غیاب، دستمزد یا سهم فرد را تعدیل می‌کند.' },
  { t: 'گزارش‌ها و سنجش سلامت', i: 'shield', a: 'خروجی PDF، اکسل و تصویر صورت‌حساب هر نفر، به‌علاوه بررسی خودکار خطاها.', b: 'قبل از تسویه، «سنجش سلامت داده» را اجرا کنید تا نرخ‌های جاافتاده، رکوردهای یتیم و مبالغ غلط پیدا شوند.', c: 'اشتباه‌ها قبل از تقسیم پول پیدا می‌شوند، نه بعد از آن.' },
  { t: 'تنظیمات و امنیت', i: 'settings', a: 'مبنای سود، ضریب اضافه‌کار، پوسته، پشتیبان‌گیری و قفل مالی.', b: 'حتماً پشتیبان کامل را خارج از گوشی نگه دارید. بعد از تسویه نهایی، «قفل دوره مالی» را روشن کنید.', c: 'قفل مالی جلوی هر تغییر تصادفی را می‌گیرد و پشتیبان‌ها از دست رفتن اطلاعات را جبران می‌کنند.' }
];
const OB = { step: 0, done: false };
function persistOnboarding(v) { S.onboarding = v; saveState(); window.saveFlush(); }
function maybeShowOnboarding() { if (!S || S.onboarding) return; showOnboardingIntro(); }
function showOnboardingIntro() {
  OB.done = false;
  modal(`<div class="ob-icon">${ico('help', 34)}</div><h2>به استایار خوش آمدید</h2>
    <p class="dim" style="margin-bottom:16px">استایار دفتر حساب کارگاه شماست؛ بدون اینترنت و فقط روی همین گوشی. <b>برای استفاده از برنامه آموزش لازم دارید؟</b> آموزش ۱۲ مرحله کوتاه است و هر وقت خواستید از «راهنما و آموزش» دوباره اجرا می‌شود.</p>
    <div class="stack"><button class="btn btn-primary" data-y>بله، آموزش را شروع کن</button><button class="btn" data-n>فعلاً بدون آموزش</button></div>`,
    (sh, m) => {
      $('[data-y]', sh).onclick = () => { OB.done = true; closeModal(m); OB.step = 0; setTimeout(showObStep, 260); };
      $('[data-n]', sh).onclick = () => { OB.done = true; persistOnboarding('skipped'); closeModal(m); toast('هر زمان بخواهید از «راهنما و آموزش» شروع کنید'); };
    }, null, { label: 'خوش آمدید', onClose: () => { if (!OB.done) persistOnboarding('skipped'); } });
}
function startOnboarding() { OB.step = 0; closeAllModals(); setTimeout(showObStep, 120); }
function showObStep() {
  const i = OB.step, s = OB_STEPS[i], last = i === OB_STEPS.length - 1, pct = Math.round((i + 1) / OB_STEPS.length * 100);
  modal(`<div class="row between dim" style="font-size:12.5px"><span>گام <b class="num">${i + 1}</b> از ${OB_STEPS.length}</span><span class="num">${pct}%</span></div>
    <div class="ob-progress" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
    <div class="ob-icon">${ico(s.i, 32)}</div><h2>${s.t}</h2>
    <div class="ob-q"><b>این بخش چیست؟</b><br>${s.a}</div><div class="ob-q"><b>چطور کار می‌کند؟</b><br>${s.b}</div><div class="ob-q"><b>چه اثری در حساب دارد؟</b><br>${s.c}</div>
    <div class="row wrap" style="margin-top:14px"><button class="btn" data-prev ${i === 0 ? 'disabled' : ''}>قبلی</button><button class="btn btn-ghost" data-skip>رد کردن این مرحله</button><span class="grow"></span><button class="btn btn-primary" data-next>${last ? 'پایان آموزش' : 'بعدی'}</button></div>
    <div style="text-align:center;margin-top:8px"><button class="btn btn-ghost btn-sm" data-all>رد کردن کل آموزش</button></div>`,
    (sh, m) => {
      const to = n => { OB.done = true; closeModal(m); OB.step = n; if (n >= OB_STEPS.length) { persistOnboarding('completed'); toast('آموزش تمام شد. موفق باشید!', 'ok'); } else setTimeout(showObStep, 220); };
      $('[data-prev]', sh).onclick = () => to(i - 1); $('[data-next]', sh).onclick = () => to(i + 1); $('[data-skip]', sh).onclick = () => to(i + 1);
      $('[data-all]', sh).onclick = () => { OB.done = true; if (!S.onboarding) persistOnboarding('skipped'); closeModal(m); toast('آموزش بسته شد'); };
    }, null, { label: 'آموزش گام ' + (i + 1), onClose: () => { if (!OB.done && !S.onboarding) persistOnboarding('skipped'); OB.done = false; } });
}
PAGES.guide = box => {
  box.innerHTML = `<div class="card" style="margin-bottom:14px"><div class="row wrap between"><div class="grow"><h3>آموزش گام‌به‌گام ۱۲ مرحله‌ای</h3><p class="dim">هر بخش را به زبان کارگاهی توضیح می‌دهد: چیست، چطور کار می‌کند و چه اثری در حساب دارد.</p></div><button class="btn btn-primary" onclick="startOnboarding()">${ico('bolt', 18)} شروع آموزش</button></div></div>
    <div class="master-grid">${OB_STEPS.map((s, i) => `<div class="card guide-card"><div class="row"><span class="ob-icon" style="width:44px;height:44px;margin:0;border-radius:14px">${ico(s.i, 22)}</span><b>${i + 1}. ${s.t}</b></div><p style="margin-top:8px"><b>چیست؟</b> ${s.a}</p><p class="dim" style="margin-top:4px"><b>اثر در حساب:</b> ${s.c}</p></div>`).join('')}</div>
    <div class="card" style="margin-top:14px"><h3>فرمول‌های اصلی</h3><ul class="dim" style="margin:0;padding-right:20px"><li>روز کامل = ۸ ساعت؛ نصفه = ۴ ساعت؛ ساعتی = ساعت ÷ ۸.</li><li>اضافه‌کار: (۸ + ساعت‌های اضافه × ضریب) ÷ ۸ — ضریب پیش‌فرض ۱٫۴.</li><li>سود نقدی = واریزی − هزینه مشترک − پرداختی‌ها و مساعده‌ها − پاداش اوستا + جریمه اوستا.</li><li>سود تعهدی = واریزی − هزینه مشترک − کل دستمزد استحقاقی − پاداش اوستا + جریمه اوستا.</li><li>سهم هر اوستا = سود × (کارکرد × ضریب ÷ جمع کارکردهای نهایی).</li></ul></div>`;
};

/* ---------- settings ---------- */
PAGES.settings = box => {
  const s = P().settings, rec = ENV.recovery, snaps = ENV.snaps;
  box.innerHTML = `${lockBanner()}
    <div class="card"><h3>${ico('settings', 18)} تنظیمات پروژه «${esc(P().name)}»</h3>
      <div class="form-grid"><label class="fld"><span>مبنای محاسبه سود</span><select id="sBasis" ${s.locked ? 'disabled' : ''}><option value="cash" ${s.profitBasis === 'cash' ? 'selected' : ''}>نقدی (پیش‌فرض)</option><option value="commitment" ${s.profitBasis === 'commitment' ? 'selected' : ''}>تعهدی — تسویه نهایی</option></select></label>
      <label class="fld"><span>ضریب اضافه‌کار (ساعت بیش از ۸)</span><input id="sOt" data-num inputmode="decimal" value="${fa2en(s.overtimeFactor)}" ${s.locked ? 'disabled' : ''}></label>
      <label class="fld"><span>پوسته</span><select id="sTheme"><option value="system" ${s.theme === 'system' ? 'selected' : ''}>خودکار (سیستم)</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>روشن (کرم)</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>تیره</option></select></label>
      <label class="fld"><span>بازه گزارش</span><button class="btn" type="button" onclick="openRangeModal()">${ico('calendar', 18)} ${rangeText({ from: s.rangeFrom, to: s.rangeTo })}</button></label></div>
      <div class="row wrap"><button class="btn ${s.locked ? '' : 'btn-primary'}" onclick="togglePeriodLock()">${ico(s.locked ? 'unlock' : 'lock', 18)} ${s.locked ? 'باز کردن قفل دوره مالی' : 'قفل کردن دوره مالی'}</button>
      <button class="btn" onclick="renameProject('${P().id}')">${ico('pen', 18)} تغییر نام پروژه</button></div></div>
    <div class="card" style="margin-top:14px"><h3>${ico('shield', 18)} پشتیبان‌گیری و بازیابی</h3><p class="dim" style="margin-bottom:12px">پشتیبان‌ها را خارج از گوشی (ایمیل، فضای ابری یا رایانه) نگه دارید؛ اگر گوشی گم یا خراب شود، فقط همین فایل‌ها حساب شما را برمی‌گردانند.</p>
      <div class="row wrap"><button class="btn btn-primary" onclick="exportFullDatabaseJson()">${ico('download', 18)} پشتیبان کامل (همه پروژه‌ها)</button><button class="btn" onclick="exportProjectJson()">${ico('download', 18)} پشتیبان پروژه فعال</button>
      <button class="btn" onclick="pickBackup(true)">${ico('upload', 18)} بازیابی پشتیبان کامل</button><button class="btn" onclick="pickBackup(false)">${ico('upload', 18)} ورود پروژه از فایل</button></div>
      <div class="card" style="margin-top:14px;background:var(--bg-elev2);box-shadow:none"><div class="row wrap between"><div class="grow"><b>نسخه امن اضطراری</b><div class="dim" style="font-size:13px">${rec ? `${tsText(rec.ts)} — ${esc(rec.reason || '')}` : 'پیش از هر ورود پشتیبان، حذف کاربر یا حذف پروژه به‌طور خودکار ساخته می‌شود.'}</div></div>
      <button class="btn" onclick="restoreRecovery()" ${rec ? '' : 'disabled'}>${ico('refresh', 18)} بازگردانی آخرین نسخه امن</button></div></div>
      <div class="card" style="margin-top:12px;background:var(--bg-elev2);box-shadow:none"><div class="row wrap between"><div class="grow"><b>پشتیبان خودکار چرخشی (۳ نسخه آخر)</b></div>
      <select class="inp" id="sAuto" style="width:auto" aria-label="فاصله پشتیبان خودکار">${[[0, 'خاموش'], [5, 'هر ۵ دقیقه'], [15, 'هر ۱۵ دقیقه'], [30, 'هر ۳۰ دقیقه'], [60, 'هر ۶۰ دقیقه']].map(o => `<option value="${o[0]}" ${ENV.intervalMin === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>
      <div style="margin-top:10px">${snaps.length ? snaps.map((sn, i) => `<div class="row between" style="padding:6px 0;border-top:1px dashed var(--border)"><span class="num">${tsText(sn.ts)}</span><button class="btn btn-sm" data-snap="${i}">بازیابی</button></div>`).reverse().join('') : '<div class="dim" style="font-size:13px">هنوز نسخه‌ای ساخته نشده است.</div>'}</div>
      <button class="btn btn-sm" style="margin-top:8px" onclick="autoBackupTick(true);toast('نسخه پشتیبان ساخته شد','ok');render()">اکنون نسخه بساز</button></div></div>
    <div class="card" style="margin-top:14px"><h3>${ico('help', 18)} سایر</h3><div class="row wrap"><button class="btn" onclick="startOnboarding()">اجرای دوباره آموزش</button><button class="btn" onclick="loadSampleProject()">ساخت پروژه نمونه</button>
      <button class="btn btn-danger" onclick="resetProjectData()">${ico('trash', 18)} پاک‌کردن داده‌های مالی پروژه</button></div>
      <p class="dim" style="margin-top:12px;font-size:12.5px">استایار هیچ دسترسی اینترنتی ندارد؛ همه اطلاعات فقط روی همین دستگاه ذخیره می‌شود. نسخه ۱٫۰</p></div>`;
  $('#sBasis', box).onchange = e => { if (guardLocked()) return; s.profitBasis = e.target.value; saveState(); toast('مبنای سود تغییر کرد', 'ok'); };
  $('#sOt', box).onchange = e => { if (guardLocked()) return; const v = Number(fa2en(e.target.value).replace(',', '.')); if (!isFinite(v) || v < 1 || v > 5) { toast('ضریب باید بین ۱ تا ۵ باشد', 'err'); e.target.value = fa2en(s.overtimeFactor); return; } s.overtimeFactor = v; saveState(); toast('ضریب اضافه‌کار ذخیره شد', 'ok'); };
  $('#sTheme', box).onchange = e => { s.theme = e.target.value; saveState(); applyTheme(); render(); };
  $('#sAuto', box).onchange = e => { ENV.intervalMin = +e.target.value; saveEnv(true); toast('تنظیم پشتیبان خودکار ذخیره شد', 'ok'); };
  $$('[data-snap]', box).forEach(b => b.onclick = () => restoreSnap(+b.dataset.snap));
};
function resetProjectData() {
  if (guardLocked()) return;
  confirmDialog('پاک‌کردن داده‌های مالی', 'حضور، هزینه‌ها، واریزی‌ها، پرداختی‌ها، انتقال‌ها و تعدیل‌های این پروژه پاک می‌شود؛ کاربران، نرخ‌ها و دسته‌ها می‌مانند. پیش از آن نسخه امن ساخته می‌شود.', { danger: true, ok: 'پاک کن' }).then(ok => {
    if (!ok) return; saveRecoverySnapshot('ریست داده‌های پروژه ' + P().name);
    const p = P(); p.attendance = {}; p.expenses = []; p.receipts = []; p.payouts = []; p.transfers = []; p.adjustments = [];
    saveState(); toast('داده‌های مالی پاک شد'); render();
  });
}

/* ---------- bootstrap ---------- */
function bootstrap() {
  S = loadState();
  if (!S) {
    S = freshState(NB ? newProject('پروژه اول') : buildSampleProject());   // browser demo starts with sample data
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
