/* ==========================================================================
   Reports: statements (screen / PNG / text), CSV (UTF-8 BOM), smart paginated PDF
   ========================================================================== */
const fileStamp = () => jTodayStr().replace(/\//g, '');
const safeName = (kind, ext) => `stayar-${kind}-${fileStamp()}.${ext}`;
function blobToBase64(blob) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
}
/* Bridge-aware file save: SAF on Android, <a download> in a browser */
async function saveBlob(blob, filename, mime) {
  mime = mime || (blob.type || 'application/octet-stream').split(';')[0];
  if (NB) { try { NB.saveFile(filename, mime, await blobToBase64(blob)); return true; } catch (e) { toast('ذخیره فایل ناموفق بود', 'err'); return false; } }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 2000);
  toast('فایل ' + filename + ' آماده دانلود شد', 'ok'); return true;
}
async function shareBlob(blob, filename, mime) {
  if (NB) { try { NB.shareFile(filename, mime, await blobToBase64(blob)); return true; } catch (e) { toast('اشتراک‌گذاری ناموفق بود', 'err'); return false; } }
  try {
    const file = new File([blob], filename, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); return true; }
  } catch (e) { if (e && e.name === 'AbortError') return false; }
  return saveBlob(blob, filename, mime);
}
function copyText(text) {
  const done = () => toast('متن کپی شد', 'ok');
  if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done)); } else fallbackCopy(text, done);
}
function fallbackCopy(text, done) {
  const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select();
  try { document.execCommand('copy'); done(); } catch (e) { toast('کپی ناموفق بود', 'err'); } t.remove();
}

/* ---------- CSV (BOM + formula-injection guard) ---------- */
function csvCell(v) {
  if (v == null) return '';
  if (typeof v === 'number') return isFinite(v) ? String(v) : '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;                 // neutralise spreadsheet formulas
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function downloadCSV(filename, rows) {
  const text = '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');   // BOM so Excel reads Persian correctly
  return saveBlob(new Blob([text], { type: 'text/csv;charset=utf-8' }), filename, 'text/csv');
}
function exportFinancialReportCSV() {
  const R = compute(), p = P();
  const rows = [['گزارش جامع مالی — استایار'], ['پروژه', p.name], ['بازه', rangeText(R.range)], ['مبنای سود', R.basis === 'cash' ? 'نقدی' : 'تعهدی'], ['تاریخ تهیه', jNowStr()], [],
    ['شاخص‌های کلیدی'], ['شاخص', 'مبلغ (تومان)'], ['مجموع واریزی', R.totalReceipts], ['هزینه‌های مشترک', R.sharedExpenses], ['هزینه‌های شخصی اوستاها', R.personalExpTotal],
    ['کل دستمزد استحقاقی', R.totalWages], ['پرداختی‌های نقدی', R.totalCashPayouts], ['مساعده پرسنل', R.staffAssistance], ['پاداش اوستاها', R.masterBonus], ['جریمه اوستاها', R.masterPenalty], ['مانده قابل تقسیم', R.profit], [],
    ['سهم اوستاها'], ['نام', 'کارکرد (روز)', 'ضریب', 'کارکرد نهایی', 'درصد سهم', 'سهم پایه', 'بازپرداخت هزینه شخصی', 'سهم هزینه شخصی', 'انتقال داده‌شده', 'انتقال گرفته‌شده', 'پیش‌برداشت', 'مساعده', 'پاداش', 'جریمه', 'تسویه نقدی', 'مانده نهایی']];
  R.masters.forEach(a => rows.push([a.name, +a.days.toFixed(2), a.workFactor, +a.workFinal.toFixed(2), +(a.percent * 100).toFixed(2), a.share, a.reimburse, a.sharedPersonalExp, a.given, a.taken, a.advance, a.assistance, a.bonus, a.penalty, a.settle, Math.round(a.finalBalance)]));
  rows.push([], ['تراز شاگردان و پرسنل سایر'], ['نام', 'نوع', 'روز کامل', 'روز نصفه', 'ساعتی', 'ساعت اضافه‌کار', 'دستمزد پایه', 'پاداش', 'جریمه', 'دستمزد استحقاقی', 'پرداختی', 'مساعده', 'مانده']);
  R.staff.forEach(a => rows.push([a.name, TYPE_FA[a.type], a.full, a.half, a.hourly, a.overtimeHours, a.baseWage, a.bonus, a.penalty, a.entitled, a.paid, a.assistance, Math.round(a.debt)]));
  return downloadCSV(safeName('financial', 'csv'), rows);
}
function exportDetailedAuditCSV() {
  const p = P(), R = compute(), rg = R.range, inR = d => d && (!rg.from || d >= rg.from) && (!rg.to || d <= rg.to);
  const cat = id => (p.categories.find(c => c.id === id) || {}).name || '', st = r => (r.active === false ? 'غیرفعال' : 'فعال');
  const rows = [['ریز حسابرسی — ' + p.name, 'بازه: ' + rangeText(rg)], ['نوع', 'تاریخ', 'شرح', 'دسته', 'پرداخت‌کننده / شخص', 'مبلغ (تومان)', 'وضعیت']];
  p.receipts.forEach(r => rows.push(['واریزی', r.dateFrom + ' تا ' + r.dateTo, r.description, '', '', num(r.amount), st(r)]));
  p.expenses.forEach(e => rows.push(['هزینه', e.date, e.description, cat(e.categoryId), e.payerId && e.payerId !== 'shared' ? userName(e.payerId) : 'صندوق مشترک', num(e.amount), st(e)]));
  p.payouts.forEach(x => rows.push(['پرداختی', x.date, x.description, '', userName(x.userId), num(x.amount), st(x)]));
  p.transfers.forEach(t => rows.push([t.kind === 'advance' ? 'پیش‌برداشت' : 'انتقال', t.date, t.description, '', (t.fromId ? userName(t.fromId) : 'صندوق') + ' ← ' + userName(t.toId), num(t.amount), st(t)]));
  p.adjustments.forEach(a => rows.push([KIND_FA[a.kind] || a.kind, a.date, a.description, '', userName(a.userId), num(a.amount), st(a)]));
  Object.keys(p.attendance).sort().filter(inR).forEach(d => Object.keys(p.attendance[d]).forEach(u => { const v = p.attendance[d][u], f = attFraction(v); rows.push(['حضور', d, userName(u), '', attLabel(v), f == null ? '' : +f.toFixed(3), f == null ? 'نامعتبر' : 'معتبر']); }));
  return downloadCSV(safeName('audit', 'csv'), rows);
}

/* ---------- statements ---------- */
function statementModel(id) {
  const R = compute(), a = R.acc[id]; if (!a) return null;
  const p = P(), rg = R.range, inR = d => d && (!rg.from || d >= rg.from) && (!rg.to || d <= rg.to), widx = buildWageIndex(p), staff = a.type !== 'master';
  const days = [];
  Object.keys(p.attendance).sort().forEach(d => {
    if (!inR(d) || p.attendance[d][id] === undefined) return;
    const v = p.attendance[d][id], f = attFraction(v, R.ot); if (f === null) return;
    const rate = staff ? wageRateFor(id, d, widx) : 0;
    days.push({ d, v, f, rate, amount: staff ? Math.round(f * rate) : 0 });
  });
  return {
    R, a, p, staff, days,
    payouts: p.payouts.filter(x => x.userId === id && x.active !== false && inR(x.date)),
    adjustments: p.adjustments.filter(x => x.userId === id && x.active !== false && inR(x.date)),
    transfers: p.transfers.filter(t => (t.fromId === id || t.toId === id) && t.active !== false && inR(t.date)),
    expenses: p.expenses.filter(e => e.payerId === id && e.active !== false && inR(e.date))
  };
}
function statementHtml(id) {
  const m = statementModel(id); if (!m) return '';
  const { R, a, days, staff } = m, T = (h, rows, foot) => `<div class="table-wrap"><table class="tbl"><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>${foot || ''}</table></div>`;
  const L = (t, v, cls) => `<div class="row between" style="padding:6px 0;border-bottom:1px dashed var(--border)"><span>${t}</span>${nHtml(v, cls)}</div>`;
  let h = `<div class="hd"><div><b style="font-size:20px">${esc(a.name)}</b><div class="dim">${TYPE_FA[a.type]}${a.role && a.role !== TYPE_FA[a.type] ? ' · ' + esc(a.role) : ''}</div></div><div style="text-align:left" class="dim"><div>${esc(m.p.name)}</div><div style="font-size:12px">${rangeText(R.range)}</div></div></div>`;
  h += `<h3>کارکرد روزانه (${fmtDays(a.days)} روز)</h3>` + (days.length ? T(['تاریخ', 'روز', 'وضعیت', 'کسر روز'].concat(staff ? ['نرخ', 'مبلغ'] : []),
    days.map(x => `<tr><td><span class="num">${x.d}</span></td><td>${jDowStr(x.d)}</td><td>${attLabel(x.v)}</td><td><span class="num">${fmtDays(x.f)}</span></td>${staff ? `<td>${nHtml(x.rate, '')}</td><td>${nHtml(x.amount, '')}</td>` : ''}</tr>`),
    `<tfoot><tr><td colspan="3">جمع</td><td><span class="num">${fmtDays(a.days)}</span></td>${staff ? `<td></td><td>${nHtml(a.baseWage, '')}</td>` : ''}</tr></tfoot>`) : '<p class="dim">حضوری در این بازه ثبت نشده است.</p>');
  if (staff) {
    if (m.payouts.length) h += '<h3>پرداختی‌ها</h3>' + T(['تاریخ', 'مبلغ', 'توضیحات'], m.payouts.map(x => `<tr><td><span class="num">${x.date}</span></td><td>${nHtml(x.amount, '')}</td><td>${esc(x.description || '—')}</td></tr>`));
    if (m.adjustments.length) h += '<h3>پاداش، جریمه و مساعده</h3>' + T(['تاریخ', 'نوع', 'مبلغ', 'توضیحات'], m.adjustments.map(x => `<tr><td><span class="num">${x.date}</span></td><td>${KIND_FA[x.kind]}</td><td>${nHtml(x.amount, '')}</td><td>${esc(x.description || '—')}</td></tr>`));
    h += `<h3>محاسبه نهایی</h3>${L('دستمزد پایه', a.baseWage, '')}${L('+ پاداش', a.bonus, 'pos')}${L('− جریمه', -a.penalty, 'neg')}${L('= دستمزد استحقاقی', a.entitled, '')}${L('− پرداختی‌ها', -a.paid, 'neg')}${L('− مساعده', -a.assistance, 'neg')}`;
    h += `<div class="final" style="margin-top:14px;padding:14px;border-radius:14px;background:var(--accent-glow);display:flex;justify-content:space-between;font-weight:800;font-size:18px"><span>${a.debt >= 0 ? 'مانده طلب' : 'اضافه‌پرداخت'}</span>${nHtml(a.debt)}</div>`;
  } else {
    if (m.expenses.length) h += '<h3>هزینه‌های شخصی پرداخت‌شده</h3>' + T(['تاریخ', 'شرح', 'مبلغ'], m.expenses.map(x => `<tr><td><span class="num">${x.date}</span></td><td>${esc(x.description)}</td><td>${nHtml(x.amount, '')}</td></tr>`));
    if (m.transfers.length) h += '<h3>انتقال‌ها و پیش‌برداشت</h3>' + T(['تاریخ', 'شرح', 'مبلغ'], m.transfers.map(t => `<tr><td><span class="num">${t.date}</span></td><td>${t.kind === 'advance' ? 'پیش‌برداشت از صندوق' : t.fromId === id ? 'پرداخت به ' + esc(userName(t.toId)) : 'دریافت از ' + esc(userName(t.fromId))}</td><td>${nHtml(t.amount, '')}</td></tr>`));
    h += `<h3>محاسبه سهم و تراز</h3>${L('سود قابل تقسیم', R.profit, '')}${L('درصد سهم از کارکرد (× ضریب ' + fa2en(a.workFactor) + ')', Math.round(a.percent * 1000) / 10, '')}${L('سهم پایه', a.share, '')}${L('+ بازپرداخت هزینه شخصی', a.reimburse, 'pos')}${L('− سهم از هزینه‌های شخصی مشترک', -a.sharedPersonalExp, 'neg')}${L('+ انتقال به دیگران', a.given, 'pos')}${L('− انتقال از دیگران', -a.taken, 'neg')}${L('− پیش‌برداشت', -a.advance, 'neg')}${L('− مساعده', -a.assistance, 'neg')}${L('+ پاداش', a.bonus, 'pos')}${L('− جریمه', -a.penalty, 'neg')}${L('+ تسویه نقدی', a.settle, 'pos')}`;
    h += `<div class="final" style="margin-top:14px;padding:14px;border-radius:14px;background:var(--accent-glow);display:flex;justify-content:space-between;font-weight:800;font-size:18px"><span>مانده تسویه نهایی</span>${nHtml(a.finalBalance)}</div>`;
  }
  return h;
}
function statementText(id) {
  const m = statementModel(id); if (!m) return '';
  const { R, a, staff } = m, f = n => fmt(n) + ' تومان';
  const lines = ['📒 صورت‌حساب کارگاه — استایار', `👤 ${a.name} (${TYPE_FA[a.type]})`, `🏗️ پروژه: ${m.p.name}`, `📅 بازه: ${rangeText(R.range)}`, '━━━━━━━━━━━━━━', `👷 کارکرد: ${fmtDays(a.days)} روز (کامل ${a.full}، نصفه ${a.half}، ساعتی ${a.hourly})`];
  if (staff) lines.push(`💰 دستمزد پایه: ${f(a.baseWage)}`, `🎁 پاداش: ${f(a.bonus)}`, `⚠️ جریمه: ${f(a.penalty)}`, `🧾 دستمزد استحقاقی: ${f(a.entitled)}`, `💵 پرداختی و مساعده: ${f(a.totalPaid)}`, '━━━━━━━━━━━━━━', `${a.debt >= 0 ? '✅ مانده طلب' : '🔻 اضافه‌پرداخت'}: ${f(Math.abs(a.debt))}`);
  else lines.push(`📊 سهم از سود: ${Math.round(a.percent * 1000) / 10}٪ = ${f(a.share)}`, `🛒 بازپرداخت هزینه شخصی: ${f(a.reimburse)}`, `➖ سهم هزینه‌های شخصی مشترک: ${f(a.sharedPersonalExp)}`, `🔁 انتقال‌ها (خالص): ${f(a.given - a.taken)}`, `💸 پیش‌برداشت و مساعده: ${f(a.advance + a.assistance)}`, `🎁 پاداش/جریمه: ${f(a.bonus - a.penalty)}`, '━━━━━━━━━━━━━━', `${a.finalBalance >= 0 ? '✅ مانده تسویه' : '🔻 بدهکار به کارگاه'}: ${f(Math.abs(a.finalBalance))}`);
  return lines.join('\n');
}
async function statementPng(id) {
  if (!window.html2canvas) { toast('کتابخانه تصویر (vendor/html2canvas.min.js) در دسترس نیست', 'err'); return; }
  const a = compute().acc[id]; if (!a) return;
  const box = document.createElement('div'); box.className = 'stmt-dark stmt'; box.setAttribute('data-theme', 'dark');
  box.style.cssText = 'position:fixed;left:-20000px;top:0;--border:#2a2a3c;--bg-elev:#12121a;--accent-glow:rgba(212,165,116,.16);--text:#e8e8f0;--text-dim:#9a9ab0;--success:#4ade80;--danger:#f87171;--bg-elev2:#1a1a24;';
  box.innerHTML = statementHtml(id) + '<div class="dim" style="text-align:center;margin-top:18px;font-size:12px">تهیه‌شده با استایار — دفتر حساب کارگاه · ' + jNowStr() + '</div>';
  document.body.appendChild(box); toast('در حال ساخت تصویر...');
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const canvas = await html2canvas(box, { scale: 2, backgroundColor: '#0f1016', logging: false });
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    await shareBlob(blob, `stayar-statement-${fileStamp()}-${id.slice(-4)}.png`, 'image/png');
  } catch (e) { console.error(e); toast('ساخت تصویر ناموفق بود', 'err'); } finally { box.remove(); }
}
function openStatement(id, el) {
  const a = compute().acc[id]; if (!a) return;
  modal(`<div class="stmt">${statementHtml(id)}</div><div class="row wrap" style="margin-top:16px;justify-content:flex-end">
    <button class="btn" data-copy>${ico('copy', 18)} کپی متن</button><button class="btn btn-primary" data-png>${ico('share', 18)} تصویر و اشتراک‌گذاری</button><button class="btn" data-x>بستن</button></div>`,
    (sh, m) => { $('[data-copy]', sh).onclick = () => copyText(statementText(id)); $('[data-png]', sh).onclick = () => statementPng(id); $('[data-x]', sh).onclick = () => closeModal(m); },
    el, { wide: true, label: 'صورت‌حساب ' + a.name });
}

/* ---------- Smart paginated PDF ---------- */
const EXPORT_W = 900, RENDER_SCALE = 1.5;
function reportHtml() {
  const R = compute(), p = P(), rg = R.range, inR = d => d && (!rg.from || d >= rg.from) && (!rg.to || d <= rg.to);
  const tb = (h, rows) => `<table><thead><tr>${h.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('') || `<tr><td colspan="${h.length}">—</td></tr>`}</tbody></table>`;
  const n = v => `<span class="num">${fmt(v)}</span>`;
  const cat = id => (p.categories.find(c => c.id === id) || {}).name || '—';
  let h = `<div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #1f5140;padding-bottom:10px"><div><div style="font-size:26px;font-weight:800;color:#1f5140">گزارش مالی کارگاه</div><div>${esc(p.name)}</div></div><div style="text-align:left;font-size:12px;color:#555">استایار<br>${rangeText(rg)}<br>تهیه: ${jNowStr()}</div></div>`;
  h += `<div class="xr-sec">خلاصه مالی (مبنای ${R.basis === 'cash' ? 'نقدی' : 'تعهدی'})</div>` + tb(['شاخص', 'مبلغ (تومان)'], [['مجموع واریزی', R.totalReceipts], ['هزینه‌های مشترک', R.sharedExpenses], ['هزینه‌های شخصی اوستاها', R.personalExpTotal], ['کل دستمزد استحقاقی', R.totalWages], ['پرداختی‌های نقدی', R.totalCashPayouts], ['مساعده پرسنل', R.staffAssistance], ['مانده قابل تقسیم', R.profit]].map(r => `<tr><td>${r[0]}</td><td>${n(r[1])}</td></tr>`));
  h += '<div class="xr-sec">سهم و تراز اوستاها</div>' + tb(['اوستا', 'کارکرد', 'سهم٪', 'سهم پایه', 'هزینه شخصی', 'انتقال/پیش‌برداشت', 'پاداش/جریمه', 'مانده نهایی'], R.masters.map(a => `<tr><td>${esc(a.name)}</td><td>${fmtDays(a.days)}</td><td>${Math.round(a.percent * 100)}</td><td>${n(a.share)}</td><td>${n(a.reimburse - a.sharedPersonalExp)}</td><td>${n(a.given - a.taken - a.advance - a.assistance)}</td><td>${n(a.bonus - a.penalty + a.settle)}</td><td><b>${n(a.finalBalance)}</b></td></tr>`));
  h += '<div class="xr-sec">تراز شاگردان و پرسنل سایر</div>' + tb(['نام', 'کامل', 'نصفه', 'ساعتی', 'استحقاق', 'پرداختی', 'مانده'], R.staff.map(a => `<tr><td>${esc(a.name)}</td><td>${a.full}</td><td>${a.half}</td><td>${a.hourly}</td><td>${n(a.entitled)}</td><td>${n(a.totalPaid)}</td><td><b>${n(a.debt)}</b></td></tr>`));
  h += '<div class="xr-sec">واریزی‌های کارفرما</div>' + tb(['از تاریخ', 'تا تاریخ', 'مبلغ', 'توضیحات'], p.receipts.filter(r => r.active !== false).sort((a, b) => (a.dateFrom < b.dateFrom ? -1 : 1)).map(r => `<tr><td>${r.dateFrom}</td><td>${r.dateTo}</td><td>${n(r.amount)}</td><td>${esc(r.description || '')}</td></tr>`));
  h += '<div class="xr-sec">هزینه‌ها</div>' + tb(['تاریخ', 'شرح', 'دسته', 'پرداخت‌کننده', 'مبلغ'], p.expenses.filter(e => e.active !== false && inR(e.date)).sort((a, b) => (a.date < b.date ? -1 : 1)).map(e => `<tr><td>${e.date}</td><td>${esc(e.description)}</td><td>${esc(cat(e.categoryId))}</td><td>${e.payerId && e.payerId !== 'shared' ? esc(userName(e.payerId)) : 'مشترک'}</td><td>${n(e.amount)}</td></tr>`));
  h += '<div class="xr-sec">پرداختی‌ها، مساعده و تعدیل‌ها</div>' + tb(['تاریخ', 'نوع', 'شخص', 'مبلغ', 'توضیحات'],
    p.payouts.filter(x => x.active !== false && inR(x.date)).map(x => ['پرداختی', x.date, x.userId, x.amount, x.description]).concat(p.adjustments.filter(x => x.active !== false && inR(x.date)).map(x => [KIND_FA[x.kind], x.date, x.userId, x.amount, x.description]))
      .sort((a, b) => (a[1] < b[1] ? -1 : 1)).map(r => `<tr><td>${r[1]}</td><td>${r[0]}</td><td>${esc(userName(r[2]))}</td><td>${n(r[3])}</td><td>${esc(r[4] || '')}</td></tr>`));
  h += '<div class="xr-sec">انتقال‌ها و پیش‌برداشت‌ها</div>' + tb(['تاریخ', 'نوع', 'از', 'به', 'مبلغ'], p.transfers.filter(t => t.active !== false && inR(t.date)).sort((a, b) => (a.date < b.date ? -1 : 1)).map(t => `<tr><td>${t.date}</td><td>${t.kind === 'advance' ? 'پیش‌برداشت' : 'انتقال'}</td><td>${t.fromId ? esc(userName(t.fromId)) : 'صندوق'}</td><td>${esc(userName(t.toId))}</td><td>${n(t.amount)}</td></tr>`));
  return h;
}
async function exportPdf() {
  if (window.__noJsPdf || window.__noHtml2canvas || !window.jspdf || !window.html2canvas) { toast('کتابخانه‌های PDF (vendor/) در دسترس نیستند؛ از خروجی CSV یا تصویر استفاده کنید', 'err'); return; }
  const box = document.createElement('div'); box.className = 'xr';
  box.style.cssText = `position:fixed;left:-20000px;top:0;width:${EXPORT_W}px;background:#fff`;
  box.innerHTML = reportHtml(); document.body.appendChild(box);
  toast('در حال ساخت PDF...');
  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const boxTop = box.getBoundingClientRect().top, total = Math.ceil(box.scrollHeight);
    const marks = $$('.xr-sec, tr', box).map(el => { const r = el.getBoundingClientRect(); return { t: r.top - boxTop, b: r.bottom - boxTop + (el.classList.contains('xr-sec') ? 46 : 0) }; }); // headings keep-with-next
    const A4W = 210, A4H = 297, MARGIN = 8, imgW = A4W - 2 * MARGIN, cssPerMm = EXPORT_W / imgW, pageCss = Math.floor((A4H - 2 * MARGIN - 6) * cssPerMm);
    const pages = []; let y = 0;
    while (y < total - 1) {
      let end = Math.min(y + pageCss, total);
      if (end < total) { let cut = end; marks.forEach(m => { if (m.t < end && m.b > end && m.t > y + 60 && m.t < cut) cut = m.t; }); end = cut; }   // never cut through a row
      pages.push([y, end]); y = end;
    }
    const opts = { scale: RENDER_SCALE, backgroundColor: '#ffffff', logging: false, width: EXPORT_W, windowWidth: EXPORT_W };
    const single = total * RENDER_SCALE <= 14000, master = single ? await html2canvas(box, opts) : null;
    const pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: 'p', compress: true });
    for (let i = 0; i < pages.length; i++) {
      const [a, b] = pages[i], hCss = b - a, sh = Math.max(1, Math.round(hCss * RENDER_SCALE));
      let slice;
      if (master) { slice = document.createElement('canvas'); slice.width = master.width; slice.height = sh; const cx = slice.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, slice.width, sh); cx.drawImage(master, 0, Math.round(a * RENDER_SCALE), master.width, sh, 0, 0, master.width, sh); }
      else slice = await html2canvas(box, Object.assign({}, opts, { y: a, height: hCss }));
      if (i) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN, MARGIN, imgW, hCss / cssPerMm, undefined, 'FAST');
      pdf.setFontSize(8); pdf.setTextColor(120); pdf.text(`${i + 1} / ${pages.length}`, A4W / 2, A4H - 5, { align: 'center' });
    }
    await saveBlob(pdf.output('blob'), safeName('report', 'pdf'), 'application/pdf');
  } catch (e) { console.error(e); toast('ساخت PDF ناموفق بود: ' + (e.message || ''), 'err'); } finally { box.remove(); }
}

/* ---------- reports page ---------- */
PAGES.reports = box => {
  const R = compute(), users = liveUsers();
  const act = (ic, t, d, fn) => `<button class="card ui-ripple" style="text-align:right;cursor:pointer" onclick="${fn}"><div class="row"><span class="ob-icon" style="width:46px;height:46px;margin:0;border-radius:14px">${ico(ic, 24)}</span><div class="grow"><b>${t}</b><div class="dim" style="font-size:12.5px">${d}</div></div></div></button>`;
  box.innerHTML = `${lockBanner()}<div class="row wrap between" style="margin-bottom:12px"><button class="btn" onclick="openRangeModal()">${ico('calendar', 18)}<span>بازه: ${rangeText(R.range)}</span></button>
    <button class="btn btn-sm" onclick="go('health')">${ico('shield', 16)} سنجش سلامت پیش از تسویه</button></div>
    <div class="section-title" style="margin-top:6px"><span>خروجی‌ها</span></div>
    <div class="master-grid">${act('file', 'گزارش PDF کامل', 'صفحه‌بندی هوشمند A4 بدون بریدگی سطر', 'exportPdf()')}${act('download', 'CSV گزارش جامع مالی', 'سازگار با اکسل (UTF-8 BOM)', 'exportFinancialReportCSV()')}${act('layers', 'CSV ریز حسابرسی', 'همه رکوردها سطر به سطر', 'exportDetailedAuditCSV()')}${act('shield', 'پشتیبان JSON پروژه', 'فقط پروژه فعال', 'exportProjectJson()')}${act('folder', 'پشتیبان کامل JSON', 'همه پروژه‌ها', 'exportFullDatabaseJson()')}</div>
    <div class="section-title"><span>صورت‌حساب افراد</span></div>
    ${users.length ? `<div class="table-wrap cards-md"><table class="tbl"><thead><tr><th>نام</th><th>نوع</th><th>کارکرد</th><th>مانده</th><th></th></tr></thead><tbody>${users.map(u => { const a = R.acc[u.id]; return `<tr><td data-label="نام"><b>${esc(u.name)}</b></td><td data-label="نوع">${TYPE_FA[u.type]}</td><td data-label="کارکرد"><span class="num">${fmtDays(a.days)}</span> روز</td><td data-label="مانده">${nHtml(u.type === 'master' ? a.finalBalance : a.debt)}</td>
      <td class="acts"><button class="btn btn-sm" data-sv="${u.id}">مشاهده</button> <button class="btn btn-sm" data-sp="${u.id}">${ico('share', 15)} تصویر</button> <button class="btn btn-sm btn-icon" data-sc="${u.id}" aria-label="کپی متن">${ico('copy', 15)}</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="card empty">کاربری تعریف نشده است</div>'}`;
  $$('[data-sv]', box).forEach(b => b.onclick = () => openStatement(b.dataset.sv, b));
  $$('[data-sp]', box).forEach(b => b.onclick = () => statementPng(b.dataset.sp));
  $$('[data-sc]', box).forEach(b => b.onclick = () => copyText(statementText(b.dataset.sc)));
};
