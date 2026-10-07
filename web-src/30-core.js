/* ==========================================================================
   Core: storage, bridge helpers, icons, toast, modal (FLIP + drag), forms
   ========================================================================== */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const NB = window.NativeBridge || null;
const LS_KEY = 'stayar_state_v2', ENV_KEY = 'stayar_env_v1';
const memLS = {};
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return memLS[k] || null; } },
  set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { memLS[k] = v; return false; } }
};
let saveBlocked = false, loadError = '', dirty = false, saveTimer = null;

function normalizeState(s) {
  if (!s || !Array.isArray(s.projects) || !s.projects.length) return null;
  s.projects.forEach(p => {
    p.id = String(p.id || uid()); p.name = p.name || 'پروژه'; p.createdAt = p.createdAt || Date.now();
    p.settings = Object.assign(defaultSettings(), p.settings || {});
    ['users', 'wages', 'expenses', 'receipts', 'payouts', 'transfers', 'adjustments', 'categories'].forEach(k => { if (!Array.isArray(p[k])) p[k] = []; });
    if (!p.attendance || typeof p.attendance !== 'object' || Array.isArray(p.attendance)) p.attendance = {};
  });
  if (!s.projects.some(p => p.id === s.activeProjectId)) s.activeProjectId = s.projects[0].id;
  s.onboarding = s.onboarding === 'completed' || s.onboarding === 'skipped' ? s.onboarding : null;
  s.coachDismissed = !!s.coachDismissed; s.version = 2;
  return s;
}
function loadState() {
  let raw = null;
  try { raw = NB ? NB.getState() : LS.get(LS_KEY); } catch (e) { raw = null; }
  if (!raw) return null;
  try {
    const o = JSON.parse(raw);
    if (o && o.error) { saveBlocked = true; loadError = o.error; return null; } // never overwrite unreadable data
    return normalizeState(o);
  } catch (e) { if (NB) { saveBlocked = true; loadError = 'JSON'; } return null; }
}
function persistNow() {
  const raw = JSON.stringify(S);
  if (NB) {
    try {
      const r = JSON.parse(NB.saveState(raw));
      if (!r.ok) { toast('ذخیره‌سازی ناموفق بود: ' + (r.error || ''), 'err'); return false; }
      return true;
    } catch (e) { toast('خطا در ارتباط با ذخیره‌ساز بومی', 'err'); return false; }
  }
  if (!LS.set(LS_KEY, raw)) { toast('حافظه مرورگر پر است؛ یک پشتیبان بگیرید', 'err'); return false; }
  return true;
}
function saveState() { if (!S) return; dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(() => window.saveFlush(), 400); }
window.saveFlush = function () {
  if (!dirty || saveBlocked || !S) return true;
  clearTimeout(saveTimer); dirty = false;
  const ok = persistNow(); if (!ok) dirty = true;
  return ok;
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') window.saveFlush(); });
window.addEventListener('pagehide', () => window.saveFlush());

/* ---- haptics + click sound ---- */
function vibrate(ms) { try { if (NB) NB.vibrate(ms | 0); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* unsupported */ } }
let _ac = null;
function tick(freq) {
  try {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
    if (_ac.state === 'suspended') _ac.resume();
    const o = _ac.createOscillator(), g = _ac.createGain();
    o.type = 'triangle'; o.frequency.value = freq || 1500;
    g.gain.setValueAtTime(0.05, _ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, _ac.currentTime + 0.05);
    o.connect(g); g.connect(_ac.destination); o.start(); o.stop(_ac.currentTime + 0.055);
  } catch (e) { /* audio unavailable */ }
}
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- icons ---- */
const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M17 14c2.5 0 4 1.8 4 4.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="3.5" y="7.5" width="17" height="12" rx="3"/><circle cx="16.5" cy="13.5" r="1.2"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  cart: '<path d="M3 4h2.5l2 11h10.5l2-8H7"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/>',
  transfer: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pen: '<g class="ic-pen-anim"><path d="M4 20l1-4 11-11 3 3L8 19z"/><path d="M14 7l3 3"/></g>',
  trash: '<g class="trash-lid"><path d="M4 7h16"/><path d="M9 7V4.5h6V7"/></g><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
  check: '<polyline class="anim-check-draw" points="5 12.5 10 17.5 19 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  chart: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 13h6M9 17h6"/>',
  download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
  share: '<circle cx="6" cy="12" r="2.4"/><circle cx="17" cy="6" r="2.4"/><circle cx="17" cy="18" r="2.4"/><path d="M8.2 11l6.6-3.7M8.2 13l6.6 3.7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M4.6 6l2 1.2M17.4 16.8l2 1.2M2.8 12h2.4M18.8 12h2.4M4.6 18l2-1.2M17.4 7.2l2-1.2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1.9-1.1 1.8M12 17h.01"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  back: '<path d="M9 5l7 7-7 7"/>', forward: '<path d="M15 5l-7 7 7 7"/>',
  shield: '<path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
  bolt: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.5-3.5M4 4v4h4M4 13a8 8 0 0 0 14.5 3.5M20 20v-4h-4"/>',
  chartpie: '<path d="M12 3v9h9a9 9 0 1 1-9-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>'
};
function ico(name, size, extra) {
  size = size || 20;
  if (name === 'lock' || name === 'unlock') {
    return `<span class="lock-icon-wrap ${name === 'unlock' ? 'open' : ''}"><svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="lock-shackle" d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="5" y="11" width="14" height="10" rx="2.5"/></svg></span>`;
  }
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra || ''}>${ICONS[name] || ''}</svg>`;
}

/* ---- toast ---- */
function toast(msg, kind) {
  const root = $('#toast-root'); if (!root) return;
  const t = document.createElement('div');
  t.className = 'toast ' + (kind || ''); t.textContent = msg; root.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, kind === 'err' ? 4200 : 2400);
}
function guardLocked() {
  if (P().settings.locked) { toast('دوره مالی قفل است؛ برای ویرایش، قفل را از تنظیمات باز کنید', 'err'); vibrate(25); return true; }
  return false;
}

/* ==========================================================================
   Bottom sheet: FLIP morph from a source element, drag-to-dismiss, focus trap
   ========================================================================== */
const modalStack = [];
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function modal(html, onMount, sourceElement, opts) {
  opts = opts || {};
  const el = document.createElement('div');
  el.className = 'modal-backdrop';
  el.innerHTML = `<div class="sheet ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(opts.label || 'پنجره')}" tabindex="-1"><div class="sheet-grab" aria-hidden="true"><span></span></div><div class="sheet-body">${html}</div></div>`;
  const sheet = el.firstElementChild;
  const m = { el, sheet, prevFocus: document.activeElement, onClose: opts.onClose, closing: false };
  $('#modal-root').appendChild(el); modalStack.push(m); document.body.classList.add('modal-open');
  el.addEventListener('pointerdown', e => { if (e.target === el) closeModal(m); });

  if (sourceElement && sourceElement.getBoundingClientRect && !reduceMotion()) {   // FLIP: source rect -> sheet rect
    sheet.style.transition = 'none'; sheet.style.opacity = '1'; sheet.style.transform = 'none';
    const b = sheet.getBoundingClientRect(), a = sourceElement.getBoundingClientRect();
    sheet.style.transformOrigin = 'top left';
    sheet.style.transform = `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${Math.max(.1, a.width / b.width)},${Math.max(.1, a.height / b.height)})`;
    sheet.style.borderRadius = '22px'; sheet.getBoundingClientRect();
    requestAnimationFrame(() => {
      el.classList.add('show');
      sheet.style.transition = 'transform .46s cubic-bezier(.2,.9,.25,1),border-radius .46s';
      sheet.style.transform = 'none';
      setTimeout(() => { ['transition', 'transform', 'opacity', 'transformOrigin', 'borderRadius'].forEach(k => { sheet.style[k] = ''; }); }, 500);
    });
  } else requestAnimationFrame(() => el.classList.add('show'));

  /* drag handle */
  const grab = $('.sheet-grab', sheet); let sy = 0, t0 = 0, dy = 0, dragging = false;
  grab.addEventListener('pointerdown', e => { dragging = true; sy = e.clientY; t0 = performance.now(); dy = 0; grab.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; });
  grab.addEventListener('pointermove', e => { if (!dragging) return; dy = Math.max(0, e.clientY - sy); sheet.style.transform = `translateY(${dy}px)`; });
  const endDrag = () => {
    if (!dragging) return; dragging = false;
    const velocity = dy / Math.max(1, performance.now() - t0); // px per ms
    sheet.style.transition = '';
    if (dy > 85 || (velocity > 0.7 && dy > 30)) closeModal(m); else sheet.style.transform = '';
  };
  grab.addEventListener('pointerup', endDrag); grab.addEventListener('pointercancel', endDrag);

  bindAllDatePickerTriggers(sheet); $$('[data-money]', sheet).forEach(bindMoneyInput);
  if (onMount) onMount(sheet, m);
  setTimeout(() => { const f = $('[autofocus]', sheet) || $('input:not([readonly]):not([type=checkbox]),select', sheet); (f || sheet).focus({ preventScroll: true }); }, 80);
  return m;
}
function closeModal(m) {
  m = m || modalStack[modalStack.length - 1];
  if (!m || m.closing) return; m.closing = true;
  const i = modalStack.indexOf(m); if (i >= 0) modalStack.splice(i, 1);
  m.el.classList.remove('show');
  m.sheet.style.transition = 'transform .28s cubic-bezier(.4,0,1,1),opacity .25s';
  m.sheet.style.transform = 'translateY(110%)'; m.sheet.style.opacity = '0';
  setTimeout(() => m.el.remove(), reduceMotion() ? 0 : 300);
  if (!modalStack.length) document.body.classList.remove('modal-open');
  try { if (m.prevFocus && m.prevFocus.focus && document.contains(m.prevFocus)) m.prevFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  if (m.onClose) m.onClose();
}
function closeAllModals() { while (modalStack.length) closeModal(); }
document.addEventListener('keydown', e => {
  const m = modalStack[modalStack.length - 1]; if (!m) return;
  if (e.key === 'Escape') { e.preventDefault(); closeModal(m); return; }
  if (e.key !== 'Tab') return;
  const f = $$(FOCUSABLE, m.sheet).filter(x => x.offsetParent !== null);
  if (!f.length) { e.preventDefault(); return; }
  const first = f[0], last = f[f.length - 1];
  if (!m.sheet.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
});

function confirmDialog(title, messageHtml, opt) {
  opt = opt || {};
  return new Promise(resolve => {
    let done = false; const fin = v => { if (!done) { done = true; resolve(v); } };
    modal(`<h2>${esc(title)}</h2><div class="dim" style="margin-bottom:18px">${messageHtml}</div>
      <div class="row wrap" style="justify-content:flex-end"><button class="btn" data-x="0">${esc(opt.cancel || 'انصراف')}</button>
      <button class="btn ${opt.danger ? 'btn-danger' : 'btn-primary'}" data-x="1">${esc(opt.ok || 'تأیید')}</button></div>`,
      (sh, m) => { $$('[data-x]', sh).forEach(b => { b.onclick = () => { fin(b.dataset.x === '1'); closeModal(m); }; }); },
      null, { onClose: () => fin(false), label: title });
  });
}

/* ==========================================================================
   Generic form modal
   ========================================================================== */
function fieldHtml(f, v) {
  const id = 'f_' + f.k, cls = f.full ? 'full' : '';
  let ctl = '';
  const optList = typeof f.options === 'function' ? f.options() : (f.options || []);
  if (f.type === 'date') ctl = `<input id="${id}" data-date readonly value="${esc(v || f.def || '')}" placeholder="YYYY/MM/DD" autocomplete="off">`;
  else if (f.type === 'money') ctl = `<input id="${id}" data-money inputmode="numeric" autocomplete="off" value="${v ? fmt(v) : ''}" placeholder="۰">`;
  else if (f.type === 'number') ctl = `<input id="${id}" data-num inputmode="decimal" autocomplete="off" value="${esc(v == null ? (f.def == null ? '' : f.def) : v)}">`;
  else if (f.type === 'select') ctl = `<select id="${id}">${optList.map(o => `<option value="${esc(o[0])}" ${String(o[0]) === String(v == null ? (f.def == null ? '' : f.def) : v) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  else if (f.type === 'check') {
    return `<div class="${cls}" id="w_${f.k}"><label class="chk"><input type="checkbox" id="${id}" ${(v == null ? f.def : v) ? 'checked' : ''}><span class="box">${ico('check', 16)}</span>${esc(f.label)}</label></div>`;
  } else if (f.type === 'textarea') ctl = `<textarea id="${id}" rows="2" maxlength="500">${esc(v || '')}</textarea>`;
  else ctl = `<input id="${id}" maxlength="${f.max || 120}" autocomplete="off" value="${esc(v || '')}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''}>`;
  return `<div class="${cls}" id="w_${f.k}"><label class="fld"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>${ctl}</label></div>`;
}
function openForm(cfg) {
  const v = cfg.values || {};
  const body = cfg.fields.map(f => fieldHtml(f, v[f.k])).join('');
  return modal(`<h2>${esc(cfg.title)}</h2><form id="frm" novalidate><div class="form-grid">${body}</div>
    <div class="err neg" id="frmErr" role="alert" style="min-height:22px;font-weight:600"></div>
    <div class="row wrap" style="justify-content:flex-end;margin-top:6px"><button type="button" class="btn" data-cancel>انصراف</button><button type="submit" class="btn btn-primary">${esc(cfg.submit || 'ذخیره')}</button></div></form>${cfg.footer || ''}`,
    (sh, m) => {
      cfg.fields.forEach(f => {
        if (!f.showIf) return;
        const ctl = $('#f_' + f.showIf.k, sh), wrap = $('#w_' + f.k, sh), allowed = [].concat(f.showIf.v);
        const upd = () => wrap.classList.toggle('hide', !allowed.includes(ctl.value));
        ctl.addEventListener('change', upd); upd();
      });
      $('[data-cancel]', sh).onclick = () => closeModal(m);
      $('#frm', sh).addEventListener('submit', e => {
        e.preventDefault();
        const out = {}; let err = '';
        for (const f of cfg.fields) {
          const wrap = $('#w_' + f.k, sh);
          if (wrap.classList.contains('hide')) { out[f.k] = null; continue; }
          const el = $('#f_' + f.k, sh); let val;
          if (f.type === 'check') val = el.checked;
          else if (f.type === 'money') val = moneyVal(el);
          else if (f.type === 'number') val = el.value.trim() === '' ? NaN : Number(fa2en(el.value).replace(/,/g, '.'));
          else val = el.value.trim();
          if (f.type === 'date') { const p = val ? jParse(val) : null; if (val && !p) err = err || f.label + ' معتبر نیست'; if (p) val = jFmt(p.jy, p.jm, p.jd); }
          if (f.required && (val === '' || val == null || (f.type === 'number' && !isFinite(val)))) err = err || f.label + ' الزامی است';
          if (f.type === 'money' && f.required && !(val > 0)) err = err || 'مبلغ باید بیشتر از صفر باشد';
          if (f.type === 'number' && isFinite(val)) { if (f.min != null && val < f.min) err = err || f.label + ' نباید کمتر از ' + f.min + ' باشد'; if (f.max != null && val > f.max) err = err || f.label + ' نباید بیشتر از ' + f.max + ' باشد'; }
          out[f.k] = val;
        }
        if (!err && cfg.validate) err = cfg.validate(out) || '';
        if (err) { $('#frmErr', sh).textContent = err; vibrate(20); return; }
        if (cfg.onSubmit(out, m) !== false) closeModal(m);
      });
      if (cfg.onMount) cfg.onMount(sh, m);
    }, cfg.src, { label: cfg.title, wide: cfg.wide });
}
