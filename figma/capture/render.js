/* vita: 모든 화면과 상황 (__COUNT__개, __DATE__ 앱 기준)
   Figma 디자인 파일에서 Plugins → Scripter 를 열고, 이 파일을 통째로 붙여 넣은 뒤 ▶ 를 누르세요.
   이 파일은 figma/capture/capture.py 가 만듭니다. 손으로 고치지 마세요. */

// 전에 그린 것을 지우고 이 이름의 페이지에 새로 그린다. 예전 「Rewrite v1」 페이지도 이 페이지로 바뀐다.
const PAGE_NAME = 'vita 화면';
const OLD_PAGES = ['Rewrite v1'];
// true 로 바꾸면 파일의 다른 페이지까지 모두 비운다 (손으로 그린 것도 지워진다).
const CLEAR_EVERY_PAGE = false;
const NEW_COLUMN = ['경험 타임라인']; // 이 구역부터 오른쪽에 새 세로줄로 놓는다
const COLUMN_TOP = -45000, COLUMN_MAX = 100000; // Figma 는 0 에서 너무 먼 곳(약 6만 5천)으로 갈 수 없어, 세로줄의 가운데를 0 근처에 둔다. 줄이 이보다 길어지면 저절로 나눈다

const META = __META__;
const IMAGES = __IMAGES__;
const DATA = __DATA__;

/* ---------- 압축 풀기 ---------- */
function inflate(src, size) {
  const out = new Uint8Array(size); let o = 0, p = 0, buf = 0, cnt = 0;
  const bits = (n) => { while (cnt < n) { buf |= src[p++] << cnt; cnt += 8; } const v = buf & ((1 << n) - 1); buf >>>= n; cnt -= n; return v; };
  const tree = (lens) => { const count = new Uint16Array(16), offs = new Uint16Array(16), sym = new Uint16Array(lens.length); for (const l of lens) count[l]++; count[0] = 0; for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1]; lens.forEach((l, i) => { if (l) sym[offs[l]++] = i; }); return { count, sym }; };
  const read = (t) => { let code = 0, first = 0, index = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.count[l]; if (code - c < first) return t.sym[index + code - first]; index += c; first = (first + c) << 1; code <<= 1; } throw new Error('압축이 깨졌어요. 파일을 통째로 다시 붙여 넣어 주세요.'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  let last = 0;
  while (!last) {
    last = bits(1); const type = bits(2);
    if (type === 0) { buf = 0; cnt = 0; const n = src[p] | (src[p + 1] << 8); p += 4; out.set(src.subarray(p, p + n), o); p += n; o += n; continue; }
    let lt, dt;
    if (type === 1) { const l = []; for (let i = 0; i < 288; i++) l.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8); lt = tree(l); dt = tree(new Array(30).fill(5)); }
    else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4; const cl = new Array(19).fill(0); const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
      for (let i = 0; i < nc; i++) cl[ORD[i]] = bits(3);
      const ct = tree(cl), l = [];
      while (l.length < nl + nd) { const s = read(ct); if (s < 16) l.push(s); else { const v = s === 16 ? l[l.length - 1] : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) l.push(v); } }
      lt = tree(l.slice(0, nl)); dt = tree(l.slice(nl));
    }
    for (;;) { const s = read(lt); if (s < 256) out[o++] = s; else if (s === 256) break; else { let n = LB[s - 257] + bits(LX[s - 257]); const d = read(dt); const from = DB[d] + bits(DX[d]); while (n--) { out[o] = out[o - from]; o++; } } }
  }
  return out;
}
function utf8(b) { let parts = [], a = []; for (let i = 0; i < b.length;) { const c = b[i++]; let u = c; if (c > 239) { u = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); u -= 65536; a.push(55296 + (u >> 10)); u = 56320 + (u & 1023); } else if (c > 223) u = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); else if (c > 191) u = ((c & 31) << 6) | (b[i++] & 63); a.push(u); if (a.length > 4000) { parts.push(String.fromCharCode.apply(null, a)); a = []; } } parts.push(String.fromCharCode.apply(null, a)); return parts.join(''); }

const say = (t) => { try { print(t); } catch (e) { console.log(t); } };
const breathe = () => new Promise((r) => setTimeout(r, 0));

async function main() {
  /* ---------- 1. 준비: 지우기 전에 모두 확인한다 ---------- */
  say('준비하는 중이에요');
  let items = []; try { items = JSON.parse(utf8(inflate(figma.base64Decode(DATA.join('')), META.size))); } catch (e) { /* 아래에서 알린다 */ }
  if (items.length !== META.items) throw new Error('내용이 모자라요. 파일을 통째로 다시 붙여 넣어 주세요.');

  const load = async (family, style) => { try { await figma.loadFontAsync({ family, style }); return { family, style }; } catch (e) { return null; } };
  const FAMILIES = ['Pretendard', 'Pretendard Variable', 'Noto Sans KR', 'Inter']; let family = null;
  for (const f of FAMILIES) if (await load(f, 'Regular')) { family = f; break; }
  if (!family) throw new Error('쓸 수 있는 글꼴이 없어요. Pretendard 를 설치하고 Figma 를 다시 켜 주세요.');
  if (!family.startsWith('Pretendard')) say(`Pretendard 가 없어서 ${family} 로 그려요. 글자 너비가 조금 달라요.`);
  const regular = { family, style: 'Regular' }; const fonts = {};
  for (const [g, names] of Object.entries({ 400: ['Regular'], 500: ['Medium'], 600: ['SemiBold', 'Semi Bold', 'Bold'], 700: ['Bold'], 800: ['ExtraBold', 'Extra Bold', 'Bold'] })) { for (const s of names) if (!fonts[g]) fonts[g] = await load(family, s); if (!fonts[g]) fonts[g] = regular; }
  let mono = null; for (const f of ['SF Mono', 'Menlo', 'Roboto Mono']) if (!mono) mono = await load(f, 'Regular'); if (!mono) mono = regular;

  /* ---------- 2. 그릴 페이지를 정하고 비운다 ---------- */
  const findPage = (name) => figma.root.children.find((p) => p.name === name);
  let page = findPage(PAGE_NAME) || OLD_PAGES.map(findPage).find(Boolean);
  if (!page) {
    try { page = figma.createPage(); } catch (e) { // Starter 플랜은 페이지가 3개까지
      for (const p of figma.root.children) { if (p.loadAsync) await p.loadAsync(); if (!page && (CLEAR_EVERY_PAGE || !p.children.length)) page = p; }
      if (!page) throw new Error(`페이지를 더 만들 수 없어요. 비워도 되는 페이지의 이름을 「${PAGE_NAME}」로 바꾸고 다시 실행해 주세요. 그 페이지의 내용은 지워져요.`);
    }
  }
  try { if (figma.saveVersionHistoryAsync) await figma.saveVersionHistoryAsync('vita 화면을 새로 그리기 전'); } catch (e) { say('버전 기록은 남기지 못했어요. 지운 것은 ⌘Z 로 되돌릴 수 있어요.'); }
  if (page.loadAsync) await page.loadAsync();
  if (figma.setCurrentPageAsync) await figma.setCurrentPageAsync(page); else figma.currentPage = page;
  page.name = PAGE_NAME;
  const wipe = figma.root.children.filter((p) => p === page || CLEAR_EVERY_PAGE || OLD_PAGES.includes(p.name));
  let gone = 0; for (const p of wipe) { if (p.loadAsync) await p.loadAsync(); for (const n of p.children.slice()) { n.remove(); gone++; } }
  say(`「${wipe.map((p) => p.name).join('」, 「')}」 페이지에서 ${gone}개를 지웠어요`);
  page.backgrounds = [{ type: 'SOLID', color: { r: .91, g: .91, b: .92 } }];

  /* ---------- 3. 색 변수 ---------- */
  const rgb = (c) => ({ r: parseInt(c.slice(0, 2), 16) / 255, g: parseInt(c.slice(2, 4), 16) / 255, b: parseInt(c.slice(4, 6), 16) / 255 });
  const alpha = (c) => (c.length > 6 ? parseInt(c.slice(6), 16) / 255 : 1);
  const vars = {};
  try {
    const V = figma.variables; const all = V.getLocalVariableCollectionsAsync ? await V.getLocalVariableCollectionsAsync() : V.getLocalVariableCollections();
    for (const c of all) if (c.name === 'vita 색') c.remove();
    const col = V.createVariableCollection('vita 색');
    for (const [name, hex] of META.tokens) { let v; try { v = V.createVariable(name, col, 'COLOR'); } catch (e) { v = V.createVariable(name, col.id, 'COLOR'); } v.setValueForMode(col.modes[0].modeId, rgb(hex)); if (!vars[hex]) vars[hex] = v; }
  } catch (e) { say('색 변수는 만들지 못해서 색 값으로 그려요'); }
  const paints = {};
  const paint = (c) => { if (paints[c]) return paints[c]; let p = { type: 'SOLID', color: rgb(c), opacity: alpha(c) }; const v = vars[c.slice(0, 6)]; if (v) { try { p = figma.variables.setBoundVariableForPaint(p, 'color', v); } catch (e) { /* 색 값 그대로 */ } } return (paints[c] = p); };
  const gradient = (g, w, h) => { const t = (g.a * Math.PI) / 180, s = Math.sin(t), c = Math.cos(t), L = Math.abs(w * s) + Math.abs(h * c), a = (w * s) / L, b = (-h * c) / L; const u = (w * c) / L, v = (h * s) / L; return { type: 'GRADIENT_LINEAR', gradientStops: g.s.map(([col, position]) => ({ color: Object.assign(rgb(col), { a: alpha(col) }), position })), gradientTransform: [[a, b, .5 - (a + b) / 2], [u, v, .5 - (u + v) / 2]] }; };
  const images = {}; for (const [k, v] of Object.entries(IMAGES)) images[k] = figma.createImage(figma.base64Decode(v.join(''))).hash;

  /* ---------- 4. 레이어 만들기. 같은 모양은 복제한다 ---------- */
  const made = new Map(); const broken = new Set();
  const at = (n, x, y, i) => { const d = shifts.get(i) || 0; n.x = x + d; n.y = y; }; const shifts = new Map();
  function build(i, parent, x, y) {
    const old = made.get(i);
    if (old) { const n = old.clone(); parent.appendChild(n); at(n, x, y, i); return n; }
    const r = items[i]; let n;
    if (r[0] === 'T') {
      const [, w, s, size, g, lh, c, o = {}] = r; n = figma.createText(); n.fontName = o.m ? mono : fonts[g] || (g > 700 ? fonts[800] : fonts[400]); n.fontSize = size; n.lineHeight = { unit: 'PIXELS', value: lh };
      if (o.p) n.letterSpacing = { unit: 'PIXELS', value: o.p }; n.characters = s.replace(/\n/g, '\u2028'); n.fills = [paint(c)];
      if (o.u) n.textDecoration = o.u === 'S' ? 'STRIKETHROUGH' : 'UNDERLINE'; if (o.a) n.textAlignHorizontal = o.a === 'C' ? 'CENTER' : 'RIGHT';
      n.textAutoResize = 'WIDTH_AND_HEIGHT'; if (o.a) shifts.set(i, (w - n.width) * (o.a === 'C' ? .5 : 1)); if (o.o) n.opacity = o.o;
    } else if (r[0] === 'S') { n = figma.createNodeFromSvg(items[r[4]][1]); n.name = r[3]; if (r[5] && r[5].o) n.opacity = r[5].o; }
    else if (r[0] === 'I') { n = figma.createRectangle(); n.name = r[3]; n.resize(r[1], r[2]); n.fills = [{ type: 'IMAGE', scaleMode: 'FIT', imageHash: images[r[4]] }]; if (r[5] && r[5].o) n.opacity = r[5].o; }
    else {
      const [, w, h, name, f, kids, o = {}] = r; n = kids.length || o.c ? figma.createFrame() : figma.createRectangle(); n.name = name; n.resize(Math.max(w, .01), Math.max(h, .01));
      n.fills = !f ? [] : Array.isArray(f) ? [paint(f[0])] : [gradient(f, w, h)]; if (n.type === 'FRAME') n.clipsContent = !!o.c;
      if (o.r) { if (Array.isArray(o.r)) { [n.topLeftRadius, n.topRightRadius, n.bottomRightRadius, n.bottomLeftRadius] = o.r; } else n.cornerRadius = o.r; }
      if (o.b) { n.strokes = [paint(o.b[0])]; n.strokeAlign = 'INSIDE'; if (new Set(o.b.slice(1)).size === 1) n.strokeWeight = o.b[1]; else [n.strokeTopWeight, n.strokeRightWeight, n.strokeBottomWeight, n.strokeLeftWeight] = o.b.slice(1); }
      if (o.e) n.effects = o.e.map(([c, a, b, radius]) => ({ type: 'DROP_SHADOW', color: Object.assign(rgb(c), { a: alpha(c) }), offset: { x: a, y: b }, radius, spread: 0, visible: true, blendMode: 'NORMAL' }));
      if (o.o) n.opacity = o.o;
      for (let k = 0; k < kids.length; k += 3) { try { build(kids[k], n, kids[k + 1], kids[k + 2]); } catch (e) { broken.add(String(e && e.message || e)); } }
    }
    parent.appendChild(n); at(n, x, y, i); made.set(i, n); return n;
  }

  /* ---------- 5. 그룹마다 한 구역, 화면마다 번호 · 이름 · 설명 ---------- */
  const write = (parent, s, x, y, size, g, c, w) => { const t = figma.createText(); t.fontName = fonts[g]; t.fontSize = size; t.lineHeight = { unit: 'PIXELS', value: Math.round(size * 1.5) }; t.characters = s; t.fills = [paint(c)]; if (w) { t.textAutoResize = 'HEIGHT'; t.resize(w, t.height); } parent.appendChild(t); t.x = x; t.y = y; return t; };
  const PAD = 160, GAP = 160; const cover = figma.createFrame(); cover.name = '표지'; cover.fills = [paint('ffffff')]; cover.cornerRadius = 24; page.appendChild(cover);
  write(cover, 'vita 모든 화면', 120, 100, 96, 700, '000000'); write(cover, `화면 ${META.count}개 · ${META.date} 앱 기준 · 그룹 이름을 누르면 그 구역으로 가요`, 120, 260, 36, 400, '525252');
  const bad = []; let top = COLUMN_TOP, left = 0, right = 0; const sections = []; let done = 0;
  for (const g of META.groups) {
    let sec; try { sec = figma.createSection(); } catch (e) { sec = figma.createFrame(); sec.clipsContent = false; } sec.name = g.name; page.appendChild(sec); sec.fills = [paint('f5f5f5')];
    write(sec, g.name, PAD, PAD, 120, 700, '000000'); let y = PAD + 260, wide = 0; const W = Math.max(...g.screens.map((s) => s.w)); const cols = W < 600 ? 10 : 5;
    for (let r = 0; r < g.screens.length; r += cols) {
      const row = g.screens.slice(r, r + cols); let head = 0;
      const notes = row.map((s, c) => { const x = PAD + c * (W + GAP); const small = W < 600; const a = write(sec, `${s.id}  ${s.title}`, x, y, small ? 22 : 44, 700, '000000', W); let end = a.y + a.height + 8; if (s.note) { const b = write(sec, s.note, x, end, small ? 16 : 28, 400, '262626', W); end += b.height + 4; } const d = write(sec, s.where, x, end, small ? 14 : 22, 400, '707070', W); head = Math.max(head, d.y + d.height - y); return x; });
      let tall = 0;
      for (let c = 0; c < row.length; c++) {
        const s = row[c];
        try { const n = build(s.i, sec, notes[c], y + head + 32); n.name = `${s.id} ${s.title}`; } catch (e) { bad.push(`${s.id} ${s.title}: ${e && e.message || e}`); }
        tall = Math.max(tall, s.h); if (++done % 5 === 0) await breathe();
      }
      wide = Math.max(wide, PAD + row.length * (W + GAP)); y += head + 32 + tall + GAP;
    }
    const w = Math.max(wide, 2400); if (sec.resizeWithoutConstraints) sec.resizeWithoutConstraints(w, y); else sec.resize(w, y);
    if (top > COLUMN_TOP && (NEW_COLUMN.includes(g.name) || top + y > COLUMN_TOP + COLUMN_MAX)) { left = right + 1200; top = COLUMN_TOP; }
    sec.x = left; sec.y = top; top += y + 400; right = Math.max(right, left + w); sections.push(sec); say(`${done}/${META.count}  ${g.name}`); await breathe();
  }
  let cy = 400; META.groups.forEach((g, i) => { const t = write(cover, `${g.name}   ${g.screens.length}`, 120 + (i % 3) * 760, cy, 44, 600, '262626'); try { t.hyperlink = { type: 'NODE', value: sections[i].id }; } catch (e) { /* 링크 없이 */ } if (i % 3 === 2) cy += 100; });
  cover.resize(2400, cy + 220); cover.x = 0; cover.y = COLUMN_TOP - cy - 220 - 400;
  figma.viewport.scrollAndZoomIntoView([cover]);
  say(`다 그렸어요. 화면 ${done - bad.length}개, 레이어 ${META.layers}개${bad.length ? `\n그리지 못한 화면:\n${bad.join('\n')}` : ''}${broken.size ? `\n빠진 레이어가 있어요:\n${[...broken].join('\n')}` : ''}`);
  figma.notify(bad.length ? `화면 ${bad.length}개를 그리지 못했어요` : `화면 ${done}개를 모두 그렸어요`);
}
await main();
