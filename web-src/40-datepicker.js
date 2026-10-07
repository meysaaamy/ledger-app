/* ==========================================================================
   3D Jalali date roller (scroll-snap wheel) + trigger binding
   ========================================================================== */
const ROLLER_H = 44;
function openJalaliDatePicker(initialDateStr, onSelectCallback) {
  const now = jNowParts();
  const cur = jParse(initialDateStr) || { jy: now.jy, jm: now.jm, jd: now.jd };
  const y0 = Math.min(now.jy - 10, cur.jy), y1 = Math.max(now.jy + 10, cur.jy);
  const years = []; for (let y = y0; y <= y1; y++) years.push(y);
  const st = { y: cur.jy, m: cur.jm, d: cur.jd };

  const html = `<h2>انتخاب تاریخ</h2>
    <div class="roller-preview"><div class="d num" id="rvDate"></div><div class="w" id="rvDow"></div></div>
    <div class="roller-short">
      <button type="button" class="btn btn-sm" data-sc="today">امروز</button><button type="button" class="btn btn-sm" data-sc="yest">دیروز</button>
      <button type="button" class="btn btn-sm" data-sc="mstart">اول این ماه</button><button type="button" class="btn btn-sm" data-sc="mend">پایان این ماه</button></div>
    <div class="roller" id="roller" role="group" aria-label="انتخابگر تاریخ">
      <div class="roller-col" data-col="d" aria-label="روز"></div><div class="roller-col" data-col="m" aria-label="ماه"></div><div class="roller-col" data-col="y" aria-label="سال"></div>
      <div class="roller-lens" aria-hidden="true"></div></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn" data-cancel>انصراف</button><button type="button" class="btn btn-primary" data-ok>تأیید</button></div>`;

  modal(html, (sh, mdl) => {
    const cols = { d: $('[data-col=d]', sh), m: $('[data-col=m]', sh), y: $('[data-col=y]', sh) };
    const last = { d: -1, m: -1, y: -1 };
    const fill = (col, items) => { col.innerHTML = items.map(i => `<div class="roller-item" data-v="${i.v}" role="option">${i.t}</div>`).join(''); };
    const dayItems = len => Array.from({ length: len }, (_, i) => ({ v: i + 1, t: String(i + 1) }));
    fill(cols.m, MONTHS_FA.map((t, i) => ({ v: i + 1, t })));
    fill(cols.y, years.map(y => ({ v: y, t: String(y) })));

    function preview() {
      const s = jFmt(st.y, st.m, st.d);
      $('#rvDate', sh).textContent = s; $('#rvDow', sh).textContent = jDowStr(s) + ' — ' + jHuman(s);
    }
    function mark(colKey) {                       // .selected class + 3D barrel transform
      const col = cols[colKey], items = col.children, idx = Math.max(0, Math.min(items.length - 1, Math.round(col.scrollTop / ROLLER_H)));
      for (let i = Math.max(0, idx - 5); i <= Math.min(items.length - 1, idx + 5); i++) {
        const off = i - col.scrollTop / ROLLER_H, a = Math.abs(off);
        const it = items[i];
        it.style.transform = reduceMotion() ? '' : `rotateX(${Math.max(-75, Math.min(75, off * 24))}deg) translateZ(${-a * 10}px)`;
        it.style.opacity = String(Math.max(.25, 1 - a * .2));
        it.classList.toggle('selected', i === idx);
      }
      return idx;
    }
    function updateRollerDays() {                  // rebuild day column for leap years / month lengths
      const len = jalaaliMonthLength(st.y, st.m);
      if (cols.d.children.length !== len) {
        fill(cols.d, dayItems(len));
        if (st.d > len) st.d = len;
        cols.d.scrollTop = (st.d - 1) * ROLLER_H;
      }
      mark('d');
    }
    function setDate(y, m, d) {
      st.y = y; st.m = m; st.d = d;
      cols.m.scrollTop = (m - 1) * ROLLER_H; cols.y.scrollTop = years.indexOf(y) * ROLLER_H;
      fill(cols.d, dayItems(jalaaliMonthLength(y, m))); cols.d.scrollTop = (d - 1) * ROLLER_H;
      ['d', 'm', 'y'].forEach(mark); preview();
      ['d', 'm', 'y'].forEach(k => { last[k] = Math.round(cols[k].scrollTop / ROLLER_H); });
    }
    function onScroll(k) {
      let raf = 0, timer = 0;
      cols[k].addEventListener('scroll', () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          const idx = mark(k);
          if (idx !== last[k]) { last[k] = idx; vibrate(5); tick(1500 + idx * 6); }   // haptic + sound on each detent
        });
        clearTimeout(timer);
        timer = setTimeout(() => {
          const idx = Math.round(cols[k].scrollTop / ROLLER_H);
          if (k === 'd') st.d = idx + 1; else if (k === 'm') { st.m = idx + 1; updateRollerDays(); } else { st.y = years[idx]; updateRollerDays(); }
          preview();
        }, 90);
      }, { passive: true });
      cols[k].addEventListener('click', e => {
        const it = e.target.closest('.roller-item'); if (!it) return;
        cols[k].scrollTo({ top: [].indexOf.call(cols[k].children, it) * ROLLER_H, behavior: reduceMotion() ? 'auto' : 'smooth' });
      });
    }
    ['d', 'm', 'y'].forEach(onScroll);
    setDate(st.y, st.m, st.d);
    requestAnimationFrame(() => setDate(st.y, st.m, st.d));

    $$('[data-sc]', sh).forEach(b => b.addEventListener('click', () => {
      const n = jNowParts(); let y = n.jy, m = n.jm, d = n.jd;
      if (b.dataset.sc === 'yest') { const p = jParse(jAddDays(jTodayStr(), -1)); y = p.jy; m = p.jm; d = p.jd; }
      else if (b.dataset.sc === 'mstart') d = 1;
      else if (b.dataset.sc === 'mend') d = jalaaliMonthLength(y, m);
      if (!years.includes(y)) return;
      vibrate(8); setDate(y, m, d);
    }));
    $('[data-cancel]', sh).onclick = () => closeModal(mdl);
    $('[data-ok]', sh).onclick = () => { const s = jFmt(st.y, st.m, st.d); closeModal(mdl); if (onSelectCallback) onSelectCallback(s); };
  }, null, { label: 'انتخاب تاریخ شمسی' });
}

/* Wrap every [data-date] input with a calendar button and open the roller on click */
function bindAllDatePickerTriggers(scope) {
  $$('input[data-date]', scope || document).forEach(inp => {
    if (inp._dp) return; inp._dp = true; inp.readOnly = true;
    const wrap = document.createElement('div'); wrap.className = 'date-field';
    inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'date-btn ui-ripple'; btn.setAttribute('aria-label', 'انتخاب تاریخ'); btn.innerHTML = ico('calendar', 20);
    wrap.appendChild(btn);
    const open = () => {
      if (inp.disabled) return;
      openJalaliDatePicker(inp.value, v => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); });
    };
    inp.addEventListener('click', open); btn.addEventListener('click', open);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
}
