/* ==========================================================================
   Projects (CRUD + structural cloning), period lock, backups, recovery snapshots
   ========================================================================== */
const freshState = p => ({ version: 2, activeProjectId: p.id, onboarding: null, coachDismissed: false, projects: [p] });

/* ---------- rolling backups + recovery envelope ---------- */
let ENV = { v: 1, intervalMin: 15, snaps: [], recovery: null, last: 0 };
function loadEnv() {
  let raw = null; try { raw = NB ? NB.getAutoBackup() : LS.get(ENV_KEY); } catch (e) { raw = null; }
  if (!raw) return;
  try { const o = JSON.parse(raw); ENV = Object.assign(ENV, o); if (!Array.isArray(ENV.snaps)) ENV.snaps = []; } catch (e) { /* ignore corrupt envelope */ }
}
function saveEnv(loud) {
  const raw = JSON.stringify(ENV);
  try { if (NB) { if (!NB.saveAutoBackup(raw) && loud) toast('ذخیره پشتیبان خودکار ناموفق بود', 'err'); } else if (!LS.set(ENV_KEY, raw) && loud) toast('حافظه برای نسخه امن کافی نیست', 'err'); } catch (e) { /* ignore */ }
}
function saveRecoverySnapshot(reason) {   // emergency copy before anything destructive
  ENV.recovery = { ts: Date.now(), reason: reason || '', json: JSON.stringify(S) }; saveEnv(true);
}
function autoBackupTick(force) {
  if (!S || saveBlocked || (!force && !ENV.intervalMin)) return;
  const now = Date.now(); if (!force && now - ENV.last < ENV.intervalMin * 60000) return;
  ENV.last = now; const json = JSON.stringify(S), last = ENV.snaps[ENV.snaps.length - 1];
  if (!last || last.json !== json) { ENV.snaps.push({ ts: now, json }); ENV.snaps = ENV.snaps.slice(-3); }
  saveEnv(!!force);
}
const tsText = ts => { const d = new Date(ts), j = toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate()); return jFmt(j.jy, j.jm, j.jd) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };

/* light client-side mirror of the native StateValidator (import safety in both environments) */
function clientValidate(s) {
  if (!s || !Array.isArray(s.projects) || !s.projects.length || s.projects.length > 100) return 'تعداد پروژه‌ها باید بین ۱ تا ۱۰۰ باشد';
  const ids = new Set(), amtOk = v => typeof v === 'number' && isFinite(v) && v >= 0;
  for (const p of s.projects) {
    if (!p || !/^[\w.-]{1,64}$/.test(String(p.id))) return 'شناسه پروژه نامعتبر است';
    if (ids.has(p.id)) return 'شناسه پروژه تکراری است'; ids.add(p.id);
    for (const u of p.users || []) { if (!['master', 'apprentice', 'custom'].includes(u.type)) return `نوع کاربر «${u.type}» مجاز نیست (فقط master، apprentice، custom)`; if (!(num(u.workFactor) >= 0)) return 'ضریب کارکرد منفی است'; }
    for (const k of ['receipts', 'expenses', 'payouts', 'transfers', 'adjustments']) for (const r of p[k] || []) { if (!amtOk(r.amount)) return 'مبلغ منفی یا نامعتبر در ' + k; if (!jParse(r.date || r.dateFrom)) return 'تاریخ نامعتبر در ' + k; }
    for (const d of Object.keys(p.attendance || {})) { if (!jParse(d)) return 'تاریخ حضور نامعتبر: ' + d; for (const u of Object.keys(p.attendance[d])) { const v = p.attendance[d][u]; if (attFraction(v, 1.4) === null || (v && v.t === 'h' && v.h > 24)) return 'مقدار حضور نامعتبر در ' + d; } }
  }
  return '';
}
function replaceWholeState(ns, reason) {
  const err = clientValidate(ns); if (err) { toast(err, 'err'); return false; }
  window.saveFlush(); saveRecoverySnapshot(reason);
  const old = S; S = ns;
  if (!persistNow()) { S = old; toast('جایگزینی ناموفق بود؛ داده‌های قبلی دست‌نخورده ماند', 'err'); return false; }
  dirty = false; applyTheme(); closeAllModals(); render({ top: true }); return true;
}
function exportFullDatabaseJson() {
  const blob = new Blob([JSON.stringify({ app: 'stayar', kind: 'full', version: 2, exportedAt: jNowStr(), state: S }, null, 1)], { type: 'application/json' });
  return saveBlob(blob, safeName('backup-all', 'json'), 'application/json');
}
function exportProjectJson() {
  const blob = new Blob([JSON.stringify({ app: 'stayar', kind: 'project', version: 2, exportedAt: jNowStr(), project: P() }, null, 1)], { type: 'application/json' });
  return saveBlob(blob, safeName('project-' + P().id.slice(-4), 'json'), 'application/json');
}
function importBackupText(text, full) {
  let obj; try { obj = JSON.parse(text); } catch (e) { toast('فایل پشتیبان JSON معتبر نیست', 'err'); return; }
  if (full) {
    const ns = normalizeState(obj && obj.state ? obj.state : obj);
    if (!ns) { toast('این فایل یک پشتیبان کامل استایار نیست', 'err'); return; }
    confirmDialog('بازیابی پشتیبان کامل', `همه پروژه‌های فعلی با <b>${ns.projects.length}</b> پروژه‌ی داخل فایل جایگزین می‌شود. پیش از آن یک نسخه امن از وضعیت فعلی ذخیره می‌شود.`, { danger: true, ok: 'جایگزین کن' }).then(ok => { if (ok && replaceWholeState(ns, 'ورود پشتیبان کامل')) toast('پشتیبان بازیابی شد', 'ok'); });
  } else {
    const proj = obj && obj.project ? obj.project : (obj && obj.projects && obj.projects[0]) || obj;
    const tmp = normalizeState({ projects: [proj] }); if (!tmp || !Array.isArray(proj.users)) { toast('این فایل یک پشتیبان پروژه استایار نیست', 'err'); return; }
    const np = tmp.projects[0]; np.id = uid(); np.name = (np.name || 'پروژه') + ' (وارد شده)'; np.settings.locked = false;
    const ns = JSON.parse(JSON.stringify(S)); ns.projects.push(np); ns.activeProjectId = np.id;
    confirmDialog('ورود پروژه', `پروژه «${esc(np.name)}» به‌عنوان یک پروژه جدید اضافه می‌شود و پروژه‌های فعلی دست‌نخورده می‌مانند.`, { ok: 'افزودن' }).then(ok => { if (ok && replaceWholeState(ns, 'ورود پروژه')) toast('پروژه اضافه شد', 'ok'); });
  }
}
window.onNativeBackup = (text, full) => importBackupText(text, !!full);
function pickBackup(full) {
  if (NB) { try { NB.pickJsonBackup(!!full); } catch (e) { toast('انتخابگر فایل در دسترس نیست', 'err'); } return; }
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return; if (f.size > 64 * 1024 * 1024) { toast('فایل بیش از ۶۴ مگابایت است', 'err'); return; } f.text().then(t => importBackupText(t, full)); };
  inp.click();
}
function restoreRecovery() {
  if (!ENV.recovery) { toast('هنوز نسخه امنی ذخیره نشده است', 'err'); return; }
  confirmDialog('بازگردانی آخرین نسخه امن', `نسخه‌ی <b>${tsText(ENV.recovery.ts)}</b> (${esc(ENV.recovery.reason || 'بدون شرح')}) بازگردانی می‌شود.`, { ok: 'بازگردانی' }).then(ok => {
    if (!ok) return; let ns; try { ns = normalizeState(JSON.parse(ENV.recovery.json)); } catch (e) { ns = null; }
    if (!ns) { toast('نسخه امن خراب است', 'err'); return; }
    const keep = ENV.recovery; if (replaceWholeState(ns, 'پیش از بازگردانی نسخه امن')) { ENV.recovery = keep; saveEnv(); toast('نسخه امن بازگردانی شد', 'ok'); }
  });
}
function restoreSnap(i) {
  const sn = ENV.snaps[i]; if (!sn) return;
  confirmDialog('بازیابی پشتیبان خودکار', `وضعیت ثبت‌شده در <b>${tsText(sn.ts)}</b> جایگزین می‌شود.`, { danger: true, ok: 'بازیابی' }).then(ok => {
    if (!ok) return; let ns; try { ns = normalizeState(JSON.parse(sn.json)); } catch (e) { ns = null; }
    if (ns && replaceWholeState(ns, 'پیش از بازیابی پشتیبان خودکار')) toast('بازیابی شد', 'ok');
  });
}

/* ---------- period lock ---------- */
async function togglePeriodLock() {
  const s = P().settings;
  if (!s.locked) { if (!(await confirmDialog('قفل دوره مالی', 'پس از قفل، حضور، هزینه‌ها، واریزی‌ها، پرداختی‌ها، ضرایب و کاربران قابل ویرایش، افزودن یا حذف نیستند. آن را پس از تسویه حساب نهایی فعال کنید.', { ok: 'قفل کن' }))) return; s.locked = true; }
  else { if (!(await confirmDialog('باز کردن قفل مالی', 'با باز شدن قفل، اطلاعات دوره تسویه‌شده دوباره قابل تغییر می‌شود. ادامه می‌دهید؟', { danger: true, ok: 'باز کن' }))) return; s.locked = false; }
  saveState(); vibrate(20); toast(s.locked ? 'دوره مالی قفل شد' : 'قفل باز شد', 'ok'); render();
}

/* ---------- projects ---------- */
function addProject() {
  if (S.projects.length >= 100) { toast('حداکثر ۱۰۰ پروژه مجاز است', 'err'); return; }
  openForm({ title: 'پروژه جدید', fields: [{ k: 'name', label: 'نام پروژه', type: 'text', required: true, full: true, max: 80, ph: 'مثلاً ساختمان مسکونی گلستان' }], submit: 'ساخت پروژه',
    onSubmit: v => { const np = newProject(v.name); S.projects.push(np); saveState(); closeAllModals(); switchProject(np.id); return true; } });
}
function renameProject(id) {
  const p = S.projects.find(x => x.id === id); if (!p) return;
  if (p.settings.locked) { toast('پروژه قفل است', 'err'); return; }
  openForm({ title: 'تغییر نام پروژه', fields: [{ k: 'name', label: 'نام پروژه', type: 'text', required: true, full: true, max: 80 }], values: { name: p.name },
    onSubmit: v => { p.name = v.name; saveState(); render(); toast('نام تغییر کرد', 'ok'); return true; } });
}
function cloneProject(id) {   // copies structure only: users, factors, wage history, categories, settings
  const src = S.projects.find(p => p.id === id); if (!src) return;
  if (S.projects.length >= 100) { toast('حداکثر ۱۰۰ پروژه مجاز است', 'err'); return; }
  const map = {}, now = Date.now();
  const np = {
    id: uid(), name: src.name + ' (تکثیر)', createdAt: now, settings: Object.assign({}, src.settings, { locked: false, rangeFrom: '', rangeTo: '' }),
    users: src.users.filter(u => !u.deletedAt).map(u => { const n = Object.assign({}, u, { id: uid(), createdAt: now }); map[u.id] = n.id; return n; }),
    wages: [], attendance: {}, expenses: [], receipts: [], payouts: [], transfers: [], adjustments: [], categories: src.categories.map(c => ({ id: uid(), name: c.name }))
  };
  np.wages = src.wages.filter(w => map[w.userId]).map(w => ({ id: uid(), userId: map[w.userId], rate: w.rate, effectiveDate: w.effectiveDate }));
  S.projects.push(np); saveState(); toast('ساختار پروژه تکثیر شد؛ داده‌های مالی صفر است', 'ok'); switchProject(np.id);
}
async function deleteProject(id) {
  const p = S.projects.find(x => x.id === id); if (!p) return;
  if (S.projects.length < 2) { toast('آخرین پروژه قابل حذف نیست', 'err'); return; }
  if (!(await confirmDialog('حذف پروژه', `پروژه «<b>${esc(p.name)}</b>» با تمام اطلاعاتش حذف می‌شود. (مرحله ۱ از ۲)`, { danger: true, ok: 'ادامه' }))) return;
  modal(`<h2>تأیید نهایی حذف</h2><p class="dim" style="margin-bottom:12px">برای حذف، نام پروژه را دقیقاً بنویسید: <b>${esc(p.name)}</b></p><input class="inp" id="delName" autocomplete="off" aria-label="نام پروژه">
    <div class="row wrap" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-c>انصراف</button><button class="btn btn-danger" id="delGo" disabled>حذف همیشگی</button></div>`,
    (sh, m) => {
      $('#delName', sh).oninput = e => { $('#delGo', sh).disabled = e.target.value.trim() !== p.name; };
      $('[data-c]', sh).onclick = () => closeModal(m);
      $('#delGo', sh).onclick = () => {
        saveRecoverySnapshot('حذف پروژه ' + p.name); S.projects = S.projects.filter(x => x.id !== id);
        if (S.activeProjectId === id) S.activeProjectId = S.projects[0].id;
        saveState(); closeModal(m); applyTheme(); render(); toast('پروژه حذف شد');
      };
    }, null, { label: 'تأیید حذف پروژه' });
}
PAGES.projects = box => {
  box.innerHTML = `<div class="row wrap between" style="margin-bottom:12px"><div class="dim grow">هر پروژه (ساختمان یا کار مستقل) حساب، کاربران و تنظیمات جدا دارد. «تکثیر ساختار» فقط اوستاها، شاگردها، ضرایب، نرخ‌ها و دسته‌ها را کپی می‌کند و داده‌های مالی را صفر می‌گذارد.</div>
    <button class="btn btn-primary" onclick="addProject()">${ico('plus', 18)} پروژه جدید</button></div>
    <div class="master-grid">${S.projects.map(p => {
    const act = p.id === S.activeProjectId, n = p.users.filter(u => !u.deletedAt).length;
    return `<div class="card proj-card" style="${act ? 'border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-glow)' : ''}"><div class="row between"><b style="font-size:16px">${esc(p.name)}</b>${act ? '<span class="badge ok">باز</span>' : ''}${p.settings.locked ? `<span class="badge warn">${ico('lock', 12)} قفل</span>` : ''}</div>
      <div class="dim" style="font-size:12.5px;margin:6px 0 12px">${n} نفر · ${Object.keys(p.attendance).length} روز حضور · ${p.expenses.length} هزینه · ساخت: ${tsText(p.createdAt).split(' ')[0]}</div>
      <div class="row wrap">${act ? '' : `<button class="btn btn-sm btn-primary" data-open="${p.id}">باز کردن</button>`}<button class="btn btn-sm" data-ren="${p.id}">${ico('pen', 15)} نام</button><button class="btn btn-sm" data-clone="${p.id}">${ico('layers', 15)} تکثیر ساختار</button><button class="btn btn-sm btn-danger btn-icon" data-del="${p.id}" aria-label="حذف پروژه">${ico('trash', 15)}</button></div></div>`;
  }).join('')}</div>`;
  $$('[data-open]', box).forEach(b => b.onclick = () => switchProject(b.dataset.open));
  $$('[data-ren]', box).forEach(b => b.onclick = () => renameProject(b.dataset.ren));
  $$('[data-clone]', box).forEach(b => b.onclick = () => cloneProject(b.dataset.clone));
  $$('[data-del]', box).forEach(b => b.onclick = () => deleteProject(b.dataset.del));
};

/* ---------- sample project (demo / first browser run) ---------- */
function buildSampleProject() {
  const now = Date.now(), t = jNowParts(), today = jTodayStr(), mk = (name, role, type, wf, main) => ({ id: uid(), name, role, type, workFactor: wf, active: true, main: !!main, createdAt: now, deletedAt: null });
  const p = newProject('نمونه: ساختمان سه‌طبقه گلستان');
  const m1 = p.users[0]; m1.name = 'اوستا رضا'; const m2 = mk('اوستا محمد', 'اوستا', 'master', 0.8, false);
  const a1 = mk('علی رضایی', 'شاگرد', 'apprentice', 1), a2 = mk('حسین کریمی', 'شاگرد', 'apprentice', 1), c1 = mk('کارگر ساده', 'کارگر', 'custom', 1);
  p.users.push(m2, a1, a2, c1);
  const start = jFmt(t.jy, t.jm, 1), mid = jFmt(t.jy, t.jm, 12);
  p.wages.push({ id: uid(), userId: a1.id, rate: 1300000, effectiveDate: jAddDays(start, -60) }, { id: uid(), userId: a1.id, rate: 1500000, effectiveDate: mid },
    { id: uid(), userId: a2.id, rate: 1100000, effectiveDate: jAddDays(start, -60) }, { id: uid(), userId: c1.id, rate: 900000, effectiveDate: jAddDays(start, -60) });
  let seed = 7; const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const span = Math.min(24, Math.max(6, jDaysBetween(start, today) + 1));
  for (let i = 0; i < span; i++) {
    const d = jAddDays(start, i); if (jDowStr(d) === 'جمعه' || d > today) continue; p.attendance[d] = {};
    p.users.forEach(u => {
      const r = rnd(); let v = 1;
      if (u.type === 'master') v = r < .9 ? 1 : 0.5;
      else v = r < .68 ? 1 : r < .8 ? 0.5 : r < .88 ? { t: 'h', h: 10 } : r < .95 ? { t: 'h', h: 6 } : 0;
      p.attendance[d][u.id] = v;
    });
  }
  const cat = i => p.categories[i].id, dd = k => jAddDays(start, k), mkRec = o => Object.assign({ id: uid(), active: true, createdAt: now, updatedAt: now }, o);
  p.receipts.push(mkRec({ dateFrom: dd(0), dateTo: dd(10), amount: 32000000, description: 'پیش‌پرداخت کارفرما' }), mkRec({ dateFrom: dd(11), dateTo: dd(22), amount: 24000000, description: 'صورت‌وضعیت دوم' }));
  p.expenses.push(mkRec({ date: dd(1), description: 'خرید سیمان و ماسه', categoryId: cat(0), payerId: 'shared', amount: 4200000 }), mkRec({ date: dd(3), description: 'کرایه کامیون', categoryId: cat(1), payerId: 'shared', amount: 1500000 }),
    mkRec({ date: dd(5), description: 'میلگرد', categoryId: cat(0), payerId: 'shared', amount: 6800000 }), mkRec({ date: dd(6), description: 'ناهار کارگران', categoryId: cat(3), payerId: m1.id, amount: 680000 }),
    mkRec({ date: dd(8), description: 'تعمیر بتون‌ساز', categoryId: cat(2), payerId: m2.id, amount: 950000 }), mkRec({ date: dd(9), description: 'خرید متفرقه (بدون دسته)', categoryId: null, payerId: 'shared', amount: 350000 }));
  p.payouts.push(mkRec({ date: dd(6), userId: a1.id, amount: 3000000, description: 'علی‌الحساب' }), mkRec({ date: dd(7), userId: a2.id, amount: 2000000, description: 'علی‌الحساب' }), mkRec({ date: dd(9), userId: c1.id, amount: 1500000, description: 'هفته اول' }));
  p.transfers.push(mkRec({ date: dd(9), fromId: m1.id, toId: m2.id, amount: 1000000, description: 'تسویه قرض', kind: 'peer' }));
  p.adjustments.push(mkRec({ date: dd(10), userId: a1.id, kind: 'bonus', amount: 500000, description: 'پاداش کار تمیز' }), mkRec({ date: dd(10), userId: a2.id, kind: 'assistance', amount: 400000, description: 'مساعده' }), mkRec({ date: dd(11), userId: c1.id, kind: 'penalty', amount: 150000, description: 'جریمه غیبت بدون خبر' }));
  p.settings.rangeFrom = start; p.settings.rangeTo = today;
  return p;
}
function loadSampleProject() {
  if (S.projects.length >= 100) { toast('حداکثر ۱۰۰ پروژه مجاز است', 'err'); return; }
  const p = buildSampleProject(); S.projects.push(p); saveState(); switchProject(p.id);
}
