/* 날짜 고르기: 쳐서 넣지 않고 달력에서만 고른다. 브라우저의 날짜 칸 대신 어디서나 이것을 쓴다.
   App.ui.dateField(id, value, { month, min, max, clear, attrs }) → 버튼 HTML. 값은 버튼의 value: 'YYYY-MM-DD' (month 면 'YYYY-MM')
     min·max: 고를 수 있는 처음과 끝 (같은 모양의 값) · clear: 「지우기」를 둔다 (비워도 되는 칸) · attrs: 버튼에 더 붙일 속성
   고르면 버튼에서 input·change 가 난다. 코드에서 값을 바꿀 때는 App.ui.dateSet(btn, v) (알리지 않는다)
   달력은 버튼이 든 [data-dp-host](없으면 버튼의 부모) 끝에 펼쳐지고, 오른쪽 칸이면 오른쪽에 붙는다. 모달 안에서도 잘리지 않게 떠 있지 않고 자리를 차지한다 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const I = (n, s) => App.icon(n, s);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
  const ym = (y, m) => `${y}-${pad(m + 1)}`;
  const shown = (v) => v.replace(/-/g, '.');
  const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
  const ph = (btn) => (btn.hasAttribute('data-month') ? '달 고르기' : '날짜 고르기');

  function dateField(id, value = '', o = {}) {
    const attrs = [o.month && 'data-month', o.min && `data-min="${esc(o.min)}"`, o.max && `data-max="${esc(o.max)}"`, o.clear && 'data-clear', o.attrs].filter(Boolean).join(' ');
    const empty = o.month ? '달 고르기' : '날짜 고르기';
    return `<button type="button" class="input dp-field" id="${esc(id)}" value="${esc(value)}" data-date aria-haspopup="dialog" aria-expanded="false" ${attrs}><span class="dp-text${value ? '' : ' is-empty'}">${esc(value ? shown(value) : empty)}</span>${I('calendar', 16)}</button>`;
  }
  function dateSet(btn, v) {
    btn.value = v || ''; const t = btn.querySelector('.dp-text'); t.textContent = v ? shown(v) : ph(btn); t.classList.toggle('is-empty', !v);
    if (cur && cur.btn === btn) close(false);
  }

  /* ---------- 펼친 달력 하나 ---------- */
  // cur = { btn, panel, month(달만 고르나), view: 'day'|'month'|'year', y, m, f(초점: day 는 'YYYY-MM-DD', month 는 달 0–11, year 는 해) }
  let cur = null;
  const today = () => App.store.localDay();
  const lim = (b) => ({ min: b.dataset.min || '', max: b.dataset.max || '' });
  const outDay = (v, { min, max }) => (min && v < min.slice(0, 10)) || (max && v > max.slice(0, 10));
  const outMonth = (y, m, { min, max }) => (min && ym(y, m) < min.slice(0, 7)) || (max && ym(y, m) > max.slice(0, 7));
  const outYear = (y, { min, max }) => (min && y < +min.slice(0, 4)) || (max && y > +max.slice(0, 4));
  const yearsFrom = (y) => y - (((y % 12) + 12) % 12); // 12년씩 한 쪽

  function open(btn) {
    close(false);
    const month = btn.hasAttribute('data-month'); const l = lim(btn);
    const now = month ? today().slice(0, 7) : today(); // 비어 있으면 고를 수 있는 처음 날, 없으면 오늘(넘으면 끝 날)에서 연다
    const start = btn.value || (l.min ? l.min.slice(0, now.length) : l.max && now > l.max ? l.max.slice(0, now.length) : now);
    const y = +start.slice(0, 4); const m = +start.slice(5, 7) - 1;
    const host = btn.closest('[data-dp-host]') || btn.parentElement;
    const panel = document.createElement('div'); panel.className = 'dp'; panel.setAttribute('role', 'dialog');
    const label = btn.id && document.querySelector(`label[for="${CSS.escape(btn.id)}"]`);
    panel.setAttribute('aria-label', label ? label.textContent.replace(/\(선택\)|\*/g, '').trim() : ph(btn));
    host.appendChild(panel);
    const hr = host.getBoundingClientRect(); if (btn.getBoundingClientRect().left - hr.left > hr.width / 3) panel.classList.add('is-end'); // 오른쪽 칸이면 오른쪽에 붙인다
    cur = { btn, panel, month, view: month ? 'month' : 'day', y, m, f: month ? m : start.slice(0, 10) };
    btn.setAttribute('aria-expanded', 'true'); draw(true);
  }
  function close(focusBack) {
    if (!cur) return; const { btn, panel } = cur; cur = null;
    panel.remove(); btn.setAttribute('aria-expanded', 'false'); if (focusBack && btn.isConnected) btn.focus();
  }
  function pick(v) {
    const { btn } = cur; close(true); dateSet(btn, v);
    btn.dispatchEvent(new Event('input', { bubbles: true })); btn.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function draw(focus) {
    const { btn, panel, view, y, m, f } = cur; const l = lim(btn); const v = btn.value; const now = today();
    const cell = (val, text, { sel, here, out, label }) => `<button type="button" class="dp-cell" data-v="${val}" tabindex="${String(val) === String(f) ? 0 : -1}" aria-label="${esc(label)}"${sel ? ' aria-pressed="true"' : ''}${here ? ` aria-current="${view === 'day' ? 'date' : 'true'}"` : ''}${out ? ' aria-disabled="true"' : ''}>${text}</button>`;
    let title; let grid; let prev; let next; let cls;
    if (view === 'day') {
      title = `<button type="button" class="dp-title" data-dp="up" aria-label="${y}년 ${m + 1}월. 다른 달 고르기">${y}년 ${m + 1}월${I('chevron-down', 16)}</button>`;
      const lead = new Date(y, m, 1).getDay(); const n = new Date(y, m + 1, 0).getDate(); const cells = [];
      for (let i = 0; i < lead; i += 1) cells.push('<span aria-hidden="true"></span>');
      for (let d = 1; d <= n; d += 1) { const val = ymd(y, m, d); cells.push(cell(val, d, { sel: val === v, here: val === now, out: outDay(val, l), label: `${y}년 ${m + 1}월 ${d}일 ${WEEK[new Date(y, m, d).getDay()]}요일` })); }
      grid = `<div class="dp-week" aria-hidden="true">${WEEK.map((w) => `<span>${w}</span>`).join('')}</div><div class="dp-grid is-day">${cells.join('')}</div>`;
      prev = ['이전 달', outMonth(m ? y : y - 1, m ? m - 1 : 11, l)]; next = ['다음 달', outMonth(m === 11 ? y + 1 : y, (m + 1) % 12, l)]; cls = 'is-day';
    } else if (view === 'month') {
      title = `<button type="button" class="dp-title" data-dp="up" aria-label="${y}년. 다른 해 고르기">${y}년${I('chevron-down', 16)}</button>`;
      const sel = v && +v.slice(0, 4) === y ? +v.slice(5, 7) - 1 : -1;
      grid = `<div class="dp-grid is-month">${Array.from({ length: 12 }, (_, i) => cell(i, `${i + 1}월`, { sel: i === sel, here: ym(y, i) === now.slice(0, 7), out: outMonth(y, i, l), label: `${y}년 ${i + 1}월` })).join('')}</div>`;
      prev = ['이전 해', outYear(y - 1, l)]; next = ['다음 해', outYear(y + 1, l)]; cls = 'is-month';
    } else {
      const from = yearsFrom(y); const sel = v ? +v.slice(0, 4) : null;
      title = `<span class="dp-title">${from}–${from + 11}년</span>`;
      grid = `<div class="dp-grid is-year">${Array.from({ length: 12 }, (_, i) => from + i).map((yy) => cell(yy, `${yy}`, { sel: yy === sel, here: yy === +now.slice(0, 4), out: outYear(yy, l), label: `${yy}년` })).join('')}</div>`;
      prev = ['이전 12년', outYear(from - 1, l)]; next = ['다음 12년', outYear(from + 12, l)]; cls = 'is-year';
    }
    const nav = ([label, off], dir) => `<button type="button" class="icon-btn" data-dp="${dir}" aria-label="${label}"${off ? ' disabled' : ''}>${I(dir === 'prev' ? 'chevron-left' : 'chevron-right', 18)}</button>`;
    const nowVal = cur.month ? now.slice(0, 7) : now; const nowOut = cur.month ? outMonth(+now.slice(0, 4), +now.slice(5, 7) - 1, l) : outDay(now, l);
    const foot = [btn.hasAttribute('data-clear') && v ? '<button type="button" class="btn btn-sm btn-ghost dp-clear" data-dp="clear">지우기</button>' : '', nowOut ? '' : `<button type="button" class="btn btn-sm" data-dp="today" data-v="${nowVal}">${cur.month ? '이번 달' : '오늘'}</button>`].join('');
    panel.dataset.view = cls;
    panel.innerHTML = `<div class="dp-head">${title}<span class="dp-nav">${nav(prev, 'prev')}${nav(next, 'next')}</span></div>${grid}${foot ? `<div class="dp-foot">${foot}</div>` : ''}`;
    if (focus) { const t = panel.querySelector('.dp-cell[tabindex="0"]') || panel.querySelector('.dp-cell'); if (t) t.focus({ preventScroll: true }); panel.scrollIntoView({ block: 'nearest' }); }
  }

  // 쪽 넘기기: day 는 한 달, month 는 한 해, year 는 12년
  function turn(dir) {
    const c = cur;
    if (c.view === 'day') { const d = new Date(c.y, c.m + dir, 1); c.y = d.getFullYear(); c.m = d.getMonth(); const day = Math.min(+String(c.f).slice(8, 10) || 1, new Date(c.y, c.m + 1, 0).getDate()); c.f = ymd(c.y, c.m, day); }
    else if (c.view === 'month') c.y += dir;
    else { c.y += 12 * dir; c.f = c.f + 12 * dir; }
  }
  // 초점 옮기기 (방향키). 쪽 밖으로 나가면 쪽도 넘긴다
  function move(step) {
    const c = cur;
    if (c.view === 'day') { const [y, m, d] = c.f.split('-').map(Number); const t = new Date(y, m - 1, d + step); c.y = t.getFullYear(); c.m = t.getMonth(); c.f = ymd(c.y, c.m, t.getDate()); }
    else if (c.view === 'month') { let i = c.f + step; while (i < 0) { i += 12; c.y -= 1; } while (i > 11) { i -= 12; c.y += 1; } c.f = i; }
    else { c.f += step; const from = yearsFrom(c.y); if (c.f < from || c.f > from + 11) c.y = c.f; }
  }
  function choose(el) {
    const c = cur; const v = el.dataset.v;
    if (c.view === 'day') { pick(v); return; }
    if (c.view === 'month') { const i = +v; if (c.month) { pick(ym(c.y, i)); return; } c.m = i; c.view = 'day'; const day = Math.min(+String(c.f).slice(8, 10) || 1, new Date(c.y, i + 1, 0).getDate()); c.f = ymd(c.y, i, day); draw(true); return; }
    c.y = +v; c.view = 'month'; c.f = c.m; draw(true);
  }

  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-date]');
    if (b) { if (cur && cur.btn === b) close(true); else if (!b.disabled) open(b); return; }
    if (!cur || !cur.panel.contains(ev.target)) return;
    const a = ev.target.closest('[data-dp], .dp-cell'); if (!a || a.disabled) return;
    if (a.matches('.dp-cell')) { if (a.getAttribute('aria-disabled') !== 'true') choose(a); return; }
    const act = a.dataset.dp;
    if (act === 'prev' || act === 'next') { turn(act === 'prev' ? -1 : 1); draw(false); const t = cur.panel.querySelector(`[data-dp="${act}"]`); (t && !t.disabled ? t : cur.panel.querySelector('.dp-cell[tabindex="0"]')).focus(); }
    else if (act === 'up') { if (cur.view === 'day') { cur.view = 'month'; cur.f = cur.m; } else { cur.view = 'year'; cur.f = cur.y; } draw(true); }
    else if (act === 'today') pick(a.dataset.v);
    else if (act === 'clear') pick('');
  });
  // 바깥을 누르면 닫는다
  document.addEventListener('pointerdown', (ev) => { if (cur && !cur.panel.contains(ev.target) && !cur.btn.contains(ev.target)) close(false); });
  document.addEventListener('focusin', (ev) => { if (cur && !cur.panel.contains(ev.target) && ev.target !== cur.btn) close(false); });
  document.addEventListener('keydown', (ev) => {
    if (!cur || !cur.panel.contains(ev.target)) return;
    if (ev.key === 'Escape') { ev.preventDefault(); close(true); return; }
    if (!ev.target.matches('.dp-cell')) return;
    const day = cur.view === 'day'; const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: day ? -7 : -3, ArrowDown: day ? 7 : 3 };
    if (keys[ev.key]) move(keys[ev.key]);
    else if (ev.key === 'PageUp' || ev.key === 'PageDown') turn(ev.key === 'PageUp' ? -1 : 1);
    else if (day && (ev.key === 'Home' || ev.key === 'End')) { const [y, m, d] = cur.f.split('-').map(Number); const w = new Date(y, m - 1, d).getDay(); move(ev.key === 'Home' ? -w : 6 - w); }
    else return;
    ev.preventDefault(); draw(true);
  });

  Object.assign(App.ui, { dateField, dateSet, dateClose: () => close(false) });
})(window.App);
