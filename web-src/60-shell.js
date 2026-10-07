/* ==========================================================================
   App shell: router, navigation, theme, speed-dial, project switching
   ========================================================================== */
const PAGES = {};
PAGES.attendance = box => renderAttendance(box);
const NAV = [
  { id: 'dashboard', t: 'داشبورد', i: 'home' }, { id: 'attendance', t: 'حضور و غیاب', i: 'calendar' },
  { id: 'expenses', t: 'هزینه‌ها', i: 'cart' }, { id: 'receipts', t: 'واریزی‌های کارفرما', i: 'wallet' },
  { id: 'payouts', t: 'پرداختی شاگردها', i: 'receipt' }, { id: 'transfers', t: 'انتقال بین اوستاها', i: 'transfer' },
  { id: 'adjustments', t: 'پاداش، جریمه و مساعده', i: 'bolt' }, { id: 'wages', t: 'دستمزدها', i: 'layers' },
  { id: 'users', t: 'کاربران', i: 'users' }, { id: 'reports', t: 'گزارش‌ها و خروجی', i: 'chart' },
  { id: 'health', t: 'سنجش سلامت داده', i: 'shield' }, { id: 'projects', t: 'پروژه‌ها', i: 'folder' },
  { id: 'guide', t: 'راهنما و آموزش', i: 'help' }, { id: 'settings', t: 'تنظیمات و پشتیبان', i: 'settings' }
];
const BOTTOM = ['dashboard', 'attendance', 'expenses', 'reports'];
const navItem = id => NAV.find(n => n.id === id);

function currentPage() { const h = (location.hash || '').replace(/^#\/?/, '').split('?')[0]; return PAGES[h] ? h : 'dashboard'; }
function go(page) {
  closeAllModals();
  if (currentPage() === page && location.hash === '#/' + page) { render({ top: true }); return; }
  history.pushState({ i: ((history.state && history.state.i) || 0) + 1 }, '', '#/' + page);
  render({ top: true });
}
window.addEventListener('popstate', () => { closeAllModals(); render({ top: true }); });

function emptyState(icon, title, text, action) {
  return `<div class="card empty"><div class="ill">${ico(icon, 34)}</div><h3 style="margin-bottom:6px">${esc(title)}</h3><p style="max-width:420px;margin:0 auto 14px">${text}</p>${action || ''}</div>`;
}
function lockBanner() {
  return P().settings.locked ? `<div class="banner-lock" role="status">${ico('lock', 22)}<div class="grow">دوره مالی قفل است؛ ثبت، ویرایش و حذف غیرفعال است.</div><button class="btn btn-sm" onclick="togglePeriodLock()">باز کردن قفل</button></div>` : '';
}
function staggerIn(box) {
  if (reduceMotion()) return;
  $$('.kpi,.master-card,.tbl tbody tr,.qa-row,.proj-card,.guide-card', box).slice(0, 15).forEach((el, i) => { el.classList.add('enterUp'); el.style.setProperty('--i', i); });
}
function bindTilt(el, max) {
  if (!el || el._tilt || reduceMotion()) return; el._tilt = true; max = max || 8;
  if (!$('.specular-sheen-layer', el)) { const s = document.createElement('span'); s.className = 'specular-sheen-layer'; el.appendChild(s); }
  el.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.setProperty('--ry', ((x - .5) * max) + 'deg'); el.style.setProperty('--rx', ((.5 - y) * max) + 'deg');
    el.style.setProperty('--mx', (x * 100) + '%'); el.style.setProperty('--my', (y * 100) + '%'); el.classList.add('tilt-card-active');
  });
  const off = () => { el.classList.remove('tilt-card-active'); el.style.removeProperty('--rx'); el.style.removeProperty('--ry'); };
  el.addEventListener('pointerleave', off); el.addEventListener('pointercancel', off);
}

/* ---------- chrome ---------- */
function renderChrome(page) {
  const p = P(), cur = navItem(page), locked = p.settings.locked;
  const links = NAV.map((n, i) => `${i === 1 || i === 9 || i === 11 ? '<div class="side-sep"></div>' : ''}<a href="#/${n.id}" data-go="${n.id}" ${n.id === page ? 'aria-current="page"' : ''}>${ico(n.i, 20)}<span>${n.t}</span></a>`).join('');
  $('#sidebar').innerHTML = `<div class="brand"><div class="brand-mark">${ico('file', 22)}</div><div><b>استایار</b><small>دفتر حساب کارگاه</small></div></div>
    <button class="proj-chip ui-ripple" onclick="openProjectSwitcher()" aria-label="تعویض پروژه">${ico('folder', 18)}<span>${esc(p.name)}</span>${ico('more', 16)}</button><nav class="side-nav" aria-label="بخش‌ها">${links}</nav>`;
  $('#topbar').innerHTML = `<h1>${esc(cur ? cur.t : 'استایار')}</h1>
    <button class="btn btn-sm top-proj ui-ripple" onclick="openProjectSwitcher()" aria-label="تعویض پروژه">${ico('folder', 16)}<span style="max-width:110px;overflow:hidden;text-overflow:ellipsis">${esc(p.name)}</span></button>
    ${locked ? `<button class="btn btn-sm btn-icon warn-c" onclick="togglePeriodLock()" aria-label="قفل مالی فعال است" title="قفل مالی فعال است">${ico('lock', 18)}</button>` : ''}
    <button class="btn btn-sm btn-icon" onclick="cycleTheme()" aria-label="تغییر پوسته" title="پوسته: ${themeLabel()}">${ico(document.documentElement.dataset.theme === 'dark' ? 'moon' : 'sun', 18)}</button>`;
  const bn = BOTTOM.map(id => { const n = navItem(id); return `<a class="bn-item ui-ripple" href="#/${id}" data-go="${id}" ${id === page ? 'aria-current="page"' : ''}>${ico(n.i, 22)}<span>${n.t.split(' ')[0]}</span></a>`; }).join('');
  $('#bottomNav').innerHTML = bn + `<button class="bn-item ui-ripple" onclick="openMoreSheet()" aria-label="بیشتر" ${!BOTTOM.includes(page) ? 'aria-current="page"' : ''}>${ico('more', 22)}<span>بیشتر</span></button>`;
}
document.addEventListener('click', e => {
  const a = e.target.closest('a[data-go]'); if (!a) return;
  e.preventDefault(); go(a.dataset.go);
});
function openMoreSheet() {
  modal(`<h2>همه بخش‌ها</h2><div class="more-grid">${NAV.map(n => `<a href="#/${n.id}" data-go="${n.id}">${ico(n.i, 26)}<span>${n.t}</span></a>`).join('')}</div>`, null, null, { label: 'همه بخش‌ها' });
}
function openProjectSwitcher() {
  const cur = S.activeProjectId;
  modal(`<h2>تعویض پروژه</h2><div class="stack">${S.projects.map(p => `<button class="btn ${p.id === cur ? 'btn-primary' : ''}" style="justify-content:space-between" data-sw="${p.id}"><span>${esc(p.name)}</span>${p.id === cur ? ico('check', 18) : ''}</button>`).join('')}
    <button class="btn btn-ghost" onclick="closeModal();go('projects')">${ico('folder', 18)} مدیریت پروژه‌ها</button></div>`,
    (sh, m) => $$('[data-sw]', sh).forEach(b => b.onclick = () => { closeModal(m); switchProject(b.dataset.sw); }), null, { label: 'تعویض پروژه' });
}
function switchProject(id) {
  if (id === S.activeProjectId) return;
  window.saveFlush(); closeAllModals();
  $('#view').innerHTML = '<div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel" style="height:180px"></div>';
  setTimeout(() => { S.activeProjectId = id; saveState(); ATT.q = ''; applyTheme(); render({ top: true }); toast('پروژه «' + P().name + '» باز شد'); }, reduceMotion() ? 0 : 320);
}

/* ---------- theme ---------- */
const themeLabel = () => ({ system: 'خودکار (سیستم)', light: 'روشن (کرم)', dark: 'تیره' }[P().settings.theme] || 'خودکار');
function applyTheme() {
  const t = P().settings.theme, dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  const root = document.documentElement;
  root.classList.add('no-transition');
  root.dataset.theme = dark ? 'dark' : 'light';
  $$('meta[name=theme-color]').forEach(m => { m.content = dark ? '#0a0a0f' : '#efe6d3'; m.removeAttribute('media'); });
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-transition')));
  try { if (NB) NB.setSystemTheme(dark); } catch (e) { /* bridge unavailable */ }
}
function cycleTheme() {
  if (P().settings.theme === undefined) P().settings.theme = 'system';
  const order = ['system', 'light', 'dark'], s = P().settings;
  s.theme = order[(order.indexOf(s.theme) + 1) % 3]; saveState(); applyTheme(); render(); toast('پوسته: ' + themeLabel());
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S && P().settings.theme === 'system') { applyTheme(); render(); } });

/* ---------- speed-dial FAB ---------- */
const DIAL = [
  { t: 'ثبت حضور امروز', i: 'calendar', a: 'att' }, { t: 'ثبت هزینه جدید', i: 'cart', a: 'expense' },
  { t: 'واریزی کارفرما', i: 'wallet', a: 'receipt' }, { t: 'پرداخت به شاگرد', i: 'receipt', a: 'payout' }
];
function renderFab() {
  $('#fab').innerHTML = DIAL.map((d, i) => `<button class="dial-item" style="--i:${i}" tabindex="-1" onclick="triggerDialAction('${d.a}')" aria-label="${d.t}"><span class="ic">${ico(d.i, 22)}</span><span class="tx">${d.t}</span></button>`).join('') +
    `<button class="fab ui-ripple" id="fabBtn" aria-label="عملیات سریع" aria-expanded="false" onclick="toggleSpeedDial()">${ico('plus', 26)}</button>`;
}
function toggleSpeedDial(force) {
  const f = $('#fab'); if (!f) return;
  const open = force == null ? !f.classList.contains('open') : !!force;
  if (open === f.classList.contains('open')) return;
  f.classList.toggle('open', open); $('#dialBackdrop').classList.toggle('on', open);
  const b = $('#fabBtn'); if (b) b.setAttribute('aria-expanded', String(open));
  $$('.dial-item', f).forEach(x => { x.tabIndex = open ? 0 : -1; });
  if (open) vibrate(8);
}
function triggerDialAction(type) {
  toggleSpeedDial(false);
  if (type === 'att') { ATT.date = jTodayStr(); ATT.month = ATT.date.slice(0, 7); ATT.view = 'card'; LS.set('stayar_attview', 'card'); go('attendance'); }
  else if (type === 'expense') crudAdd('expenses');
  else if (type === 'receipt') crudAdd('receipts');
  else if (type === 'payout') crudAdd('payouts');
}

/* ---------- render ---------- */
function render(opts) {
  opts = opts || {};
  const page = currentPage(), box = $('#view');
  renderChrome(page); toggleSpeedDial(false);
  try { PAGES[page](box); } catch (err) { console.error(err); box.innerHTML = `<div class="banner-err">خطا در نمایش این بخش: ${esc(err.message)}</div>`; }
  if (saveBlocked) box.insertAdjacentHTML('afterbegin', `<div class="banner-err">خواندن پایگاه داده ناموفق بود؛ برای محافظت از اطلاعات، ذخیره‌سازی غیرفعال شد. برنامه را ببندید و دوباره باز کنید. (${esc(loadError)})</div>`);
  staggerIn(box); $$('[data-tilt]', box).forEach(el => bindTilt(el, 7));
  bindAllDatePickerTriggers(box); $$('[data-money]', box).forEach(bindMoneyInput);
  if (opts.top) window.scrollTo(0, 0);
  document.title = (navItem(page) ? navItem(page).t + ' — ' : '') + 'استایار';
}

/* Android back button contract: close sheet/modal first, then history.back(), finally exit */
window.nativeBack = function () {
  if (modalStack.length) { closeModal(); return 'modal'; }
  const f = $('#fab'); if (f && f.classList.contains('open')) { toggleSpeedDial(false); return 'dial'; }
  if (history.state && history.state.i > 0) { history.back(); return 'back'; }
  if (currentPage() !== 'dashboard') { history.replaceState({ i: 0 }, '', '#/dashboard'); render({ top: true }); return 'home'; }
  return 'exit';
};
