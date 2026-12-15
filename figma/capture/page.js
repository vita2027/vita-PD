/* 캡처할 때 앱 안에서 도는 코드. 앱보다 먼저 실행된다 (capture.py 가 넣는다).
   ① 시계·난수·네트워크·타이머를 고정해 언제 캡처해도 같은 화면이 나오게 한다
   ② 시나리오(scenarios.js)가 쓰는 도구: click, type, ok …
   ③ collect(): 스냅숏에 없는 것(아이콘 모양, 그림, 입력칸의 글)을 모은다 */
(() => {
  /* ---------- ① 환경 고정 ---------- */
  const NOW = new Date('2026-11-28T10:00:00+09:00').getTime(); // 예시 데이터가 만들어진 때. 마감 D-2, 오늘의 질문이 이 날짜에 맞는다
  const RealDate = Date; const t0 = RealDate.now(); const shift = () => NOW + (RealDate.now() - t0);
  window.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(shift()); } static now() { return shift(); } };
  let seed = 7; Math.random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const realTimeout = window.setTimeout.bind(window);
  window.setTimeout = (f, ms, ...a) => (ms === 2600 || ms === 6000 ? 0 : realTimeout(f, ms, ...a)); // 알림이 사라지지 않게
  const CAP = (window.CAP = { list: [], net: null });
  window.fetch = async (url) => { const r = CAP.net && CAP.net(String(url)); if (!r) throw new TypeError('offline'); return r; }; // 바깥으로 나가는 요청은 없다
  CAP.res = (status, body = {}, headers = {}) => new Response(JSON.stringify(body), { status, headers });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => (CAP.noCopy ? Promise.reject(new Error('no')) : Promise.resolve()) } });
  window.print = () => {};

  /* ---------- ② 시나리오 도구 ---------- */
  const wait = (CAP.wait = (ms = 60) => new Promise((r) => realTimeout(r, ms)));
  const seen = (e) => !!e && e.getClientRects().length > 0;
  const find = (sel, text) => { const l = [...document.querySelectorAll(sel)].filter((e) => text == null || e.textContent.replace(/\s+/g, ' ').includes(text)); return l.find(seen) || l[0]; };
  const need = (sel, text) => { const e = typeof sel === 'string' ? find(sel, text) : sel; if (!e) throw new Error(`찾지 못했어요: ${sel}${text ? ` 「${text}」` : ''}`); return e; };
  const T = (CAP.T = {
    wait, $: need,
    async click(sel, text) { need(sel, text).click(); await wait(); },
    async type(sel, v) { const e = need(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); await wait(20); },
    async ok() { need('#modal-root [data-m=ok]').click(); await wait(80); },
    async menu(sel = '#screen') { need(`${sel} [aria-haspopup]`).click(); await wait(); },
    async hover(sel, text) { need(sel, text).dispatchEvent(new PointerEvent('pointerover', { bubbles: true })); await wait(30); },
    async go(hash) { App.navigate(hash); await wait(120); },
    async until(sel, text, ms = 6000) { const end = performance.now() + ms; while (performance.now() < end) { const e = find(sel, text); if (seen(e)) return e; await wait(40); } throw new Error(`나타나지 않았어요: ${sel}${text ? ` 「${text}」` : ''}`); },
    hang: () => new Promise(() => {}), // 끝나지 않는 일 (「하는 중」 화면)
  });

  const id = new URLSearchParams(location.search).get('cap'); let sc = null;
  CAP.add = (s) => CAP.list.push(s);
  const NEW = { id: 'u1', email: 'minseo@example.com', name: '이민서', salt: 'x', hash: 'x', createdAt: '2026-11-28' };
  CAP.boot = () => { // 시나리오를 모두 읽은 뒤
    sc = CAP.list.find((s) => s.id === id); if (!sc) return;
    localStorage.clear(); const as = sc.as || 'demo';
    if (as !== 'demo') localStorage.setItem('rewrite-accounts', JSON.stringify([NEW]));
    if (as !== 'none') localStorage.setItem('rewrite-session', JSON.stringify(as === 'demo' ? 'demo' : 'u1'));
    history.replaceState(null, '', location.pathname + location.search + sc.hash);
    document.addEventListener('DOMContentLoaded', () => { // 앱의 첫 그리기보다 먼저
      App.auth.MIN_PASSWORD = 8; if (as === 'new') App.store.state.user.onboarded = true;
      if (sc.prep) sc.prep(App.store, App); App.store.touch();
    });
  };
  CAP.run = async () => {
    await document.fonts.ready; await wait(150);
    if (sc.run) await sc.run(T, App.store, App);
    if (!sc.focus && document.activeElement) document.activeElement.blur();
    const s = document.createElement('style'); s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.appendChild(s);
    await wait(80);
  };
  // 화면 높이: 모달이 떠 있으면 보이는 만큼, 아니면 내용 끝까지. 안쪽에서 스크롤되는 곳은 grow 로 펼친다
  CAP.height = () => {
    const modal = document.querySelector('#modal-root .modal-body'); const inner = [modal, ...(sc.grow ? document.querySelectorAll(sc.grow) : [])].filter(Boolean);
    const more = Math.max(0, ...inner.map((e) => e.scrollHeight - e.clientHeight));
    return Math.ceil(modal ? innerHeight + more : sc.clip ? innerHeight : Math.max(document.documentElement.scrollHeight, innerHeight + more));
  };
  CAP.settle = async () => { if (sc.after) await sc.after(T); scrollTo(0, 0); await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); await wait(120); };

  /* ---------- ③ 모으기 ---------- */
  const PRES = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-opacity', 'stroke-dasharray', 'opacity'];
  const DEF = { 'fill-opacity': '1', 'stroke-opacity': '1', 'fill-rule': 'nonzero', 'stroke-dasharray': 'none', opacity: '1' };
  const n2 = (x) => String(Math.round(x * 1000) / 1000);
  function svgInner(svg) { // 계산된 색과 선을 그대로 적은 모양들. 글자는 따로 그리므로 뺀다
    const walk = (e) => {
      const tag = e.tagName.toLowerCase(); if (['text', 'title', 'desc', 'style', 'defs'].includes(tag)) return '';
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return '';
      const kids = [...e.children].map(walk).join('');
      if (tag === 'g' || tag === 'a') { const o = cs.opacity !== '1' ? ` opacity="${cs.opacity}"` : ''; const t = e.getAttribute('transform'); return kids ? `<g${t ? ` transform="${t}"` : ''}${o}>${kids}</g>` : ''; }
      const geo = [...e.attributes].filter((a) => ['d', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'transform'].includes(a.name)).map((a) => ` ${a.name}="${a.value}"`).join('');
      const pres = PRES.map((k) => [k, cs.getPropertyValue(k)]).filter(([k, v]) => v !== DEF[k] && !(k.startsWith('stroke') && k !== 'stroke' && cs.stroke === 'none') && !(k === 'stroke-dasharray' && e.hasAttribute('pathLength'))).map(([k, v]) => ` ${k}="${v.replace(/px/g, '').replace(/"/g, '')}"`).join('');
      return cs.fill === 'none' && cs.stroke === 'none' ? '' : `<${tag}${geo}${pres}/>`;
    };
    const body = [...svg.children].map(walk).join('').replace(/rgba?\(([^)]+)\)/g, (m, v) => { const [r, g, b, a] = v.split(/[\s,/]+/).map(Number); return a === 0 ? 'none' : `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`; }).replace(/url\(&?[^)]*#([\w-]+)[^)]*\)/g, 'url(#$1)'); const defs = svg.querySelector('defs');
    return defs && body.includes('url(#') ? `<defs>${defs.innerHTML}</defs>${body}` : body;
  }
  // 회전·뒤집기까지 모두 더한 변환
  function matrixOf(el) { let m = new DOMMatrix(); for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const t = getComputedStyle(e).transform; if (t && t !== 'none') m = new DOMMatrix(t).multiply(m); } return [m.a, m.b, m.c, m.d]; }
  const plain = (m) => Math.abs(m[0] - 1) + Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[3] - 1) < 1e-3;
  function svgText(inner, vb, w, h, m, stretch) { // vb: viewBox, w×h: 변환 전 크기
    const [vx, vy, vw, vh] = vb; const sx = w / vw; const sy = h / vh; const s = Math.min(sx, sy);
    if (plain(m) && Math.abs(sx - sy) < 0.01) return `<svg width="${n2(w)}" height="${n2(h)}" viewBox="${vb.join(' ')}" fill="none" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
    const bw = Math.abs(m[0]) * w + Math.abs(m[2]) * h; const bh = Math.abs(m[1]) * w + Math.abs(m[3]) * h; const X = stretch ? sx : s; const Y = stretch ? sy : s;
    return `<svg width="${n2(bw)}" height="${n2(bh)}" viewBox="0 0 ${n2(bw)} ${n2(bh)}" fill="none" xmlns="http://www.w3.org/2000/svg"><g transform="translate(${n2(bw / 2)} ${n2(bh / 2)}) matrix(${m.map(n2).join(' ')} 0 0) translate(${n2((-vw * X) / 2)} ${n2((-vh * Y) / 2)}) scale(${n2(X)} ${n2(Y)}) translate(${n2(-vx)} ${n2(-vy)})">${inner}</g></svg>`;
  }
  const vbOf = (svg, w, h) => { const v = (svg.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number); return v.length === 4 ? v : [0, 0, parseFloat(svg.getAttribute('width')) || w, parseFloat(svg.getAttribute('height')) || h]; };
  const files = new Map();
  async function svgFile(src) { // <img src=*.svg> 와 배경 그림
    if (!files.has(src)) {
      let text = src.startsWith('data:') ? decodeURIComponent(src.slice(src.indexOf(',') + 1)) : await new Promise((ok, no) => { const x = new XMLHttpRequest(); x.open('GET', src); x.onload = () => ok(x.responseText); x.onerror = no; x.send(); });
      const box = document.createElement('div'); box.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0;overflow:hidden'; box.innerHTML = text.slice(text.indexOf('<svg')); document.body.appendChild(box);
      const svg = box.querySelector('svg'); const w = parseFloat(svg.getAttribute('width')); const h = parseFloat(svg.getAttribute('height'));
      files.set(src, { inner: svgInner(svg), vb: vbOf(svg, w, h), stretch: svg.getAttribute('preserveAspectRatio') === 'none' }); box.remove();
    }
    return files.get(src);
  }
  const zoomOf = (e) => e.currentCSSZoom || 1;

  CAP.collect = async () => {
    const out = []; const put = (el, o) => { const l = el.getAttribute('data-cap'); out.push(o); el.setAttribute('data-cap', (l ? l + ',' : '') + (out.length - 1)); };
    document.querySelectorAll('.sr-only, details:not([open]) > *:not(summary)').forEach((e) => e.setAttribute('data-cap-skip', '')); // 눈에 보이지 않는 것
    for (const svg of document.querySelectorAll('svg')) {
      if (!seen(svg) || svg.parentElement.closest('svg')) continue; const z = zoomOf(svg); const cs = getComputedStyle(svg);
      const w = parseFloat(cs.width) * z; const h = parseFloat(cs.height) * z; const inner = svgInner(svg); if (inner) put(svg, { k: 'svg', s: svgText(inner, vbOf(svg, w, h), w, h, matrixOf(svg)) });
    }
    for (const img of document.images) {
      if (!seen(img)) continue; const src = img.currentSrc || img.src;
      if (/\.svg/.test(src)) { const f = await svgFile(src); put(img, { k: 'svg', s: svgText(f.inner, f.vb, img.offsetWidth, img.offsetHeight, matrixOf(img), f.stretch) }); } else put(img, { k: 'img', src: src.split('/').pop() });
    }
    const bg = async (el, pseudo) => {
      const cs = getComputedStyle(el, pseudo); const m = cs.backgroundImage.match(/url\("(.+?)"\)/); if (!m || cs.display === 'none') return;
      if (pseudo) { put(el, { k: 'img', src: m[1].split('/').pop(), pseudo }); return; }
      const f = await svgFile(m[1]); const r = el.getBoundingClientRect(); const size = parseFloat(cs.backgroundSize) || 16; const right = /right|calc/.test(cs.backgroundPosition) ? parseFloat((cs.backgroundPosition.match(/-\s*(\d+)px|right (\d+)px/) || []).slice(1).find(Boolean) || 10) : null;
      const x = right != null ? r.right - right - size - 1 : r.left + (r.width - size) / 2; put(el, { k: 'bg', s: svgText(f.inner, f.vb, size, size, [1, 0, 0, 1]), b: [x + scrollX, r.top + scrollY + (r.height - size) / 2, size, size] });
    };
    for (const el of document.querySelectorAll('input[type=checkbox]:checked, select')) if (seen(el)) await bg(el);
    for (const el of document.querySelectorAll('.empty')) if (seen(el)) await bg(el, '::before');
    document.querySelectorAll('*').forEach((e) => { if (zoomOf(e) !== 1 && (!e.parentElement || zoomOf(e.parentElement) !== zoomOf(e))) e.setAttribute('data-cap-zoom', zoomOf(e)); });

    /* 입력칸의 글: 같은 모양의 상자에 적어 보고 줄을 잰다 */
    for (const el of document.querySelectorAll('input, textarea, select')) {
      if (!seen(el) || ['checkbox', 'radio', 'hidden'].includes(el.type)) continue; const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
      let text = el.tagName === 'SELECT' ? (el.selectedOptions[0] || {}).text || '' : el.value; let hint = false;
      if (el.type === 'password') text = '•'.repeat(text.length);
      if (el.type === 'date') text = text ? text.split('-').join('. ') + '.' : '연도. 월. 일.';
      if (el.type === 'month') text = text ? `${text.slice(0, 4)}년 ${Number(text.slice(5))}월` : '----년 --월';
      if (!text) { text = el.placeholder || ''; hint = true; } if (!text) { if (!/date|month/.test(el.type)) continue; }
      const one = el.tagName !== 'TEXTAREA'; const d = document.createElement('div'); const px = (k) => parseFloat(cs[k]) || 0;
      const ic = /date|month/.test(el.type) ? 24 : 0; const iw = r.width - px('paddingLeft') - px('paddingRight') - px('borderLeftWidth') - px('borderRightWidth') - ic;
      d.style.cssText = `position:absolute;left:${r.left + scrollX + px('borderLeftWidth') + px('paddingLeft')}px;top:${r.top + scrollY}px;width:${iw}px;white-space:${one ? 'pre' : 'pre-wrap'};word-break:${cs.wordBreak};overflow-wrap:${cs.overflowWrap};font:${cs.font};letter-spacing:${cs.letterSpacing};line-height:${cs.lineHeight};text-align:${cs.textAlign};z-index:-1`;
      d.textContent = text; document.body.appendChild(d); const node = d.firstChild; const lines = []; const g = document.createRange();
      for (let i = 0; i < text.length; i++) { g.setStart(node, i); g.setEnd(node, i + 1); const c = [...g.getClientRects()].pop(); const L = lines[lines.length - 1]; if (text[i] === '\n') { lines.push({ t: '', x: r.left + px('borderLeftWidth') + px('paddingLeft'), r: 0, y: null }); continue; } if (!c) continue; if (!L || (L.y != null && Math.abs(c.top - L.y) > 3)) lines.push({ t: text[i], x: c.left, r: c.right, y: c.top }); else { if (L.y == null) { L.y = c.top; L.x = c.left; } L.t += text[i]; L.r = c.right; } }
      const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.2; d.remove();
      const top = one ? r.top + (r.height - lh) / 2 : r.top + px('borderTopWidth') + px('paddingTop') - el.scrollTop; const maxW = Math.max(0, ...lines.map((l) => l.r - l.x)); const x = Math.min(...lines.map((l) => l.x));
      const fits = one ? lines : lines.slice(0, Math.max(1, Math.floor((r.height - px('paddingTop')) / lh + 0.2)));
      const color = hint ? getComputedStyle(el, '::placeholder').color : cs.color;
      if (text) put(el, { k: 'tx', t: fits.map((l) => l.t.replace(/\s+$/, '')).join('\n'), b: [x + scrollX, top + scrollY, Math.min(maxW, iw), lh * fits.length], lh, cut: one && maxW > iw + 1, color });
      if (ic) put(el, { k: 'bg', s: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" stroke="${cs.color}" stroke-width="2" stroke-linejoin="round"/></svg>`, b: [r.right + scrollX - 14 - 16, r.top + scrollY + (r.height - 16) / 2, 16, 16] });
    }
    return { out, title: document.title, text: document.body.innerText };
  };
})();
