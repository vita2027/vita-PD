/* 가짜 Figma: 만든 스크립트를 그대로 실행해 보고, 그린 결과를 HTML 로 바꿔 앱 사진과 비교한다 (verify.py 가 쓴다).
   진짜 Figma 가 거절하는 실수(읽지 않은 글꼴, 0 크기, 없는 속성)는 여기서도 오류로 낸다. */
(() => {
  const log = (window.MOCK = { prints: [], notes: [] }); const fonts = new Set(); let seq = 0; const imgs = {}; const byId = new Map();
  window.print = (t) => log.prints.push(t);
  const css = document.createElement('canvas').getContext('2d'); const W = { Regular: 400, Medium: 500, SemiBold: 600, Bold: 700, ExtraBold: 800 };
  const fam = (f) => (/Mono|Menlo/.test(f.family) ? 'Menlo, monospace' : 'Pretendard');
  const bad = (m) => { throw new Error(m); };
  class Node {
    constructor(type) {
      this.id = `${++seq}:1`; this.type = type; this.name = type; this.parent = null; this.x = 0; this.y = 0; this._w = 100; this._h = 100; this.opacity = 1; this.effects = []; this.hyperlink = null;
      this.fills = type === 'FRAME' ? [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }] : []; this.strokes = []; this.strokeWeight = 1; this.strokeAlign = 'INSIDE'; this.cornerRadius = 0; this._side = null; this._rad = null;
      if (type === 'TEXT') { this._t = ''; this.fontName = { family: 'Inter', style: 'Regular' }; this.fontSize = 12; this.lineHeight = { unit: 'AUTO' }; this.letterSpacing = { unit: 'PERCENT', value: 0 }; this.textDecoration = 'NONE'; this.textAlignHorizontal = 'LEFT'; this.textAutoResize = 'WIDTH_AND_HEIGHT'; } else this.children = [];
      if (type === 'FRAME') this.clipsContent = true; if (type === 'PAGE') { this.backgrounds = []; this.loaded = false; }
      byId.set(this.id, this); Object.seal(this);
    }
    loadAsync() { this.loaded = true; return Promise.resolve(); }
    get characters() { return this._t; }
    set characters(v) { if (!fonts.has(`${this.fontName.family}/${this.fontName.style}`)) bad(`읽지 않은 글꼴: ${this.fontName.family} ${this.fontName.style}`); this._t = v; }
    lines() { return this._t.split(/[\n\u2028]/); }
    font() { return `${W[this.fontName.style] || 400} ${this.fontSize}px ${fam(this.fontName)}`; }
    get width() { if (this.type !== 'TEXT' || this.textAutoResize !== 'WIDTH_AND_HEIGHT') return this._w; css.font = this.font(); css.letterSpacing = `${this.letterSpacing.unit === 'PIXELS' ? this.letterSpacing.value : 0}px`; return Math.max(...this.lines().map((l) => css.measureText(l).width)); }
    get height() { if (this.type !== 'TEXT') return this._h; const n = this.textAutoResize === 'HEIGHT' ? this.lines().reduce((s, l) => { css.font = this.font(); return s + Math.max(1, Math.ceil(css.measureText(l).width / this._w)); }, 0) : this.lines().length; return n * this.lineHeight.value; }
    resize(w, h) { if (!(w >= .01 && h >= .01)) bad(`크기가 0: ${w}×${h} (${this.name})`); this._w = w; this._h = h; }
    resizeWithoutConstraints(w, h) { this.resize(w, h); }
    appendChild(n) { if (this.type === 'RECTANGLE') bad('사각형에는 담을 수 없다'); if (n.parent) n.parent.children.splice(n.parent.children.indexOf(n), 1); n.parent = this; this.children.push(n); }
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; }
    clone() { const c = new Node(this.type); for (const k of Object.keys(this)) if (!['id', 'parent', 'children', 'type'].includes(k)) c[k] = this[k]; if (this.children) for (const k of this.children) c.appendChild(k.clone()); return c; }
  }
  const side = (i) => ({ get() { return this._side ? this._side[i] : this.strokeWeight; }, set(v) { this._side = (this._side || [0, 0, 0, 0]).slice(); this._side[i] = v; } });
  const corner = (i) => ({ get() { return this._rad ? this._rad[i] : this.cornerRadius; }, set(v) { this._rad = (this._rad || [0, 0, 0, 0]).slice(); this._rad[i] = v; } });
  ['strokeTopWeight', 'strokeRightWeight', 'strokeBottomWeight', 'strokeLeftWeight'].forEach((k, i) => Object.defineProperty(Node.prototype, k, side(i)));
  ['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'].forEach((k, i) => Object.defineProperty(Node.prototype, k, corner(i)));
  const root = new Node('DOCUMENT'); const old = new Node('PAGE'); old.name = 'vita 화면'; old.appendChild(new Node('FRAME')); const hand = new Node('PAGE'); hand.name = '손으로 그린 페이지'; hand.appendChild(new Node('FRAME')); root.appendChild(hand); root.appendChild(old); log.root = root;
  const cols = []; const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  window.figma = Object.freeze({
    root, createPage: () => bad('Starter 플랜은 페이지 3개까지'), createFrame: () => new Node('FRAME'), createRectangle: () => new Node('RECTANGLE'), createText: () => new Node('TEXT'), createSection: () => new Node('SECTION'),
    createNodeFromSvg(s) { const d = new DOMParser().parseFromString(s, 'image/svg+xml'); if (d.querySelector('parsererror') || /NaN|undefined|context-/.test(s)) bad(`svg 를 읽지 못함: ${s.slice(0, 300)}`); const n = new Node('FRAME'); n.fills = []; n._w = +d.documentElement.getAttribute('width'); n._h = +d.documentElement.getAttribute('height'); if (!(n._w > 0)) bad('svg 크기 0'); const v = new Node('VECTOR'); v.name = s; n.appendChild(v); return n; },
    createImage(b) { const h = `i${Object.keys(imgs).length}`; imgs[h] = URL.createObjectURL(new Blob([b], { type: 'image/png' })); return { hash: h }; }, base64Decode: bytes,
    loadFontAsync: async (f) => { if (!(f.family === 'Pretendard' && W[f.style]) && f.family !== 'SF Mono') bad('없는 글꼴'); fonts.add(`${f.family}/${f.style}`); },
    saveVersionHistoryAsync: async (t) => { log.version = t; }, setCurrentPageAsync: async () => {}, notify: (t) => log.notes.push(t), viewport: { scrollAndZoomIntoView() {} },
    variables: { getLocalVariableCollectionsAsync: async () => cols, createVariableCollection: (name) => { const c = { name, id: 'c', modes: [{ modeId: 'm' }], remove() {} }; cols.push(c); return c; }, createVariable: (name) => ({ name, setValueForMode() {} }), setBoundVariableForPaint: (p, k, v) => Object.assign({}, p, { opacity: 1, boundVariables: { [k]: v.name } }) }, // 실제 Figma 처럼 투명도를 잃는다
  });
  /* 그린 것을 HTML 로 */
  const rgba = (p) => `rgba(${[p.color.r, p.color.g, p.color.b].map((v) => Math.round(v * 255))},${(p.color.a ?? 1) * (p.opacity ?? 1)})`;
  const fill = (f, w, h) => { if (!f) return ''; if (f.type === 'SOLID') return `background:${rgba(f)};`; if (f.type === 'IMAGE') return `background:url(${imgs[f.imageHash]}) center/contain no-repeat;`; const [a, b] = f.gradientTransform[0]; const t = Math.atan2(a / w, -b / h); return `background:linear-gradient(${t}rad,${f.gradientStops.map((s) => `${rgba(s)} ${s.position * 100}%`).join(',')});`; };
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = (n, top) => {
    const pos = `position:absolute;box-sizing:border-box;left:${top ? 0 : n.x}px;top:${top ? 0 : n.y}px;opacity:${n.opacity};`;
    if (n.type === 'VECTOR') return n.name.replace('<svg ', '<svg style="position:absolute;left:0;top:0;overflow:hidden" ');
    if (n.type === 'TEXT') return `<div style="${pos}font:${n.font()};line-height:${n.lineHeight.value}px;letter-spacing:${n.letterSpacing.unit === 'PIXELS' ? n.letterSpacing.value : 0}px;color:${rgba(n.fills[0])};white-space:pre;text-align:${n.textAlignHorizontal.toLowerCase()};width:${n.width + 1}px;${n.textDecoration === 'NONE' ? '' : `text-decoration:${n.textDecoration === 'UNDERLINE' ? 'underline' : 'line-through'};`}">${n.lines().map(esc).join('\n')}</div>`;
    const w = n._w, h = n._h; const sh = n.effects.map((e) => `${e.offset.x}px ${e.offset.y}px ${e.radius}px ${rgba(e)}`); const solid = n.fills.length > 0;
    const rad = (n._rad || [n.cornerRadius, n.cornerRadius, n.cornerRadius, n.cornerRadius]).map((r) => `${r}px`).join(' '); const sw = n.strokes.length ? n._side || Array(4).fill(n.strokeWeight) : null;
    const line = sw ? `<div style="position:absolute;inset:0;box-sizing:border-box;border-radius:${rad};border-style:solid;border-color:${rgba(n.strokes[0])};border-width:${sw.map((v) => `${v}px`).join(' ')};pointer-events:none"></div>` : '';
    return `<div style="${pos}width:${w}px;height:${h}px;border-radius:${rad};${fill(n.fills[0], w, h)}${sh.length ? (solid ? `box-shadow:${sh.join(',')};` : `filter:${sh.map((s) => `drop-shadow(${s})`).join(' ')};`) : ''}${n.clipsContent ? 'overflow:hidden;' : ''}">${line}${n.children.map((c) => html(c)).join('')}</div>`;
  };
  log.run = async (src) => { const A = Object.getPrototypeOf(async function () {}).constructor; await new A(src)(); const p = root.children.find((c) => c.name === 'vita 화면'); log.page = p; log.screens = {}; for (const s of p.children) for (const n of s.children) if (n.type === 'FRAME' && /^[A-Z]\d\d /.test(n.name)) log.screens[n.name.slice(0, 3)] = n; return { prints: log.prints, notes: log.notes, ids: Object.keys(log.screens), pages: root.children.map((c) => [c.name, c.children.length]) }; };
  log.show = (id) => { const n = log.screens[id]; document.body.style.cssText = 'margin:0;background:#fff;-webkit-font-smoothing:antialiased'; document.body.innerHTML = html(n, true); return [n._w, n._h]; };
  log.board = () => { const s = .08; document.body.style.cssText = 'margin:0;background:#e8e8ec'; const all = log.page.children; const y0 = Math.min(...all.map((n) => n.y)); const w = Math.max(...all.map((n) => n.x + n._w)); const h = Math.max(...all.map((n) => n.y + n._h)) - y0; document.body.innerHTML = `<div style="position:absolute;transform-origin:0 0;transform:scale(${s}) translateY(${-y0}px)">${all.map((n) => html(n)).join('')}</div>`; return [w * s, h * s]; };
  // 두 사진을 8×8 칸의 평균으로 비교한다 (글자 가장자리의 작은 차이는 넘긴다)
  log.diff = async (a, b) => {
    const pix = async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
    const [A, B] = [await pix(a), await pix(b)]; const w = Math.min(A.width, B.width), h = Math.min(A.height, B.height), q = 8; const spots = []; let n = 0;
    for (let y = 0; y < h; y += q) for (let x = 0; x < w; x += q) { let s = [0, 0, 0], k = 0; for (let j = y; j < Math.min(h, y + q); j++) for (let i = x; i < Math.min(w, x + q); i++) { for (let c = 0; c < 3; c++) s[c] += A.data[(j * A.width + i) * 4 + c] - B.data[(j * B.width + i) * 4 + c]; k++; } n++; const d = Math.max(...s.map((v) => Math.abs(v / k))); if (d > 24) spots.push([x, y, Math.round(d)]); }
    return { size: A.width === B.width && A.height === B.height, rate: spots.length / n, spots: spots.sort((p, r) => r[2] - p[2]).slice(0, 4) };
  };
})();
