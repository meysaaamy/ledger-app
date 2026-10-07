/* ==========================================================================
   Attendance: mobile card view + calendar matrix with scroll anchoring
   ========================================================================== */
const ATT = { view: null, date: jTodayStr(), month: jTodayStr().slice(0, 7), q: '', changed: null };
const TYPE_ORDER = { master: 0, apprentice: 1, custom: 2 };
const attUsers = () => liveUsers().filter(u => u.active !== false).sort((a, b) => (TYPE_ORDER[a.type] - TYPE_ORDER[b.type]) || (a.createdAt - b.createdAt));
function getAtt(date, userId) { const d = P().attendance[date]; return d ? d[userId] : undefined; }
function setAtt(date, userId, v) {
  if (guardLocked()) return false;
  const p = P();
  if (v === undefined || v === null) {
    if (p.attendance[date]) { delete p.attendance[date][userId]; if (!Object.keys(p.attendance[date]).length) delete p.attendance[date]; }
  } else (p.attendance[date] || (p.attendance[date] = {}))[userId] = v;
  saveState(); return true;
}
function attKind(v) { return v === 1 ? 'full' : v === 0.5 ? 'half' : v === 0 ? 'abs' : (v && v.t === 'h') ? 'hour' : 'empty'; }
function pickHours(current, cb) {
  const cur = current && current.t === 'h' ? current.h : null;
  modal(`<h2>ثبت ساعت کارکرد</h2><p class="dim" style="margin-bottom:6px">ساعت کار پایه ۸ ساعت است؛ ساعت‌های بیشتر با ضریب اضافه‌کار (${fa2en(otFactor())}) حساب می‌شود.</p>
    <div class="status-menu">${Array.from({ length: 24 }, (_, i) => `<button type="button" data-h="${i + 1}" class="${cur === i + 1 ? 'on' : ''}">${i + 1}</button>`).join('')}</div>
    <div class="row" style="justify-content:flex-end"><button class="btn" data-cancel>انصراف</button></div>`,
    (sh, m) => {
      $$('[data-h]', sh).forEach(b => b.onclick = () => { vibrate(8); closeModal(m); cb({ t: 'h', h: +b.dataset.h }); });
      $('[data-cancel]', sh).onclick = () => closeModal(m);
    }, null, { label: 'ساعت کارکرد' });
}
function attApply(date, userId, act) {   // one entry point for every status change
  const cur = getAtt(date, userId);
  const done = v => { if (setAtt(date, userId, v)) { vibrate(8); tick(1200); ATT.changed = date + '|' + userId; attRefresh(); } };
  if (act === 'hour') { pickHours(cur, done); return; }
  const map = { full: 1, half: 0.5, abs: 0 };
  done(attKind(cur) === act ? undefined : map[act]);
}
function attRefresh() {
  if ($('#attBody')) { ATT.view === 'card' ? renderAttCards() : refreshMatrix(); }
  $$('.day-sheet-list').forEach(el => { el.innerHTML = personCardsHtml(el.dataset.date, ''); });
}

/* ---------- page ---------- */
function renderAttendance(box) {
  if (!ATT.view) ATT.view = LS.get('stayar_attview') || (innerWidth < 700 ? 'card' : 'matrix');
  if (!attUsers().length) { box.innerHTML = emptyState('users', 'هیچ نیروی فعالی وجود ندارد', 'ابتدا اوستا، شاگرد یا پرسنل را در بخش «کاربران» تعریف کنید.', '<button class="btn btn-primary" onclick="go(\'users\')">رفتن به کاربران</button>'); return; }
  box.innerHTML = `${lockBanner()}<div class="att-tools"><div class="seg" role="group" aria-label="نوع نمایش حضور">
    <button data-v="card" aria-pressed="${ATT.view === 'card'}">${ico('users', 16)} کارتی (موبایل)</button>
    <button data-v="matrix" aria-pressed="${ATT.view === 'matrix'}">${ico('calendar', 16)} ماتریس ماهانه</button></div></div><div id="attBody"></div>`;
  $$('.seg [data-v]', box).forEach(b => b.onclick = () => {
    ATT.view = b.dataset.v; LS.set('stayar_attview', ATT.view);
    $$('.seg [data-v]', box).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    renderAttBody();
  });
  renderAttBody();
}
function renderAttBody() { ATT.view === 'card' ? renderAttCards() : renderMatrix(); }

/* ---------- card view ---------- */
function personCardsHtml(date, q) {
  const list = attUsers().filter(u => !q || u.name.includes(q));
  if (!list.length) return '<div class="empty">موردی پیدا نشد</div>';
  return list.map((u, i) => {
    const v = getAtt(date, u.id), k = attKind(v), f = attFraction(v);
    const b = (act, label, sub) => `<button class="att-btn att-ripple ${act} ${k === (act === 'abs' ? 'abs' : act) ? 'on' : ''}" data-act="${act}" data-u="${u.id}" data-d="${date}" aria-pressed="${k === act}">${label}<small>${sub}</small></button>`;
    return `<div class="att-person ${i < 15 ? 'enterUp' : ''}" style="--i:${i}"><div class="who"><div class="avatar">${esc(u.name.trim().charAt(0))}</div>
      <div class="grow"><b>${esc(u.name)}</b><div class="dim" style="font-size:12px">${esc(u.role || TYPE_FA[u.type])} · ${TYPE_FA[u.type]}</div></div>
      ${f != null ? `<span class="badge ${k === 'abs' ? 'bad' : 'ok'}">${fmtDays(f)} روز</span>` : '<span class="badge">ثبت نشده</span>'}</div>
      <div class="att-btns">${b('full', 'کامل', '۸ ساعت')}${b('half', 'نصفه', '۴ ساعت')}${b('hour', k === 'hour' ? fa2en(v.h) + ' ساعت' : 'ساعتی', k === 'hour' ? 'تغییر' : 'اضافه‌کار')}${b('abs', 'غایب', 'صفر')}</div></div>`;
  }).join('');
}
function bindPersonCards(root) {
  root.addEventListener('click', e => {
    const b = e.target.closest('.att-btn'); if (!b) return;
    attApply(b.dataset.d, b.dataset.u, b.dataset.act);
  });
}
function markAllPresent(date, done) {
  if (guardLocked()) return;
  confirmDialog('حاضر زدن همه', `برای همه پرسنل فعال در تاریخ <b class="num">${date}</b> وضعیت «کامل (۸ ساعت)» ثبت می‌شود و وضعیت قبلی جایگزین خواهد شد. ادامه می‌دهید؟`, { ok: 'بله، حاضر بزن' }).then(ok => {
    if (!ok) return;
    attUsers().forEach(u => setAtt(date, u.id, 1)); vibrate(15); toast('حضور کامل برای همه ثبت شد', 'ok'); attRefresh(); if (done) done();
  });
}
function renderAttCards() {
  const body = $('#attBody'), d = jParse(ATT.date) || jParse(jTodayStr());
  body.innerHTML = `${!S.coachDismissed ? `<div class="coach" id="coach">${ico('help', 22)}<div class="grow">با یک لمس وضعیت هر نفر را ثبت کنید؛ لمس دوباره‌ی همان دکمه، وضعیت را پاک می‌کند. برای تغییر روز، روی تاریخ درخشان بزنید.</div><button class="btn btn-sm" id="coachX">فهمیدم</button></div>` : ''}
    <div class="date-card" id="dateCard"><button class="nav ui-ripple" data-n="-1" aria-label="روز قبل">${ico('back', 22)}</button>
      <div class="mid" id="dateMid" tabindex="0" role="button" aria-label="انتخاب تاریخ"><div class="sm">${jDowStr(ATT.date)}${ATT.date === jTodayStr() ? ' — امروز' : ''}</div><div class="big num">${d.jd} ${MONTHS_FA[d.jm - 1]}</div><div class="sm num">${ATT.date}</div></div>
      <button class="nav ui-ripple" data-n="1" aria-label="روز بعد">${ico('forward', 22)}</button></div>
    <div class="att-tools" style="margin-top:12px"><label class="grow" style="position:relative;min-width:180px"><span class="sr-only">جستجوی نام</span>
      <input class="inp" id="attQ" placeholder="جستجوی نام..." value="${esc(ATT.q)}" style="padding-right:40px"><span style="position:absolute;right:12px;top:12px;color:var(--text-dim)">${ico('search', 20)}</span></label>
      <button class="btn btn-primary" id="allPresent">${ico('check', 18)} حاضر زدن همه</button></div>
    <div id="attList">${personCardsHtml(ATT.date, ATT.q)}</div>`;
  const nav = n => { ATT.date = jAddDays(ATT.date, n); vibrate(6); renderAttCards(); };
  $$('.date-card .nav', body).forEach(b => b.onclick = () => nav(+b.dataset.n));
  const openPick = () => openJalaliDatePicker(ATT.date, v => { ATT.date = v; renderAttCards(); });
  $('#dateMid', body).onclick = openPick; $('#dateMid', body).onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPick(); } };
  $('#attQ', body).oninput = e => { ATT.q = e.target.value.trim(); $('#attList').innerHTML = personCardsHtml(ATT.date, ATT.q); };
  $('#allPresent', body).onclick = () => markAllPresent(ATT.date);
  const cx = $('#coachX', body); if (cx) cx.onclick = () => { S.coachDismissed = true; saveState(); $('#coach').remove(); };
  if (!body._bound) { body._bound = true; bindPersonCards(body); }
  bindTilt($('#dateCard'), 4);
}
function openDaySheet(date) {
  modal(`<h2>ثبت گروهی حضور — <span class="num">${date}</span></h2><p class="dim" style="margin:-6px 0 10px">${jDowStr(date)}</p>
    <button class="btn btn-primary" style="width:100%;margin-bottom:12px" data-all>${ico('check', 18)} حاضر زدن همه</button>
    <div class="day-sheet-list" data-date="${date}">${personCardsHtml(date, '')}</div>`,
    (sh, m) => { bindPersonCards(sh); $('[data-all]', sh).onclick = () => markAllPresent(date); }, null, { label: 'ثبت گروهی حضور روز ' + date });
}

/* ---------- calendar matrix ---------- */
function matrixHtml() {
  const users = attUsers(), p = P(), [y, m] = ATT.month.split('/').map(Number), len = jalaaliMonthLength(y, m), today = jTodayStr(), n = users.length;
  const totals = users.map(() => 0);
  let h = `<div class="att-grid ${len === 31 ? 'cv-disabled' : ''}" role="grid" aria-label="ماتریس حضور ${MONTHS_FA[m - 1]} ${y}" style="--n:${n}">
    <div class="att-row head" role="row" style="--n:${n}"><div class="att-c sticky-date" role="columnheader">روز</div><div class="att-c sticky-day" role="columnheader">هفته</div>
    ${users.map(u => `<div class="att-c" role="columnheader" title="${esc(u.name)}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:88px">${esc(u.name)}</span></div>`).join('')}</div>`;
  for (let d = 1; d <= len; d++) {
    const date = y + '/' + pad2(m) + '/' + pad2(d), dow = jDowStr(date), day = p.attendance[date] || {};
    h += `<div class="att-row ${dow === 'جمعه' ? 'fri' : ''} ${date === today ? 'today' : ''}" role="row" data-date="${date}" style="--n:${n}">
      <div class="att-c sticky-date num" role="rowheader" data-day="${date}" tabindex="0" aria-label="ثبت گروهی ${date}">${pad2(d)}</div><div class="att-c sticky-day">${dow}</div>`;
    users.forEach((u, i) => {
      const v = day[u.id], k = attKind(v), f = attFraction(v); if (f != null) totals[i] += f;
      const txt = k === 'full' ? '✓' : k === 'half' ? '½' : k === 'abs' ? '✗' : k === 'hour' ? fa2en(v.h) + 'س' : '·';
      h += `<div class="att-c" role="gridcell"><button class="att-cell s-${k}" data-d="${date}" data-u="${u.id}" aria-label="${esc(u.name)} — ${date}: ${attLabel(v)}">${txt}</button></div>`;
    });
    h += '</div>';
  }
  h += `<div class="att-row foot" role="row" style="--n:${n}"><div class="att-c sticky-date" style="grid-column:span 1">جمع</div><div class="att-c sticky-day">روز</div>${totals.map(t => `<div class="att-c num">${fmtDays(t)}</div>`).join('')}</div></div>`;
  return h;
}
function renderMatrix() {
  const body = $('#attBody'), [y, m] = ATT.month.split('/').map(Number);
  body.innerHTML = `<div class="matrix-tools"><button class="btn btn-sm btn-icon" data-mn="-1" aria-label="ماه قبل">${ico('back', 18)}</button>
    <b style="min-width:130px;text-align:center">${MONTHS_FA[m - 1]} <span class="num">${y}</span></b><button class="btn btn-sm btn-icon" data-mn="1" aria-label="ماه بعد">${ico('forward', 18)}</button>
    <button class="btn btn-sm" id="mToday">این ماه</button><span class="dim" style="font-size:12.5px;flex-basis:100%">لمس: چرخش وضعیت · نگه‌داشتن: ساعت دقیق · لمس شماره روز: ثبت گروهی</span></div>
    <div class="att-wrap" id="attWrap" tabindex="-1">${matrixHtml()}</div>`;
  $$('[data-mn]', body).forEach(b => b.onclick = () => { ATT.month = jAddMonths(ATT.month, +b.dataset.mn); renderMatrix(); });
  $('#mToday', body).onclick = () => { ATT.month = jTodayStr().slice(0, 7); renderMatrix(); };
  bindMatrix($('#attWrap'));
  if (!ATT._todayScrolled && ATT.month === jTodayStr().slice(0, 7)) { ATT._todayScrolled = true; const r = $('.att-row.today', body); if (r) requestAnimationFrame(() => { const w = $('#attWrap'); w.scrollTop = Math.max(0, r.offsetTop - 120); }); }
}
function attScrollState() {
  const wrap = $('#attWrap'); if (!wrap) return null;
  const head = $('.att-row.head', wrap), top = wrap.getBoundingClientRect().top + (head ? head.offsetHeight : 0);
  let anchor = null, off = 0;
  for (const r of $$('.att-row[data-date]', wrap)) { const b = r.getBoundingClientRect(); if (b.bottom > top + 2) { anchor = r.dataset.date; off = b.top - top; break; } }
  return { left: wrap.scrollLeft, top: wrap.scrollTop, anchor, off, winY: window.scrollY };
}
function attScrollRestore(state) {   // three consecutive frames: layout, content-visibility and fonts settle
  if (!state) return; let n = 0;
  const step = () => {
    const wrap = $('#attWrap'); if (!wrap) return;
    wrap.scrollLeft = state.left;
    const row = state.anchor && $(`.att-row[data-date="${state.anchor}"]`, wrap);
    if (row) {
      const head = $('.att-row.head', wrap), top = wrap.getBoundingClientRect().top + (head ? head.offsetHeight : 0);
      wrap.scrollTop += row.getBoundingClientRect().top - top - state.off;
    } else wrap.scrollTop = state.top;
    window.scrollTo(window.scrollX, state.winY);
    if (++n < 3) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function refreshMatrix() {
  const wrap = $('#attWrap'); if (!wrap) return;
  const state = attScrollState(), changed = ATT.changed; ATT.changed = null;
  wrap.innerHTML = matrixHtml();
  attScrollRestore(state);
  if (changed) {
    const [d, u] = changed.split('|'), cell = $(`.att-cell[data-d="${d}"][data-u="${u}"]`, wrap);
    if (cell) { cell.classList.add('status-pop'); const s = document.createElement('i'); s.className = 'spark'; cell.appendChild(s); setTimeout(() => s.remove(), 550); }
  }
}
function cycleCell(date, userId) {
  const k = attKind(getAtt(date, userId));
  const next = { empty: 1, full: 0.5, half: 0, abs: undefined, hour: undefined }[k];
  if (setAtt(date, userId, next)) { vibrate(8); tick(1300); ATT.changed = date + '|' + userId; refreshMatrix(); }
}
function openCellMenu(date, userId) {
  if (guardLocked()) return;
  const cur = getAtt(date, userId), hrs = cur && cur.t === 'h' ? cur.h : null;
  modal(`<h2>${esc(userName(userId))}</h2><p class="dim" style="margin:-6px 0 10px"><span class="num">${date}</span> — ${jDowStr(date)}</p>
    <div class="status-menu" style="grid-template-columns:repeat(4,1fr)"><button data-v="1" class="${cur === 1 ? 'on' : ''}">کامل</button><button data-v="0.5" class="${cur === 0.5 ? 'on' : ''}">نصفه</button><button data-v="0" class="${cur === 0 ? 'on' : ''}">غایب</button><button data-v="clear">پاک کردن</button></div>
    <div class="dim" style="font-size:13px">ساعت دقیق کارکرد (۱ تا ۲۴):</div>
    <div class="status-menu">${Array.from({ length: 24 }, (_, i) => `<button data-h="${i + 1}" class="${hrs === i + 1 ? 'on' : ''}">${i + 1}</button>`).join('')}</div>`,
    (sh, m) => {
      const put = v => { closeModal(m); if (setAtt(date, userId, v)) { vibrate(10); ATT.changed = date + '|' + userId; attRefresh(); } };
      $$('[data-v]', sh).forEach(b => b.onclick = () => put(b.dataset.v === 'clear' ? undefined : +b.dataset.v));
      $$('[data-h]', sh).forEach(b => b.onclick = () => put({ t: 'h', h: +b.dataset.h }));
    }, null, { label: 'وضعیت حضور' });
}
function bindMatrix(wrap) {
  let timer = 0, sx = 0, sy = 0, fired = false, target = null;
  const clear = () => { clearTimeout(timer); target = null; };
  wrap.addEventListener('pointerdown', e => {
    const c = e.target.closest('.att-cell'); if (!c) return;
    target = c; fired = false; sx = e.clientX; sy = e.clientY;
    timer = setTimeout(() => { fired = true; vibrate(18); openCellMenu(c.dataset.d, c.dataset.u); target = null; }, 430);   // long-press
  });
  wrap.addEventListener('pointermove', e => { if (target && (Math.abs(e.clientX - sx) > 8 || Math.abs(e.clientY - sy) > 8)) clear(); });
  wrap.addEventListener('pointerup', e => {
    const c = target; clearTimeout(timer);
    if (c && !fired && e.target.closest('.att-cell') === c) cycleCell(c.dataset.d, c.dataset.u);
    target = null;
  });
  wrap.addEventListener('pointercancel', clear);
  wrap.addEventListener('contextmenu', e => { if (e.target.closest('.att-cell')) e.preventDefault(); });
  wrap.addEventListener('click', e => {
    const dEl = e.target.closest('[data-day]'); if (dEl) { openDaySheet(dEl.dataset.day); return; }
  });
  wrap.addEventListener('keydown', e => {
    const c = e.target.closest('.att-cell');
    if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openCellMenu(c.dataset.d, c.dataset.u); return; }
    const dEl = e.target.closest('[data-day]'); if (dEl && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDaySheet(dEl.dataset.day); }
  });
}
