/* ==========================================================================
   Pure inline-SVG charts (no libraries): donut, bars, cash-flow trend, finance gauge
   ========================================================================== */
const VIZ_COLORS = ['#2f8f5b', '#c98a17', '#b45a3c', '#2f6fb0', '#8a5fbf', '#2a9d9d', '#d4577b', '#7a8f2f', '#5b6ee1', '#a0522d'];
function vizShade(hex, amt) {   // amt -1..1 : darken(-) / lighten(+)
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = amt < 0 ? 0 : 255, k = Math.abs(amt);
  r = Math.round((t - r) * k + r); g = Math.round((t - g) * k + g); b = Math.round((t - b) * k + b);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}
function vizAnnularPath(cx, cy, r0, r1, a0, a1) {
  if (a1 - a0 >= Math.PI * 2 - 1e-4) a1 = a0 + Math.PI * 2 - 1e-4;
  const pt = (r, a) => [+(cx + r * Math.sin(a)).toFixed(2), +(cy - r * Math.cos(a)).toFixed(2)], large = a1 - a0 > Math.PI ? 1 : 0;
  const [x0, y0] = pt(r1, a0), [x1, y1] = pt(r1, a1), [x2, y2] = pt(r0, a1), [x3, y3] = pt(r0, a0);
  return `M${x0} ${y0}A${r1} ${r1} 0 ${large} 1 ${x1} ${y1}L${x2} ${y2}A${r0} ${r0} 0 ${large} 0 ${x3} ${y3}Z`;
}
const vizShort = n => { const a = Math.abs(n); return (n < 0 ? '-' : '') + (a >= 1e9 ? (a / 1e9).toFixed(1) + 'B' : a >= 1e6 ? (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + 'M' : a >= 1e3 ? Math.round(a / 1e3) + 'K' : Math.round(a)); };

function vizShareDonut(items, centerLabel) {
  const pos = items.filter(i => i.value > 0), tot = pos.reduce((s, i) => s + i.value, 0);
  if (!(tot > 0)) return `<div class="empty">مانده مثبتی برای نمایش وجود ندارد</div>`;
  const cx = 150, cy = 150, r1 = 112, r0 = 68, depth = 12, sy = .62;
  let ang = 0;
  const segs = pos.map((it, i) => { const a0 = ang; ang += it.value / tot * Math.PI * 2; return { name: it.name, value: it.value, a0, a1: ang, frac: it.value / tot, c: VIZ_COLORS[i % VIZ_COLORS.length] }; });
  const defs = segs.map((s, i) => `<linearGradient id="dg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${vizShade(s.c, .28)}"/><stop offset="1" stop-color="${vizShade(s.c, -.12)}"/></linearGradient>`).join('');
  let layers = '';
  for (let d = depth; d >= 1; d -= 2) layers += `<g transform="translate(0 ${d})"><g transform="scale(1 ${sy})">${segs.map(s => `<path d="${vizAnnularPath(cx, cy, r0, r1, s.a0, s.a1)}" fill="${vizShade(s.c, -.42)}"/>`).join('')}</g></g>`;
  const top = `<g transform="scale(1 ${sy})">${segs.map((s, i) => `<path d="${vizAnnularPath(cx, cy, r0, r1, s.a0, s.a1)}" fill="url(#dg${i})" stroke="var(--bg-elev)" stroke-width="2"><title>${esc(s.name)}: ${fmt(s.value)} تومان (${Math.round(s.frac * 100)}٪)</title></path>`).join('')}</g>`;
  return `<svg viewBox="0 0 300 190" role="img" aria-label="نمودار دونات سهم خالص"><defs>${defs}</defs>${layers}${top}
    <text x="150" y="${cy * sy - 4}" text-anchor="middle" font-size="12" style="fill:var(--text-dim)">${esc(centerLabel)}</text>
    <text x="150" y="${cy * sy + 16}" text-anchor="middle" font-size="17" font-weight="800" style="font-family:'JetBrains Mono',monospace" direction="ltr">${fmt(tot)}</text></svg>
    <div class="legend">${segs.map(s => `<span><i class="lg-dot" style="background:${s.c}"></i>${esc(s.name)} <b class="num">${Math.round(s.frac * 100)}%</b> <span class="dim num">${fmt(s.value)}</span></span>`).join('')}</div>`;
}
function vizBars(items) {
  const pos = items.filter(i => i.value > 0), tot = pos.reduce((s, i) => s + i.value, 0);
  if (!(tot > 0)) return `<div class="empty">داده‌ای برای نمودار میله‌ای نیست</div>`;
  const W = 480, x0 = 8, x1 = 472, rowH = 54, top = 26, H = top + pos.length * rowH + 6;
  const xs = g => x1 - (x1 - x0) * g / 100;
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار میله‌ای سهم مالی">`;
  [0, 25, 50, 75, 100].forEach(g => { s += `<line class="viz-grid-line" x1="${xs(g)}" x2="${xs(g)}" y1="${top - 6}" y2="${H - 4}"/><text x="${xs(g)}" y="11" font-size="11" text-anchor="middle" style="fill:var(--text-mute)">${g}%</text>`; });
  pos.forEach((it, i) => {
    const y = top + i * rowH, pct = it.value / tot * 100, c = VIZ_COLORS[i % VIZ_COLORS.length], w = Math.max(3, (x1 - x0) * pct / 100);
    s += `<text x="${x1}" y="${y + 15}" text-anchor="end" font-size="15" font-weight="600">${esc(it.name)}</text>
      <text x="${x0}" y="${y + 15}" font-size="13" style="font-family:'JetBrains Mono',monospace;fill:var(--text-dim)" direction="ltr">${fmt(it.value)}  ·  ${Math.round(pct)}%</text>
      <rect x="${x1 - w}" y="${y + 24}" width="${w}" height="16" rx="8" fill="${c}"><title>${esc(it.name)}: ${fmt(it.value)}</title></rect>`;
  });
  return s + '</svg>';
}
function vizTrend(R) {
  const p = P(), rg = R.range, inR = d => d && (!rg.from || d >= rg.from) && (!rg.to || d <= rg.to);
  const recs = p.receipts.filter(r => r.active !== false && inR(r.dateFrom)).map(r => [r.dateFrom, num(r.amount)]);
  const exps = p.expenses.filter(e => e.active !== false && inR(e.date)).map(e => [e.date, num(e.amount)]);
  const pays = p.payouts.filter(x => x.active !== false && inR(x.date)).map(x => [x.date, num(x.amount)])
    .concat(p.adjustments.filter(a => a.active !== false && a.kind === 'assistance' && inR(a.date) && (p.users.find(u => u.id === a.userId) || {}).type !== 'master').map(a => [a.date, num(a.amount)]));
  const all = recs.concat(exps, pays).map(x => x[0]).sort();
  const from = rg.from || all[0], to = rg.to || all[all.length - 1];
  if (!all.length || !from || !to) return `<div class="empty">هنوز جریان نقدی ثبت نشده است</div>`;
  const days = jDaysBetween(from, to) + 1, byDay = days < 12, keys = [];
  if (byDay) for (let i = 0; i < days; i++) keys.push(jAddDays(from, i));
  else { let m = from.slice(0, 7); const end = to.slice(0, 7); for (let g = 0; m <= end && g < 240; g++) { keys.push(m); m = jAddMonths(m, 1); } }
  const keyOf = d => (byDay ? d : d.slice(0, 7));
  const mk = arr => { const o = {}; keys.forEach(k => { o[k] = 0; }); arr.forEach(([d, v]) => { const k = keyOf(d); if (k in o) o[k] += v; }); return keys.map(k => o[k]); };
  const S3 = [{ n: 'دریافتی کارفرما', c: 'var(--success)', v: mk(recs) }, { n: 'هزینه‌ها', c: 'var(--danger)', v: mk(exps) }, { n: 'پرداختی به شاگردان', c: 'var(--warn)', v: mk(pays) }];
  const max = Math.max(1, ...S3.flatMap(s => s.v)), W = 480, H = 240, L = 46, R2 = 16, T = 16, B = 34, iw = W - L - R2, ih = H - T - B;
  const X = i => (keys.length === 1 ? L + iw / 2 : W - R2 - i * iw / (keys.length - 1)), Y = v => T + ih - v / max * ih;   // RTL: oldest on the right
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار روند جریان نقدینگی"><defs>${S3.map((z, i) => `<linearGradient id="tg${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${z.c};stop-opacity:.32"/><stop offset="1" style="stop-color:${z.c};stop-opacity:0"/></linearGradient>`).join('')}</defs>`;
  for (let g = 0; g <= 4; g++) { const y = T + ih - ih * g / 4; s += `<line class="viz-grid-line" x1="${L}" x2="${W - R2}" y1="${y}" y2="${y}"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="12" style="fill:var(--text-mute)">${vizShort(max * g / 4)}</text>`; }
  const step = Math.ceil(keys.length / 6);
  keys.forEach((k, i) => { if (i % step === 0) s += `<text x="${X(i)}" y="${H - 12}" text-anchor="middle" font-size="12" style="fill:var(--text-dim)">${byDay ? k.slice(5) : MONTHS_FA[+k.slice(5, 7) - 1]}</text>`; });
  S3.forEach((z, si) => {
    const pts = z.v.map((v, i) => [X(i), Y(v)]);
    if (pts.length > 1) {
      s += `<path d="M${pts[0][0]} ${T + ih}L${pts.map(q => q.join(' ')).join('L')}L${pts[pts.length - 1][0]} ${T + ih}Z" fill="url(#tg${si})"/>`;
      s += `<path d="M${pts.map(q => q.join(' ')).join('L')}" fill="none" style="stroke:${z.c}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    }
    pts.forEach((q, i) => { s += `<circle cx="${q[0]}" cy="${q[1]}" r="5" style="fill:${z.c};stroke:var(--bg-elev)" stroke-width="2"><title>${z.n} — ${keys[i]}: ${fmt(z.v[i])} تومان</title></circle>`; });
  });
  return s + `</svg><div class="legend">${S3.map(z => `<span><i class="lg-dot" style="background:${z.c}"></i>${z.n}</span>`).join('')}<span class="dim">محور افقی: ${byDay ? 'روز' : 'ماه'}</span></div>`;
}
function vizFinance(R) {
  const rows = [['واریزی‌ها', R.totalReceipts, 'var(--success)'], ['هزینه‌های مشترک', -R.sharedExpenses, 'var(--danger)'], ['دستمزد استحقاقی', -R.totalWages, 'var(--warn)'],
    ['پرداختی‌های نقدی', -(R.totalCashPayouts + R.staffAssistance), 'var(--info)'], ['مانده قابل تقسیم', R.profit, R.profit >= 0 ? 'var(--accent)' : 'var(--danger)']];
  const max = Math.max(1, ...rows.map(r => Math.abs(r[1]))), W = 480, mid = 240, half = 190, rh = 52;
  let s = `<svg viewBox="0 0 ${W} ${rows.length * rh + 14}" role="img" aria-label="تراز جریان مالی کارگاه"><line x1="${mid}" x2="${mid}" y1="0" y2="${rows.length * rh + 8}" style="stroke:var(--text-dim)" stroke-width="1.5"/>`;
  rows.forEach((r, i) => {
    const y = 6 + i * rh, w = Math.abs(r[1]) / max * half, x = r[1] >= 0 ? mid : mid - w;
    s += `<text x="${r[1] >= 0 ? W - 4 : 4}" y="${y + 14}" text-anchor="${r[1] >= 0 ? 'end' : 'start'}" font-size="14" font-weight="600">${r[0]}</text>
      <rect x="${x}" y="${y + 22}" width="${Math.max(2, w)}" height="18" rx="7" style="fill:${r[2]}"><title>${r[0]}: ${fmt(r[1])}</title></rect>
      <text x="${r[1] >= 0 ? mid + w + 6 : mid - w - 6}" y="${y + 36}" text-anchor="${r[1] >= 0 ? 'start' : 'end'}" font-size="12" style="font-family:'JetBrains Mono',monospace;fill:var(--text-dim)" direction="ltr">${fmt(r[1])}</text>`;
  });
  return s + '</svg>';
}

/* ==========================================================================
   Dashboard
   ========================================================================== */
const DASH = { view: 'all' };
function openRangeModal() {
  const s = P().settings;
  openForm({
    title: 'بازه گزارش', fields: [{ k: 'rangeFrom', label: 'از تاریخ (خالی = از ابتدا)', type: 'date' }, { k: 'rangeTo', label: 'تا تاریخ (خالی = تا امروز)', type: 'date' }],
    values: { rangeFrom: s.rangeFrom, rangeTo: s.rangeTo }, submit: 'اعمال بازه',
    validate: v => (v.rangeFrom && v.rangeTo && v.rangeFrom > v.rangeTo ? 'تاریخ شروع بعد از پایان است' : ''),
    footer: `<div class="row wrap" style="margin-top:14px"><button class="btn btn-sm" data-pre="m0">این ماه</button><button class="btn btn-sm" data-pre="m1">ماه قبل</button><button class="btn btn-sm" data-pre="all">همه دوره</button></div>`,
    onMount: sh => $$('[data-pre]', sh).forEach(b => b.onclick = () => {
      const n = jNowParts(); let a = '', z = '';
      if (b.dataset.pre === 'm0') { a = jFmt(n.jy, n.jm, 1); z = jFmt(n.jy, n.jm, jalaaliMonthLength(n.jy, n.jm)); }
      if (b.dataset.pre === 'm1') { const pm = jAddMonths(jFmt(n.jy, n.jm, 1).slice(0, 7), -1), [py, pmm] = pm.split('/').map(Number); a = jFmt(py, pmm, 1); z = jFmt(py, pmm, jalaaliMonthLength(py, pmm)); }
      $('#f_rangeFrom', sh).value = a; $('#f_rangeTo', sh).value = z;
    }),
    onSubmit: v => { s.rangeFrom = v.rangeFrom || ''; s.rangeTo = v.rangeTo || ''; saveState(); render(); return true; }
  });
}
const rangeText = rg => `${rg.from ? jHuman(rg.from) : 'ابتدای کار'} تا ${rg.to ? jHuman(rg.to) : 'امروز'}`;

function shareItems(R, view) {
  const m = R.masters.map(a => ({ name: a.name, value: a.finalBalance })), s = R.staff.map(a => ({ name: a.name, value: a.debt }));
  return view === 'masters' ? m : view === 'staff' ? s : m.concat(s);
}
function drawShareViz() {
  const R = compute(), items = shareItems(R, DASH.view), lbl = { all: 'خالص همه افراد', masters: 'خالص اوستاها', staff: 'مانده شاگرد/سایر' }[DASH.view];
  const d = $('#vizDonut'), b = $('#vizBars'); if (!d) return;
  d.innerHTML = vizShareDonut(items, lbl); b.innerHTML = vizBars(items);
}
PAGES.dashboard = box => {
  const p = P(), R = compute(), hasData = Object.keys(p.attendance).length || p.receipts.length || p.expenses.length || p.payouts.length;
  const K = (id, label, val, sub, cls, ic) => `<button class="kpi ${cls || ''}" data-tilt data-kpi="${id}"><div class="lbl">${ico(ic, 16)}${label}</div><div class="val">${nHtml(val, cls === 'hero' ? '' : (id === 'profit' ? signCls(val) : ''))}</div><div class="sub">${sub}</div></button>`;
  const totalDays = R.masters.reduce((s, a) => s + a.days, 0);
  box.innerHTML = `${lockBanner()}
    <div class="row wrap between" style="margin:6px 0 14px"><button class="btn" onclick="openRangeModal()">${ico('calendar', 18)}<span>بازه: ${rangeText(R.range)}</span></button>
      <div class="row wrap"><span class="badge info">مبنای سود: ${R.basis === 'cash' ? 'نقدی' : 'تعهدی (تسویه نهایی)'}</span><button class="btn btn-sm" onclick="go('health')">${ico('shield', 16)} سنجش سلامت</button></div></div>
    ${R.errors.length ? `<div class="banner-lock">${ico('alert', 20)}<div class="grow">${esc(R.errors[0])}${R.errors.length > 1 ? ` (و ${R.errors.length - 1} مورد دیگر)` : ''}</div><button class="btn btn-sm" onclick="go('health')">بررسی</button></div>` : ''}
    ${!hasData ? emptyState('layers', 'پروژه هنوز داده‌ای ندارد', 'از «کاربران» شروع کنید، نرخ دستمزد را ثبت کنید و حضور و غیاب را پر کنید. یا یک پروژه نمونه بسازید تا با برنامه آشنا شوید.', `<div class="row wrap" style="justify-content:center"><button class="btn btn-primary" onclick="go('attendance')">شروع حضور و غیاب</button><button class="btn" onclick="loadSampleProject()">ساخت پروژه نمونه</button><button class="btn btn-ghost" onclick="startOnboarding()">آموزش گام‌به‌گام</button></div>`) : ''}
    <div class="bento">
      ${K('profit', 'مانده قابل تقسیم بین اوستاها', R.profit, R.basis === 'cash' ? 'واریزی − هزینه مشترک − پرداختی‌های نقدی' : 'واریزی − هزینه مشترک − کل دستمزد استحقاقی', 'hero', 'chartpie')}
      ${K('receipts', 'مجموع واریزی کارفرما', R.totalReceipts, 'دریافتی در بازه', '', 'wallet')}
      ${K('shared', 'هزینه‌های مشترک', R.sharedExpenses, 'پرداخت از صندوق', '', 'cart')}
      ${K('wages', 'کل دستمزد استحقاقی', R.totalWages, R.staff.length + ' نفر شاگرد/سایر', '', 'layers')}
      ${K('payouts', 'پرداختی‌های نقدی', R.totalCashPayouts + R.staffAssistance, 'پرداختی + مساعده پرسنل', '', 'receipt')}
      ${K('personal', 'هزینه‌های شخصی اوستاها', R.personalExpTotal, 'از جیب اوستا؛ سهم‌بندی می‌شود', '', 'users')}
      ${K('days', 'کارکرد اوستاها (روز)', totalDays, 'پیش از اعمال ضریب', '', 'calendar').replace(nHtml(totalDays, ''), `<span class="num">${fmtDays(totalDays)}</span>`)}
    </div>
    <div class="section-title"><span>سهم و مانده اوستاها</span></div>
    ${R.masters.length ? `<div class="master-grid">${R.masters.map(a => `<button class="card master-card" style="overflow:hidden" data-tilt data-mid="${a.id}"><div class="row between"><b>${esc(a.name)}</b><span class="badge ${a.active ? 'info' : ''}">${a.active ? Math.round(a.percent * 100) + '٪ سهم' : 'غیرفعال'}</span></div>
      <div class="pbar"><i style="width:${Math.round(a.percent * 100)}%"></i></div>
      <div class="row between dim" style="font-size:12.5px"><span>کارکرد: <b class="num">${fmtDays(a.days)}</b> روز × <span class="num">${fa2en(a.workFactor)}</span></span><span>سهم پایه: ${nHtml(a.share, '')}</span></div>
      <div class="row between" style="margin-top:8px"><span class="dim">مانده تسویه نهایی</span><b style="font-size:18px">${nHtml(a.finalBalance)}</b></div></button>`).join('')}</div>` : '<div class="card empty">اوستایی تعریف نشده است</div>'}
    ${R.negativeMasters.length ? `<div class="section-title"><span>${ico('alert', 20)} ماتریس تسویه مانده‌های منفی</span></div><div class="stack">${R.negativeMasters.map(a => `<div class="card"><div class="row wrap between"><div><b>${esc(a.name)}</b><div class="dim" style="font-size:13px">بدهکار به کارگاه: ${nHtml(-a.finalBalance, 'neg')} تومان</div></div>
      <div class="row wrap"><button class="btn btn-primary btn-sm" data-settle="${a.id}">${ico('wallet', 16)} پرداخت به صندوق</button><button class="btn btn-sm" data-peer="${a.id}">${ico('transfer', 16)} انتقال به اوستای دیگر</button></div></div></div>`).join('')}</div>` : ''}
    <div class="section-title"><span>تراز حساب شاگردان و پرسنل</span></div>
    ${R.staff.length ? `<div class="table-wrap cards-md"><table class="tbl"><thead><tr><th>نام</th><th>روز کامل</th><th>روز نصفه</th><th>ساعتی</th><th>دستمزد استحقاقی</th><th>پرداختی</th><th>مانده</th></tr></thead><tbody>
      ${R.staff.map(a => `<tr data-sid="${a.id}" style="cursor:pointer"><td data-label="نام"><b>${esc(a.name)}</b> <span class="badge">${TYPE_FA[a.type]}</span></td><td data-label="روز کامل"><span class="num">${a.full}</span></td><td data-label="روز نصفه"><span class="num">${a.half}</span></td><td data-label="ساعتی"><span class="num">${a.hourly}</span></td>
      <td data-label="دستمزد استحقاقی">${nHtml(a.entitled, '')}</td><td data-label="پرداختی">${nHtml(a.totalPaid, '')}</td><td data-label="مانده">${nHtml(a.debt)} <span class="badge ${a.debt > 0 ? 'ok' : a.debt < 0 ? 'bad' : ''}">${a.debt > 0 ? 'طلبکار' : a.debt < 0 ? 'بدهکار' : 'تسویه'}</span></td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="4">جمع</td><td>${nHtml(R.totalWages, '')}</td><td>${nHtml(R.totalCashPayouts + R.staffAssistance, '')}</td><td>${nHtml(R.staff.reduce((s, a) => s + a.debt, 0))}</td></tr></tfoot></table></div>` : '<div class="card empty">شاگرد یا پرسنلی تعریف نشده است</div>'}
    <div class="section-title"><span>تحلیل و نمودارها</span><div class="seg" role="group" aria-label="نوع نمودار سهم">${[['all', 'همه افراد'], ['masters', 'اوستاها'], ['staff', 'شاگرد/سایر']].map(x => `<button data-dv="${x[0]}" aria-pressed="${DASH.view === x[0]}">${x[1]}</button>`).join('')}</div></div>
    <div class="viz-grid"><div class="card viz-card"><h3>سهم خالص (سه‌بعدی)</h3><div id="vizDonut"></div></div><div class="card viz-card"><h3>سهم درصدی و مبلغی</h3><div id="vizBars"></div></div>
      <div class="card viz-card"><h3>روند جریان نقدینگی</h3>${vizTrend(R)}</div><div class="card viz-card"><h3>تراز جریان مالی کارگاه</h3>${vizFinance(R)}</div></div>`;
  drawShareViz();
  $$('[data-dv]', box).forEach(b => b.onclick = () => { DASH.view = b.dataset.dv; $$('[data-dv]', box).forEach(x => x.setAttribute('aria-pressed', String(x === b))); drawShareViz(); });
  $$('[data-mid]', box).forEach(b => b.onclick = () => openStatement(b.dataset.mid, b));
  $$('[data-sid]', box).forEach(r => r.onclick = () => openStatement(r.dataset.sid, r));
  $$('[data-kpi]', box).forEach(b => b.onclick = () => openKpiDetail(b.dataset.kpi, b));
  $$('[data-settle]', box).forEach(b => b.onclick = () => settleToFund(b.dataset.settle));
  $$('[data-peer]', box).forEach(b => b.onclick = () => settleToPeer(b.dataset.peer));
};

function openKpiDetail(kind, el) {
  const R = compute(), L = (t, v, sign) => `<div class="row between" style="padding:7px 0;border-bottom:1px dashed var(--border)"><span>${t}</span>${nHtml(v, sign)}</div>`;
  const map = {
    profit: ['مانده قابل تقسیم', [L('+ واریزی‌ها', R.totalReceipts, 'pos'), L('− هزینه‌های مشترک', -R.sharedExpenses, 'neg'),
      R.basis === 'cash' ? L('− پرداختی‌های نقدی به شاگردان', -R.totalCashPayouts, 'neg') + L('− مساعده پرسنل', -R.staffAssistance, 'neg') : L('− کل دستمزد استحقاقی (حتی پرداخت‌نشده)', -R.totalWages, 'neg'),
      L('− پاداش اوستاها', -R.masterBonus, 'neg'), L('+ جریمه اوستاها', R.masterPenalty, 'pos'), L('= مانده قابل تقسیم', R.profit)].join(''), 'این مبلغ به نسبت «کارکرد × ضریب» بین اوستاهای فعال تقسیم می‌شود.'],
    receipts: ['واریزی کارفرما', L('مجموع واریزی‌های فعال هم‌پوشان با بازه', R.totalReceipts, 'pos'), 'واریزی‌های غیرفعال یا خارج از بازه حساب نمی‌شوند.'],
    shared: ['هزینه‌های مشترک', L('پرداخت‌شده از صندوق کارگاه', R.sharedExpenses, 'neg'), 'مستقیماً از سود قابل تقسیم کم می‌شود.'],
    wages: ['دستمزد استحقاقی', R.staff.map(a => L(esc(a.name), a.entitled, '')).join('') + L('جمع', R.totalWages, ''), 'دستمزد پایه (حضور × نرخ) + پاداش − جریمه هر نفر.'],
    payouts: ['پرداختی‌های نقدی', L('پرداختی‌های ثبت‌شده', R.totalCashPayouts, '') + L('مساعده پرسنل', R.staffAssistance, ''), 'از طلب هر شاگرد کم می‌شود.'],
    personal: ['هزینه‌های شخصی اوستاها', R.masters.map(a => L(esc(a.name) + ' (بازپرداخت)', a.reimburse, '')).join('') + L('جمع', R.personalExpTotal, ''), 'به پرداخت‌کننده برگردانده و بین اوستاها به نسبت سهم تقسیم می‌شود.'],
    days: ['کارکرد اوستاها', R.masters.map(a => L(esc(a.name), a.days, '').replace(nHtml(a.days, ''), `<span class="num">${fmtDays(a.days)}</span>`)).join(''), 'ضریب کارکرد هر اوستا در تقسیم سود اعمال می‌شود.']
  };
  const d = map[kind]; if (!d) return;
  modal(`<h2>${d[0]}</h2>${d[1]}<p class="dim" style="margin-top:12px;font-size:13.5px">${d[2]}</p>`, null, el, { label: d[0] });
}
function settleToFund(id) {
  if (guardLocked()) return;
  const a = compute().acc[id], amt = Math.round(-a.finalBalance); if (amt <= 0) return;
  confirmDialog('پرداخت به صندوق', `«${esc(a.name)}» مبلغ <b class="num">${fmt(amt)}</b> تومان نقد به صندوق پرداخت می‌کند و یک «تسویه نقدی» ثبت می‌شود تا ترازش صفر شود.`, { ok: 'ثبت تسویه' }).then(ok => {
    if (!ok) return; const now = Date.now();
    P().adjustments.push({ id: uid(), date: jTodayStr(), userId: id, kind: 'settle', amount: amt, description: 'تسویه نقدی مانده منفی', active: true, createdAt: now, updatedAt: now });
    saveState(); vibrate(12); toast('تسویه ثبت شد', 'ok'); render();
  });
}
function settleToPeer(id) {
  if (guardLocked()) return;
  const R = compute(), a = R.acc[id], amt = Math.round(-a.finalBalance), others = R.masters.filter(m => m.id !== id);
  if (!others.length) { toast('اوستای دیگری برای انتقال وجود ندارد', 'err'); return; }
  const best = others.slice().sort((x, y) => y.finalBalance - x.finalBalance)[0];
  crudAdd('transfers', { kind: 'peer', fromId: id, toId: best.id, amount: amt, date: jTodayStr(), description: 'تسویه مانده منفی', active: true });
}
