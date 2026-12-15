/* 경험 타임라인 — #/timeline
   화면 가운데에 가로줄 하나(시간, 왼쪽에서 오른쪽)가 있고, 프로젝트가 시작한 자리에서 위나 아래로 가지가 뻗는다.
   가지를 따라 바깥으로 프로젝트 이름과 기간, 그다음 경험 카드(만든 순서)가 달린다. 가로줄에서 주황인 곳은 프로젝트를 하던 때.
   같은 쪽에서 글자가 겹칠 자리면 먼저 시작한 가지를 더 길게 뻗는다: 뒤 가지는 오른쪽에 있어서 선이 남의 글자를 지나지 않는다.
   들어오면 한 번, 가로줄이 그어지면서 가지가 시간 순서대로 자라 나온다 (다시 보기 버튼, 움직임 줄이기면 완성된 모습만).
   프로젝트는 주황, 경험 카드는 파랑. 역량을 고르면 그 역량이 담긴 카드만 검은 알약으로 도드라진다. 프로젝트마다 카드를 접었다 펼 수 있다 (계정마다 기억) */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;
  // left/right: 양 끝 여백(오른쪽은 마지막 가지의 글자 자리) · off: 가로줄에서 첫 글자까지 · head: 프로젝트 이름과 기간 · row: 카드 한 줄 · gap: 가지 사이 · text: 카드 이름의 최대 너비
  const G = { left: 8, right: 260, off: 40, head: 44, row: 30, gap: 22, text: 220, minMW: 18, maxMW: 64 };
  const GROW = 1.8; // 가지가 다 자라는 데 걸리는 초
  const ui = { kw: '', me: '', fold: new Set() };
  const foldKey = (id) => `rewrite-tl-fold:${id}`;
  const saveFold = () => { try { localStorage.setItem(foldKey(ui.me), JSON.stringify([...ui.fold])); } catch (e) { /* ignore */ } };
  const shortTitle = (e) => e.title.split(' — ')[0];
  const motionOK = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------- 달 ---------------- */
  const ym = (s) => { const m = String(s || '').match(/^(\d{4})-(\d{2})/); return m ? Number(m[1]) * 12 + Number(m[2]) - 1 : null; };
  const nowM = () => ym(S.localDay());
  const label = (m) => `${Math.floor(m / 12)}년 ${(m % 12) + 1}월`;

  // 프로젝트마다 가지 하나: { p, start, end, ongoing, cards:[경험 카드, 만든 순서] }. 시작한 순서대로
  function branches() {
    const now = nowM();
    return S.projects().map((p) => {
      const cards = S.cardsOf(p.id).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      const start = Math.min(ym(p.period && p.period.start) ?? ym(p.createdAt) ?? Infinity, now);
      const ongoing = p.status !== 'done';
      const end = ongoing ? now : Math.min(Math.max(ym(p.period && p.period.end) ?? start, start), now);
      return { p, start, end, ongoing, cards };
    }).filter((b) => Number.isFinite(b.start)).sort((a, b) => a.start - b.start || a.end - b.end);
  }

  /* ---------------- 그리기 ---------------- */
  // 글자 너비 재기 (겹치지 않게 놓고, 긴 이름은 줄인다)
  const pen = document.createElement('canvas').getContext('2d');
  const widthOf = (t, font) => { pen.font = `${font} ${getComputedStyle(document.body).fontFamily}`; return pen.measureText(t).width; };
  const NAME = '700 14px'; const CARD = '600 13px'; const SUB = '500 12px';
  function fit(t, font, max) { if (widthOf(t, font) <= max) return t; let n = t.length; while (n > 1 && widthOf(t.slice(0, n) + '…', font) > max) n--; return t.slice(0, n).trim() + '…'; }

  // 가지마다 놓을 자리를 정한다: side(-1 위 | 1 아래), off(가로줄에서 떨어진 거리)
  function place(list, x) {
    const bs = list.map((b) => {
      const shut = ui.fold.has(b.p.id) && b.cards.length > 0; const hits = ui.kw ? b.cards.filter((e) => e.keywords.includes(ui.kw)).length : 0;
      const name = fit(S.projectName(b.p), NAME, G.text); const cards = shut ? [] : b.cards.map((e) => ({ e, name: fit(shortTitle(e), CARD, G.text) }));
      const sub = `${App.ui.period(b.p.period)}${shut ? `, 카드 ${b.cards.length}장${hits ? ` (「${ui.kw}」 ${hits}장)` : ''}` : ''}`;
      const w = Math.max(34 + widthOf(name, NAME), 16 + widthOf(sub, SUB), ...cards.map((c) => 42 + widthOf(c.name, CARD)));
      return Object.assign({}, b, { shut, name, sub, cards, n: b.cards.length, foot: x(b.start), w, h: G.head + cards.length * G.row });
    });
    let prev = -Infinity; bs.forEach((b) => { b.x = Math.max(b.foot, prev + 24); prev = b.x; }); // 같은 달에 시작하면 조금씩 비켜선다
    const put = { '-1': [], 1: [] }; let last = 1;
    bs.slice().reverse().forEach((b) => { // 뒤에서부터: 오른쪽 가지 글자와 겹치면 그 바깥으로
      const offOn = (side) => Math.max(G.off, ...put[side].filter((o) => o.x < b.x + b.w + 16).map((o) => o.off + o.h + G.gap));
      const up = offOn(-1) + b.h; const down = offOn(1) + b.h;
      b.side = up === down ? -last : up < down ? -1 : 1; last = b.side; b.off = offOn(b.side); put[b.side].push(b);
    });
    return bs;
  }

  function figure(list, width, height) {
    const now = nowM(); const first = Math.min(...list.map((b) => b.start)) - 1; const months = now - first + 2;
    const MW = Math.max(G.minMW, Math.min(G.maxMW, (width - G.left - G.right) / months));
    const x = (m) => G.left + (m - first) * MW + MW / 2; const nx = x(now);
    const bs = place(list, x); const kw = ui.kw;
    const half = Math.max(height / 2, 12 + Math.max(...bs.map((b) => b.off + b.h))); const Y = half; const H = half * 2; // 가로줄은 늘 한가운데
    const W = Math.ceil(Math.max(nx + 60, ...bs.map((b) => b.x + b.w + 12)));
    const at = (px) => Math.max(0, ((px - G.left) / (nx - G.left)) * GROW); // 그 자리가 자라나는 때
    const sec = (n) => `${n.toFixed(2)}s`;
    const spans = bs.map((b) => { const xe = Math.max(x(b.end), b.foot + 6); return `<path class="tl-span" data-span="${esc(b.p.id)}" d="M${b.foot} ${Y}H${xe}" pathLength="1" style="--d:${sec(at(b.foot))};--t:${sec(Math.max(0.2, at(xe) - at(b.foot)))}"/>`; }).join('');
    const parts = bs.map((b) => {
      const s = b.side; const X = b.x; const d = at(b.foot); const top = s < 0 ? Y - b.off - G.head : Y + b.off; const ny = top + 12; // 이름 줄의 가운데
      const bend = X === b.foot ? `V${ny}` : `C${b.foot} ${Y + s * 20} ${X} ${Y + s * 10} ${X} ${Y + s * 32}V${ny}`;
      const stem = `<path class="tl-stem" d="M${b.foot} ${Y}${bend}" pathLength="1" style="--d:${sec(d)};--t:.35s"/>`;
      const cyOf = (k) => Y + s * (b.off + G.head + G.row * (k + 0.5));
      // 이름에서 바깥으로 카드 줄기와 잔가지
      const twigs = b.cards.map((c, k) => {
        const cy = cyOf(k); const from = k ? cyOf(k - 1) - s * 9 : ny; const hit = !kw || c.e.keywords.includes(kw);
        return `<g class="tl-card ${kw ? (hit ? 'is-hit' : 'is-dim') : ''}" style="--d:${sec(d + 0.3 + k * 0.08)}">
          <path class="tl-twig" d="M${X} ${from}V${cy - s * 9}Q${X} ${cy} ${X + 9} ${cy}H${X + 14}" pathLength="1"/>
          <a href="#/card/${esc(c.e.id)}" data-tl="${esc(c.e.id)}" aria-label="${esc(c.e.title)}${c.e.keywords.length ? `, 역량 ${esc(c.e.keywords.join(', '))}` : ''}">
            <rect class="tl-hit" x="${X + 10}" y="${cy - 12}" width="${G.text}" height="24" rx="12"/>
            <circle class="tl-dot" cx="${X + 19}" cy="${cy}" r="5"/>
            <text class="tl-name" x="${X + 30}" y="${cy + 4.5}">${esc(c.name)}</text>
          </a></g>`;
      }).join('');
      const fold = b.n ? `<g class="tl-fold" role="button" tabindex="0" data-fold="${esc(b.p.id)}" aria-expanded="${!b.shut}" aria-label="「${esc(S.projectName(b.p))}」 카드 ${b.n}장 ${b.shut ? '펴기' : '접기'}" style="--d:${sec(d + 0.25)}"><rect x="${X + 10}" y="${ny - 11}" width="20" height="22" rx="8"/><path d="${b.shut ? `M${X + 17.5} ${ny - 5}l5 5-5 5` : `M${X + 15} ${ny - 2.5}l5 5 5-5`}"/></g>` : '';
      const head = `<a class="tl-proj" href="#/vault/p/${esc(b.p.id)}" style="--d:${sec(d + 0.25)}"><circle class="tl-start" cx="${X}" cy="${ny}" r="6"/><text x="${X + (b.n ? 33 : 14)}" y="${ny + 5}">${esc(b.name)}</text><text class="tl-when" x="${X + 14}" y="${ny + 23}">${esc(b.sub)}</text></a>`;
      return `<g class="tl-b" data-b="${esc(b.p.id)}">${stem}${twigs}${fold}${head}<circle class="tl-foot" cx="${b.foot}" cy="${Y}" r="4.5" style="--d:${sec(d)}"/></g>`;
    }).join('');
    // 가운데 가로줄: 해가 바뀌는 자리에 눈금, 오른쪽 끝에 지금
    let years = '';
    for (let m = first; m <= now; m++) if (m % 12 === 0 || m === first) { const gx = x(m) - MW / 2; const up = bs.some((b) => b.side > 0 && b.foot > gx - 6 && b.foot < gx + 42); /* 아래로 뻗는 가지와 겹치면 줄 위에 */ years += `<line class="tl-grid" x1="${gx}" y1="${Y - 6}" x2="${gx}" y2="${Y + 6}"/><text class="tl-year" x="${gx + (m === first ? 0 : 5)}" y="${up ? Y - 12 : Y + 20}">${Math.floor(m / 12)}년</text>`; }
    const axis = `<path class="tl-axis" d="M${G.left} ${Y}H${nx}" pathLength="1" style="--d:0s;--t:${GROW}s"/><path class="tl-tail" d="M${nx + 10} ${Y}H${nx + 46}" style="--d:${GROW}s"/>`;
    const nowDot = `<g class="tl-now" style="--d:${GROW}s"><circle cx="${nx}" cy="${Y}" r="6"/><text x="${nx + 12}" y="${Y - 10}">지금</text></g>`;
    return { W, H, svg: `<svg class="tl-svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="프로젝트와 경험 카드의 시간 흐름">${axis}${spans}${parts}${years}${nowDot}</svg>` };
  }

  function listHTML(list) {
    // 화면 읽기용: 같은 내용을 시간 순서 목록으로
    return `<ol class="sr-only">${list.map((b) => `<li>${esc(S.projectName(b.p))}, ${label(b.start)}부터 ${b.ongoing ? '지금까지' : label(b.end) + '까지'}<ol>${b.cards.map((e) => `<li><a href="#/card/${esc(e.id)}">${esc(e.title)}</a></li>`).join('')}</ol></li>`).join('')}</ol>`;
  }

  App.screens.timeline = {
    title: '경험 타임라인',
    render() {
      if (!S.list().length) return `<div class="page"><h1 class="page-title">경험 타임라인</h1><div class="empty"><div class="empty-title">아직 경험 카드가 없어요</div><p>AI와 이야기하면 카드가 만들어지고, 여기에서 시간에 따라 뻗어 나가는 모습을 볼 수 있어요.</p><button type="button" class="btn btn-primary" data-chat>${I('chat', 16)}AI 채팅 시작</button></div></div>`;
      const me = (App.auth.current() || {}).id;
      if (ui.me !== me) { ui.me = me; ui.kw = ''; let f = []; try { f = JSON.parse(localStorage.getItem(foldKey(me)) || '[]'); } catch (e) { /* ignore */ } ui.fold = new Set(f); }
      ui.fold.forEach((id) => { if (!S.getProject(id)) ui.fold.delete(id); });
      const n = ui.kw ? S.list().filter((e) => e.keywords.includes(ui.kw)).length : 0;
      return `<div class="tl" data-tl-root>
        <h1 class="page-title tl-title">경험 타임라인</h1>
        <div class="tl-bar">
          <select class="select tl-select" data-kw aria-label="역량"><option value="">모든 역량</option>${App.keywords.names().map((k) => `<option value="${esc(k)}" ${k === ui.kw ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>
          <span class="tl-count" role="status">${ui.kw ? `「${esc(ui.kw)}」 역량이 담긴 카드 ${n}장` : ''}</span>
          <button type="button" class="btn btn-sm" data-fold-all>${ui.fold.size ? '모두 펴기' : '모두 접기'}</button>
          <button type="button" class="btn btn-sm" data-replay>${I('restore', 15)}다시 보기</button>
        </div>
        <div class="tl-stage" data-stage tabindex="0" aria-label="경험 타임라인. 옆으로 스크롤해요"></div>
        <div class="tl-tip" role="tooltip" hidden></div>
        ${listHTML(branches())}
      </div>`;
    },
    mount(root) {
      const wrap = root.querySelector('[data-tl-root]'); if (!wrap) return null;
      const stage = wrap.querySelector('[data-stage]'); const tip = wrap.querySelector('.tl-tip');
      let lastW = 0; let lastH = 0;
      const center = () => { stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2; }; // 가로줄이 화면 가운데에
      function draw(grow) {
        const list = branches(); const w = stage.clientWidth - 16; lastW = stage.clientWidth; // 세로 스크롤 막대가 생길 자리를 빼 둔다
        const f = figure(list, w, stage.clientHeight - 16); lastH = stage.clientHeight; stage.innerHTML = f.svg;
        const svg = stage.querySelector('svg');
        svg.classList.add(grow && motionOK() ? 'is-grow' : 'is-still'); // 시간은 왼쪽부터. 스크롤은 사용자가 정한 자리 그대로
        if (grow && motionOK()) setTimeout(() => { if (svg.isConnected) svg.classList.replace('is-grow', 'is-still'); }, (GROW + 1) * 1000);
        svg.querySelectorAll('.tl-card a').forEach((a) => { const t = a.querySelector('.tl-name'); a.querySelector('.tl-hit').setAttribute('width', Math.ceil(t.getComputedTextLength() + 30)); }); // 강조 알약은 이름 길이만큼
      }
      // 카드에 올리면: 프로젝트, 프로젝트 기간, 역량
      const show = (a) => {
        if (!a) { tip.hidden = true; return; }
        const e = S.get(a.dataset.tl); if (!e) return;
        tip.innerHTML = `<div class="tl-tip-face"><b>${esc(e.title)}</b>${e.keywords.length ? `<span class="tl-tip-kws">${e.keywords.map((k) => `<span class="exp-kw${k === ui.kw ? ' is-match' : ''}"># ${esc(k)}</span>`).join('')}</span>` : ''}</div><div class="tl-tip-sub">${App.ui.projChip(e.projectId)}<span>${esc(App.ui.projectPeriod(S.getProject(e.projectId)))}</span></div>`;
        tip.hidden = false;
        const r = a.querySelector('.tl-dot').getBoundingClientRect(); const box = wrap.getBoundingClientRect();
        let left = r.left - box.left - 8; left = Math.max(8, Math.min(box.width - tip.offsetWidth - 8, left));
        let top = r.bottom - box.top + 10; if (top + tip.offsetHeight > box.height - 8) top = r.top - box.top - tip.offsetHeight - 10;
        tip.style.left = left + 'px'; tip.style.top = top + 'px';
      };
      stage.addEventListener('pointerover', (e) => show(e.target.closest('[data-tl]')));
      stage.addEventListener('pointerleave', () => show(null));
      stage.addEventListener('focusin', (e) => show(e.target.closest('[data-tl]')));
      stage.addEventListener('focusout', () => show(null));
      // 가지에 올리면 가운데 줄에서 그 프로젝트를 하던 때가 굵어진다
      const span = (ev) => { const b = ev.target.closest('[data-b]'); stage.querySelectorAll('.tl-span.is-on').forEach((n) => n.classList.remove('is-on')); const n = b && stage.querySelector(`[data-span="${CSS.escape(b.dataset.b)}"]`); if (n) n.classList.add('is-on'); };
      stage.addEventListener('pointerover', span); stage.addEventListener('focusin', span);
      stage.addEventListener('scroll', () => show(null), { passive: true });
      wrap.querySelector('[data-kw]').onchange = (e) => { ui.kw = e.target.value; const y = stage.scrollTop; const x = stage.scrollLeft; App.rerender(); const s = document.querySelector('[data-stage]'); if (s) { s.scrollTop = y; s.scrollLeft = x; } };
      wrap.querySelector('[data-replay]').onclick = () => { draw(true); center(); };
      // 접고 펴기: 보던 자리 그대로 다시 그리고, 누른 단추에 포커스를 돌려준다
      const allBtn = wrap.querySelector('[data-fold-all]');
      const syncAll = () => { allBtn.textContent = ui.fold.size ? '모두 펴기' : '모두 접기'; };
      const redraw = (focusId) => { const x = stage.scrollLeft; const y = stage.scrollTop - stage.scrollHeight / 2; show(null); draw(false); stage.scrollTop = y + stage.scrollHeight / 2; stage.scrollLeft = x; syncAll(); if (focusId) { const b = stage.querySelector(`[data-fold="${CSS.escape(focusId)}"]`); if (b) b.focus({ preventScroll: true }); } };
      const toggle = (id) => { if (ui.fold.has(id)) ui.fold.delete(id); else ui.fold.add(id); saveFold(); redraw(id); };
      stage.addEventListener('click', (e) => { const b = e.target.closest('[data-fold]'); if (b) toggle(b.dataset.fold); });
      stage.addEventListener('keydown', (e) => { const b = e.target.closest('[data-fold]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(b.dataset.fold); } });
      allBtn.onclick = () => { if (ui.fold.size) ui.fold.clear(); else branches().forEach((b) => { if (b.cards.length) ui.fold.add(b.p.id); }); saveFold(); redraw(); };
      const ro = new ResizeObserver(() => { if (Math.abs(stage.clientWidth - lastW) > 40 || Math.abs(stage.clientHeight - lastH) > 40) { draw(false); center(); } });
      draw(!ui.seen); center(); ui.seen = true; ro.observe(stage);
      return () => ro.disconnect();
    },
  };
})(window.App);
