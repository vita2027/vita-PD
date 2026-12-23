/* AI 채팅: 왼쪽은 프로젝트별 대화방, 가운데는 대화, 오른쪽은 그 프로젝트의 경험 카드 (고른 카드는 펼쳐지고, AI 가 바꾼 카드와 칸이 움직여 보인다).
   #/chat (최근 대화방, 모바일은 목록) · #/chat/<대화방id> · #/chat/new?project=&card=&kw=&text= (card: 오른쪽에서 펼쳐 둘 카드) */
(function (App) {
  const S = App.store; const C = App.chat; const esc = App.ui.esc; const I = App.icon;
  const SHOW = 5; // 프로젝트마다 먼저 보여 줄 채팅 수

  /* ---------------- 화면 상태 (계정마다 따로) ---------------- */
  // typing: chatId → 답을 만드는 중 · fresh: chatId → 방금 카드를 바꾼 답의 id (바뀐 글자를 보여 준다) · played: 답 id → 움직임을 이미 보여 줬는가 · panel: 좁은 화면에서 카드를 펼쳤는가 · drafts: 쓰던 글 · keep: 다시 그릴 때 지킬 스크롤
  let ui = null; let view = null; // view: 지금 열려 있는 화면 { chatId, draw, drawTree }
  const foldKey = (id) => `rewrite-chat-fold:${id}`;
  function U() {
    const id = (App.auth.current() || {}).id || '';
    if (ui && ui.id === id) return ui;
    let fold = {}; try { fold = JSON.parse(localStorage.getItem(foldKey(id)) || '{}'); } catch (e) { /* ignore */ }
    ui = { id, fold, more: {}, typing: {}, fresh: {}, played: {}, panel: false, drafts: {}, treeTop: 0, keep: null };
    return ui;
  }
  // 목록과 경험 카드의 너비 (모든 계정 같은 화면 설정). dir: 오른쪽으로 끌 때 넓어지면 1, 좁아지면 -1
  const GRIP = {
    tree: { key: 'rewrite-chat-tree-w', min: 200, max: 480, prop: '--tree-w', el: '.chat-tree', dir: 1, label: '대화방 목록 너비' },
    card: { key: 'rewrite-chat-card-w', min: 300, max: 640, prop: '--card-w', el: '.chat-card', dir: -1, label: '경험 카드 너비' },
  };
  const savedW = (g) => { const n = Number(localStorage.getItem(g.key)); return n >= g.min && n <= g.max ? n : 0; };
  const gripHTML = (k) => `<div class="chat-resize is-${k}" data-grip="${k}" role="separator" aria-orientation="vertical" aria-label="${GRIP[k].label}" aria-valuemin="${GRIP[k].min}" aria-valuemax="${GRIP[k].max}" tabindex="0" title="끌어서 너비를 바꿔요. 두 번 누르면 처음 너비로 돌아가요"></div>`;
  const saveFold = () => { try { localStorage.setItem(foldKey(U().id), JSON.stringify(U().fold)); } catch (e) { /* ignore */ } };
  const refresh = (chatId, opts) => { if (!view) return; if (view.chatId === chatId) view.draw(opts); view.drawTree(); };

  const isMobile = () => window.matchMedia('(max-width: 900px)').matches;
  const motionOK = () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.2,.7,.2,1)';
  // FLIP: first 는 다시 그리기 전 자리. 같은 카드는 옛 자리에서 미끄러지고, 펼친 카드(opened)는 옛 타일 크기에서 넓어지며, 새로 생긴 카드는 살짝 커지며 나타난다
  function flip(el, first, opened) {
    el.querySelectorAll('[data-flip]').forEach((n) => {
      const a = first.get(n.dataset.flip); const b = n.getBoundingClientRect();
      if (!a) { if (first.size || n.classList.contains('is-new')) n.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 280, delay: 80, easing: EASE, fill: 'backwards' }); return; }
      const dx = a.left - b.left; const dy = a.top - b.top;
      if (n.dataset.flip === opened && n.classList.contains('cc-detail')) {
        n.animate([{ transform: `translate(${dx}px, ${dy}px)`, clipPath: `inset(0 0 ${Math.max(0, b.height - a.height)}px 0 round 16px)` }, { transform: 'none', clipPath: 'inset(0 0 0 0 round 16px)' }], { duration: 340, easing: EASE });
        n.querySelectorAll('.chat-f, .chat-card-foot').forEach((f, i) => f.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: 140 + i * 45, easing: EASE, fill: 'backwards' }));
      } else if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 360, easing: EASE });
    });
  }
  const hasRepos = (p) => !!(p && p.repos.length);

  /* ---------------- 왼쪽: 프로젝트 › 채팅 ---------------- */
  const menu = (label, items, size = 18) => `<div class="menu"><button type="button" class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)}">${I('more', size)}</button><div class="menu-list">${items}</div></div>`;
  const act = (name, id, icon, text, danger) => `<button type="button" data-do="${name}" data-id="${id}" ${danger ? 'class="is-danger"' : ''}>${I(icon, 16)}${text}</button>`;
  const chatMenu = (c) => menu(`「${S.chatTitle(c)}」 대화방 메뉴`, `${act('rename', c.id, 'edit', '이름 바꾸기')}<hr>${act('del-chat', c.id, 'trash', '삭제하기', true)}`);
  const projectMenu = (p) => menu(`「${p.title}」 프로젝트 메뉴`, `<a href="#/vault/p/${p.id}">${I('folder', 16)}프로젝트 열기</a>${act('put-project', p.id, 'archive', '보관함으로 옮기기')}<hr>${act('del-project', p.id, 'trash', '삭제하기', true)}`);

  function treeHTML(cur) {
    const u = U(); const list = S.projects();
    const tag = !cur.isNew && !cur.chat ? 'h1' : 'p'; // 대화방을 열면 그 방의 제목이 h1
    return `<${tag} class="chat-tree-title">AI 채팅</${tag}><div class="chat-tree-head">${list.length ? `<button type="button" class="btn btn-primary" data-do="new-chat">${I('plus', 16)}새 채팅</button><button type="button" class="btn" data-do="new-project">새 프로젝트</button>` : `<button type="button" class="btn btn-primary" data-do="new-project">${I('plus', 16)}새 프로젝트</button>`}</div>
      <nav class="chat-tree-list" aria-label="프로젝트별 채팅" data-tree>${list.map((p) => {
        const chats = S.chatsOf(p.id); const closed = !!u.fold[p.id]; const isNew = cur.isNew && cur.projectId === p.id;
        const shown = u.more[p.id] || (cur.chatId && chats.findIndex((c) => c.id === cur.chatId) >= SHOW) ? chats : chats.slice(0, SHOW);
        return `<div class="chat-proj">
          <div class="chat-proj-row">
            <button type="button" class="chat-proj-btn" data-do="fold" data-id="${p.id}" aria-expanded="${!closed}">${I(closed ? 'chevron-right' : 'chevron-down', 16)}<span class="chat-proj-name">${esc(p.title)}</span>${hasRepos(p) ? `<span class="chat-proj-gh" title="레포 연결됨">${I('github', 14)}<span class="sr-only">레포 연결됨</span></span>` : ''}</button>
            <div class="chat-row-acts"><button type="button" class="icon-btn" data-do="new-chat" data-id="${p.id}" aria-label="「${esc(p.title)}」에서 새 채팅">${I('plus')}</button>${projectMenu(p)}</div>
          </div>
          ${closed ? '' : `<div class="chat-rows">${isNew ? `<div class="chat-row is-on"><span class="chat-row-link" aria-current="page"><span class="chat-row-title">새 채팅</span></span></div>` : ''}${shown.map((c) => `<div class="chat-row ${c.id === cur.chatId ? 'is-on' : ''}"><a class="chat-row-link" href="#/chat/${c.id}" ${c.id === cur.chatId ? 'aria-current="page"' : ''}><span class="chat-row-title" title="${esc(S.chatTitle(c))}">${esc(S.chatTitle(c))}</span></a><div class="chat-row-acts">${chatMenu(c)}</div></div>`).join('')}
            ${!chats.length && !isNew ? '<p class="chat-none">아직 대화방이 없어요</p>' : ''}
            ${chats.length > shown.length ? `<button type="button" class="chat-more" data-do="more" data-id="${p.id}">${chats.length - shown.length}개 더 보기</button>` : ''}</div>`}
        </div>`;
      }).join('') || '<p class="chat-none is-top">아직 프로젝트가 없어요</p>'}</nav>`;
  }

  /* ---------------- 오른쪽: 이 프로젝트의 경험 카드 ---------------- */
  // 카드 목록은 늘 그 순서 그대로다. 고른 카드는 제자리에서 펼쳐지고, 머리를 다시 누르면 접힌다.
  // AI 가 카드를 바꾸면 그 카드가 펼쳐지고, 바뀐 칸에 연한 주황이 깔렸다가 걷힌다. 움직임은 바뀐 직후 한 번만
  const BLANK = '없음';
  const cardsIn = (pid) => S.state.experiences.filter((e) => e.projectId === pid).reverse(); // 새 카드가 위로. 고칠 때마다 순서가 바뀌지 않는다
  // 방금 바뀐 글자: 덧붙인 것은 주황 강조, 바꾼 것은 취소선 → 주황 강조, 지운 것은 취소선
  function diffHTML(old, now, show) {
    if (!show || old === now) return esc(now);
    if (!old) return `<mark class="mark is-in">${esc(now)}</mark>`;
    if (now && now.startsWith(old)) return `${esc(old)}<mark class="mark is-in">${esc(now.slice(old.length))}</mark>`;
    return `<del>${esc(old)}</del>${now ? ` <ins class="is-in">${esc(now)}</ins>` : ''}`;
  }
  // 방금 온 답이 바꾼 카드들 → Map(카드 id → 바뀌기 전 모습. 새로 만든 카드는 null). 그 뒤에 사용자가 고친 칸은 빼고 보여 준다
  function freshOf(chat) {
    const out = new Map(); const m = chat && chat.msgs.find((x) => x.id === U().fresh[chat.id]); if (!m) return out;
    m.toolCalls.forEach((x) => {
      const e = S.get(x.cardId); if (!e) return; if (!x.before) { out.set(e.id, null); return; }
      const b = { title: e.title, ...e.star, keywords: e.keywords, resumeLine: e.resumeLine, memo: e.memo, evidence: e.evidence };
      Object.keys(x.before).forEach((k) => { if (C.same(b[k], x.after[k])) b[k] = x.before[k]; }); out.set(e.id, b);
    });
    return out;
  }
  const focusOf = (chat, cur) => { const id = chat ? chat.focus : cur && cur.focus; const e = id && S.get(id); return e && e.projectId === (chat ? chat.projectId : cur.projectId) ? e : null; };
  // 역량: 경험 카드의 알약. 방금 더한 역량은 주황
  const kwsHTML = (list, isNew = () => false) => list.map((k) => `<span class="exp-kw${isNew(k) ? ' is-match' : ''}" data-kw="${esc(k)}"># ${esc(k)}</span>`).join('');
  // 접힌 카드: 색 면(제목 · 역량) 아래에 이력서 한 줄
  function tileHTML(e, isNew) {
    const kws = e.keywords.length ? `<span class="cc-kws">${kwsHTML(e.keywords)}</span>` : '';
    const line = e.resumeLine ? `<span class="cc-tile-line">${esc(e.resumeLine)}</span>` : '';
    return `<li><button type="button" class="cc-tile${App.ui.cardTone(e.keywords)} ${isNew ? 'is-new' : ''}" data-do="see" data-id="${e.id}" data-flip="${e.id}" aria-expanded="false"><span class="cc-face"><span class="cc-tile-title">${esc(e.title)}</span>${kws}</span>${line}</button></li>`;
  }
  const refLines = (ev) => (ev ? ev.prs.map((p) => `PR #${p.number} ${p.title}`).concat(ev.commits.map((c) => `${c.sha} ${c.message}`)) : []);
  function detailHTML(e, before, flash) { // before: 방금 바뀐 카드면 바뀌기 전 모습 (새 카드는 null), 아니면 undefined
    const show = before !== undefined; const b = before || { title: '', keywords: [], resumeLine: '', memo: '', evidence: null };
    const row = (label, html, changed, cls = '') => `<div class="chat-f ${cls} ${changed ? 'is-changed' : ''}"><dt>${label}</dt><dd>${html}</dd></div>`;
    const blank = `<span class="chat-blank">${BLANK}</span>`;
    const text = (old, now) => (now || (show && old) ? `<p>${diffHTML(old, now, show)}</p>${now ? '' : blank}` : blank);
    const ch = (old, now) => show && (old || '') !== (now || '');
    const kwNew = (k) => show && !b.keywords.includes(k);
    const evs = refLines(e.evidence); const evWas = show ? refLines(b.evidence) : evs; const evGone = evWas.filter((x) => !evs.includes(x)); // 근거: PR·커밋 한 줄씩
    const evHTML = evs.map((x) => `<p>${diffHTML(evWas.includes(x) ? x : '', x, show)}</p>`).concat(evGone.map((x) => `<p>${diffHTML(x, '', true)}</p>`)).join('');
    // 고른 카드는 목록의 제자리에서 펼쳐진다. 색 면(제목 · 캐릭터 · 역량) 아래에 STAR. 머리를 다시 누르면 접힌다
    const kwCh = show && e.keywords.some(kwNew);
    return `<li><section class="cc-detail${App.ui.cardTone(e.keywords)} ${flash ? 'is-flash' : ''}" data-flip="${e.id}" aria-labelledby="cc-title">
        <div class="cc-face"><button type="button" class="cc-detail-head" data-do="see" data-id="" aria-expanded="true" aria-label="「${esc(e.title)}」 카드 접기"><span class="chat-card-title" id="cc-title">${diffHTML(b.title, e.title, !!before)}</span><span class="cc-fold">${I('chevron-up', 16)}</span></button>
          ${e.keywords.length ? `<div class="cc-kws ${kwCh ? 'is-changed' : ''}"><span class="sr-only">역량</span>${kwsHTML(e.keywords, kwNew)}</div>` : ''}${App.ui.character(e.keywords, 'cc-char')}</div>
        <dl class="chat-fs">${C.STAGES.map((k) => row(C.LABEL[k], text(b[k] || '', e.star[k]), ch(b[k], e.star[k]), `is-${k}`)).join('')}
          ${e.keywords.length ? '' : row('역량', blank, false)}
          ${row('이력서 한 줄', text(b.resumeLine, e.resumeLine), ch(b.resumeLine, e.resumeLine))}
          ${e.memo || (show && b.memo) ? row('메모', text(b.memo, e.memo), ch(b.memo, e.memo), 'is-memo') : ''}
          ${evHTML ? row('근거', evHTML, !C.same(evs, evWas), 'is-ev') : ''}</dl>
        <div class="chat-card-foot"><a class="btn btn-block" href="#/card/${e.id}">${I('card', 16)}경험 카드 열기</a></div>
      </section></li>`;
  }
  function panelHTML(chat, project, cur) {
    const u = U(); const typing = !!(chat && u.typing[chat.id]); const list = project ? cardsIn(project.id) : [];
    const focus = focusOf(chat, cur); const f = freshOf(chat);
    const flash = !!(focus && f.has(focus.id) && !u.played[u.fresh[chat.id]]); if (flash) u.played[u.fresh[chat.id]] = true;
    const close = `<button type="button" class="icon-btn chat-card-x" data-do="panel" aria-label="경험 카드 닫기">${I('close')}</button>`;
    const st = typing ? '<span class="chat-card-st" role="status"><span class="spinner"></span>담는 중</span>' : '';
    const top = `<div class="chat-card-top"><h2>경험 카드${list.length ? `<span class="cc-n">${list.length}장</span>` : ''}</h2>${st}${close}</div>`;
    if (!list.length) return `${top}<div class="chat-card-body" data-card-scroll><div class="cc-empty"><p>아직 경험 카드가 없어요</p></div></div>`;
    return `${top}<div class="chat-card-body" data-card-scroll><ul class="cc-list">${list.map((e) => (e === focus ? detailHTML(e, f.get(e.id), flash) : tileHTML(e, f.has(e.id)))).join('')}</ul></div>`;
  }

  /* ---------------- 사용자의 말 → AI 답 ---------------- */
  // 화면을 떠나도 답은 대화에 남는다. 그사이 로그아웃하거나 채팅·프로젝트를 지우거나 보관하면 쓰지 않는다
  async function answer(chatId) {
    const u = U(); const tok = (u.typing[chatId] = {}); refresh(chatId, { jump: true });
    const [gh] = await Promise.all([C.look(S.getChat(chatId)), App.ai.think(650)]); // GitHub 를 봐야 하는 말이면 먼저 읽는다
    if (U() !== u || u.typing[chatId] !== tok) return;
    delete u.typing[chatId];
    const c = S.getChat(chatId); const last = c && c.msgs[c.msgs.length - 1];
    if (!c || !S.getProject(c.projectId) || last.who !== 'me') { refresh(chatId); return; }
    const m = S.addMsg(chatId, C.respond(c, gh)); // 카드에 담고, 할 말을 돌려준다
    if (m.toolCalls) u.fresh[chatId] = m.id; else delete u.fresh[chatId];
    S.nameChat(chatId, C.roomName(c)); // 첫 대화가 끝나면 이름을 짓는다
    refresh(chatId);
  }

  /* ---------------- 가운데: 대화 ---------------- */
  const aiHTML = (inner, id) => `<div class="chat-m is-ai" ${id ? `data-m-id="${id}"` : ''}><span class="ai-dot" aria-hidden="true"><img src="assets/vita-mark.svg" alt="" /></span><div class="chat-ai"><span class="sr-only">AI</span>${inner}</div></div>`;
  function msgHTML(chat, m) {
    if (m.who === 'me') return `<div class="chat-m is-me" data-m-id="${m.id}"><div class="chat-b"><span class="sr-only">나</span>${esc(m.text)}</div></div>`;
    return aiHTML(`<p class="chat-t">${esc(m.text)}</p>`, m.id);
  }
  function bodyHTML(chat) {
    return chat.msgs.map((m) => msgHTML(chat, m)).join('') + (U().typing[chat.id] ? aiHTML('<div class="chat-typing" role="status"><span class="sr-only">답을 쓰는 중</span><i></i><i></i><i></i></div>') : '');
  }
  const composer = (ph) => `<div class="chat-foot"><form class="chat-form" data-form><div class="chat-input"><textarea class="textarea" rows="1" data-text placeholder="${ph}" aria-label="메시지"></textarea><button type="submit" class="icon-btn chat-send" aria-label="보내기">${I('send', 20)}</button></div></form></div>`;
  function headHTML(o) {
    return `<header class="chat-head"><a class="icon-btn chat-back" href="#/chat" aria-label="대화방 목록">${I('chevron-left', 22)}</a>
      <div class="chat-head-main">${o.projectId ? App.ui.projChip(o.projectId, { link: true }) : ''}<h1>${esc(o.title)}</h1></div>${o.right || ''}</header>`;
  }
  const panelBtn = () => `<button type="button" class="btn btn-sm chat-head-card" data-do="panel" aria-label="경험 카드 보기">${I('card', 16)}<span>경험 카드</span></button>`;
  function roomHTML(chat) {
    return `${headHTML({ projectId: chat.projectId, title: S.chatTitle(chat), right: `${panelBtn()}${chatMenu(chat)}` })}
      <div class="chat-body" data-body tabindex="0" aria-label="대화"><div class="chat-col" data-col>${bodyHTML(chat)}</div></div>
      <button type="button" class="btn btn-sm chat-jump" data-do="jump" hidden>${I('chevron-down', 16)}새 답변</button>
      <p class="sr-only" role="status" data-live></p>
      ${composer('이야기를 이어서 적어 주세요')}`;
  }
  function newHTML(params, cur) {
    const p = S.getProject(cur.projectId);
    if (!p) {
      const list = S.projects();
      return `${headHTML({ title: '새 채팅' })}<div class="chat-body"><div class="chat-pick"><h2>${list.length ? '어떤 프로젝트 이야기인가요?' : '먼저 프로젝트를 만들어 주세요'}</h2>
        ${list.length ? `<div class="list">${list.map((x) => `<button type="button" class="list-row" data-do="pick" data-id="${x.id}">${I('folder')}<span class="list-row-main"><span class="list-row-title">${esc(x.title)}</span></span>${hasRepos(x) ? `<span class="list-row-actions" title="레포 연결됨">${I('github', 16)}<span class="sr-only">레포 연결됨</span></span>` : ''}</button>`).join('')}</div>` : ''}
        <button type="button" class="btn ${list.length ? '' : 'btn-primary'}" data-do="new-project">${I('plus', 16)}새 프로젝트</button></div></div>`;
    }
    return `${headHTML({ projectId: p.id, title: '새 채팅', right: panelBtn() })}<div class="chat-body" data-body><div class="chat-col" data-col>${guideHTML(p, App.keywords.has(params.kw) ? params.kw : '', focusOf(null, cur))}</div></div>
      ${composer('예: 검색 API가 느려서 고쳤어요')}`;
  }
  // 새 채팅 안내. AI 의 말이 아니라서 대화에 남기지 않는다
  function guideHTML(p, kw, card) {
    if (card) return `<section class="chat-guide"><h2>「${esc(card.title)}」 카드에 담을 이야기를 적어 주세요</h2>${C.opening(card).text ? `<p>${esc(C.opening(card).text)}</p>` : ''}</section>`;
    return `<section class="chat-guide has-char">${App.ui.character([kw], 'chat-guide-char')}<h2>${kw ? `「${esc(kw)}」 역량이 드러난 일을 적어 주세요` : '있었던 일을 적어 주세요'}</h2>${kw ? `<p>${esc(App.keywords.get(kw).desc)}</p>` : ''}</section>`;
  }
  function emptyHTML() {
    return S.projects().length ? '<div class="empty chat-empty"><div class="empty-title">아직 대화방이 없어요</div><button type="button" class="btn btn-primary" data-do="new-chat">새 채팅</button></div>'
      : '<div class="empty chat-empty"><div class="empty-title">첫 프로젝트를 만들어 주세요</div></div>';
  }

  function current(params) {
    const room = params.room || '';
    if (room === 'new') { const card = S.get(params.card); return { isNew: true, focus: card ? card.id : null, projectId: (card && card.projectId) || params.project || '', chatId: '' }; }
    const chat = room ? S.getChat(room) : (isMobile() ? null : S.chats()[0] || null);
    return { chat, chatId: chat ? chat.id : '', projectId: chat ? chat.projectId : '' };
  }

  App.screens.chat = {
    title: 'AI 채팅',
    render(params) {
      const cur = current(params);
      if (cur.projectId && U().fold[cur.projectId]) { delete U().fold[cur.projectId]; saveFold(); } // 연 채팅의 프로젝트는 펼쳐 둔다
      const p = S.getProject(cur.projectId); const has = !!p; // 오른쪽 카드가 있는 화면인가
      const ws = Object.values(GRIP).map((g) => (savedW(g) ? `${g.prop}:${savedW(g)}px` : '')).filter(Boolean).join(';');
      return `<div class="chat-app ${params.room ? 'is-room' : ''} ${has ? 'has-card' : ''} ${has && U().panel && !isMobile() ? 'is-card-open' : ''}" ${ws ? `style="${ws}"` : ''}>${gripHTML('tree')}${has ? gripHTML('card') : ''}<aside class="chat-tree">${treeHTML(cur)}</aside><section class="chat-room">${cur.isNew ? newHTML(params, cur) : cur.chat ? roomHTML(cur.chat) : emptyHTML()}</section>${has ? `<aside class="chat-card" data-panel aria-label="이 프로젝트의 경험 카드">${panelHTML(cur.chat, p, cur)}</aside>` : ''}</div>`;
    },
    mount(root, params) {
      const u = U(); const cur = current(params); const draftKey = cur.chatId || (cur.isNew ? 'new:' + cur.projectId : '');
      const $ = (s) => root.querySelector(s);
      const chatNow = () => cur.chatId && S.getChat(cur.chatId);
      const atEnd = (b) => b.scrollHeight - b.scrollTop - b.clientHeight < 64;
      // 가장 새 말이 보이게. 새 말이 화면보다 길면 그 말의 머리부터
      function toNewest() {
        const b = $('[data-body]'); const last = b && $('[data-col]').lastElementChild; if (!last) return;
        b.scrollTop = last.offsetHeight > b.clientHeight - 48 ? last.offsetTop - 24 : b.scrollHeight;
        const j = $('[data-do=jump]'); if (j) j.hidden = true;
      }
      function drawTree() { const t = $('.chat-tree'); if (!t) return; const y = $('[data-tree]').scrollTop; t.innerHTML = treeHTML(cur); $('[data-tree]').scrollTop = y; }
      // 카드 목록을 다시 그린다. 같은 카드는 있던 자리에서 새 자리로 미끄러지고(FLIP), 고른 카드는 그 자리에서 펼쳐진다
      function drawPanel() {
        const el = $('[data-panel]'); if (!el) return; const sc = $('[data-card-scroll]'); const y = sc ? sc.scrollTop : 0;
        const was = (el.querySelector('.cc-detail') || {}).dataset; const wasId = was ? was.flip : '';
        const first = new Map(); const move = motionOK() && el.offsetParent !== null;
        if (move) el.querySelectorAll('[data-flip]').forEach((n) => first.set(n.dataset.flip, n.getBoundingClientRect()));
        el.innerHTML = panelHTML(chatNow(), S.getProject(cur.projectId), cur);
        const n = $('[data-card-scroll]'); if (!n) return; const d = n.querySelector('.cc-detail');
        n.scrollTop = y; const opened = d && d.dataset.flip !== wasId ? d : null; // 목록은 제자리. 새로 펼친 카드만 보이게 끌어온다
        if (move) flip(el, first, opened ? opened.dataset.flip : '');
        const fl = n.querySelector('.cc-detail.is-flash .chat-f.is-changed') || n.querySelector('.cc-detail.is-flash .is-changed'); const target = fl || (opened && opened.querySelector('.cc-detail-head'));
        const show = (x) => { if (!x.isConnected) return; const r = x.getBoundingClientRect(); const v = n.getBoundingClientRect(); if (r.top < v.top || r.bottom > v.bottom) x.scrollIntoView({ block: x === fl ? 'nearest' : 'start', behavior: move ? 'smooth' : 'auto' }); };
        if (target) { if (move) setTimeout(() => show(target), 380); else show(target); }
        if (n.querySelector('.cc-detail.is-flash')) ping();
      }
      // 좁은 화면에서 카드가 닫혀 있으면 「경험 카드」 버튼이 한 번 울린다
      function ping() { const b = $('.chat-head-card'); if (!b || !b.offsetParent || root.querySelector('.is-card-open') || !motionOK()) return; b.animate([{ boxShadow: '0 0 0 0 var(--primary)' }, { boxShadow: '0 0 0 6px transparent' }], { duration: 700, iterations: 2, easing: 'ease-out' }); }
      // jump: 새 말로 이동. 없으면 끝을 보고 있을 때만 따라간다
      function draw({ jump } = {}) {
        const c = chatNow(); if (!c) return; drawPanel(); const h1 = $('.chat-head h1'); if (h1) h1.textContent = S.chatTitle(c);
        const b = $('[data-body]'); const follow = jump || atEnd(b); const before = $('[data-col]').lastElementChild; const lastId = before && before.dataset.mId;
        const y = b.scrollTop; $('[data-col]').innerHTML = bodyHTML(c); grow($('[data-text]'));
        const m = c.msgs[c.msgs.length - 1];
        if (follow) toNewest(); else { b.scrollTop = y; if (!atEnd(b) && m.id !== lastId) $('[data-do=jump]').hidden = false; }
        if (m.who === 'ai' && m.id !== lastId) $('[data-live]').textContent = m.text;
      }
      function grow(t) { t.style.height = 'auto'; t.style.height = Math.min(140, t.scrollHeight + 2) + 'px'; t.style.overflowY = t.scrollHeight > 140 ? 'auto' : 'hidden'; const s = $('.chat-send'); if (s) { const busy = !!(cur.chatId && u.typing[cur.chatId]); s.disabled = busy || !t.value.trim(); s.setAttribute('aria-label', busy ? '답을 쓰는 중이라 기다려 주세요' : '보내기'); } }
      function fillDraft(focus) { const t = $('[data-text]'); if (!t) return; t.value = u.drafts[draftKey] || ''; grow(t); if (focus) t.focus({ preventScroll: true }); }
      function submit(text) {
        text = String(text || '').trim(); if (!text || (cur.chatId && u.typing[cur.chatId])) return;
        u.drafts[draftKey] = ''; const t = $('[data-text]'); if (t) { t.value = ''; grow(t); }
        if (!cur.isNew) { if (!chatNow()) return; S.addMsg(cur.chatId, { who: 'me', text }); answer(cur.chatId); return; }
        if (!S.getProject(cur.projectId)) return;
        const fc = focusOf(null, cur); const c = S.createChat({ projectId: cur.projectId, focus: fc ? fc.id : null });
        if (fc) { const o = C.opening(fc); S.addMsg(c.id, { who: 'ai', card: fc.id, stage: o.stage, text: o.stage ? `「${fc.title}」 카드를 이어서 채울게요. ${o.text}` : `「${fc.title}」 카드에 더 담고 싶은 일을 적어 주세요.` }); }
        S.addMsg(c.id, { who: 'me', text }); answer(c.id);
        location.replace('#/chat/' + c.id);
      }
      // 지금 보던 자리를 지키며 화면 전체를 다시 그린다
      function rerender() { const b = $('[data-body]'); u.keep = { chatId: cur.chatId, top: b ? b.scrollTop : 0 }; App.rerender(); }
      const startNew = (pid) => App.startChat({ projectId: pid || '', keyword: cur.isNew ? params.kw || '' : '', text: cur.isNew ? params.text || '' : '' });

      const left = (mine) => { if (mine && location.hash !== '#/chat') App.navigate('#/chat'); else rerender(); }; // 보던 방이 없어졌으면 채팅 첫 화면으로
      const DO = {
        'new-chat': (id) => { const l = S.projects(); App.startChat({ projectId: id || (l.length === 1 ? l[0].id : '') }); },
        'new-project': () => App.repoFlow.openNewProject((p) => { if (hasRepos(p) && !(cur.isNew && params.text)) App.navigate(`#/vault/p/${p.id}/github`); else startNew(p.id); }),
        pick: (id) => startNew(id),
        fold: (id) => { if (u.fold[id]) delete u.fold[id]; else u.fold[id] = true; saveFold(); drawTree(); const b = $(`[data-do=fold][data-id="${id}"]`); if (b) b.focus(); },
        more: (id) => { u.more[id] = true; drawTree(); },
        rename: (id) => {
          const c = S.getChat(id); if (!c) return;
          App.ui.renameModal({ title: '이름 바꾸기', label: '대화방 이름', value: c.title, max: 40, onSave(v) { if (!S.getChat(id)) return; S.rename(id, v); rerender(); App.ui.toast('이름을 바꿨어요'); } });
        },
        'del-chat': (id) => {
          const c = S.getChat(id); if (!c) return;
          App.ui.confirmRemove({ title: '대화방을 삭제할까요?', body: `<p>「${esc(S.chatTitle(c))}」 대화가 모두 삭제돼요. 경험 카드는 그대로 남아요.</p>`, onConfirm() { S.removeChat(id); left(id === cur.chatId); App.ui.toast('대화방을 삭제했어요'); } });
        },
        'put-project': (id) => App.ui.archiveProject(S.getProject(id), () => left(id === cur.projectId)),
        'del-project': (id) => App.ui.removeProject(S.getProject(id), () => left(id === cur.projectId)),
        jump: () => toNewest(),
        // 카드
        panel: () => { const on = root.querySelector('.chat-app').classList.toggle('is-card-open'); u.panel = on; const b = $(on ? '.chat-card-x' : '.chat-head-card'); if (b) b.focus(); },
        // 오른쪽에서 카드 펼치기 (id 가 비면 모든 카드)
        see: (id) => {
          if (cur.chatId) S.setFocus(cur.chatId, id || null); else cur.focus = id || null;
          const wasId = (root.querySelector('.cc-detail') || { dataset: {} }).dataset.flip; drawPanel();
          const t = id ? $('.cc-detail-head') : wasId && $(`.cc-tile[data-id="${wasId}"]`); if (t) t.focus({ preventScroll: true });
        },
      };
      const onClick = (ev) => {
        const h = ev.target.closest('.menu > [aria-haspopup]'); // 목록 아래쪽에서는 위로 연다
        if (h) { const list = h.closest('[data-tree]'); if (list) h.parentElement.classList.toggle('menu-up', h.getBoundingClientRect().bottom + h.nextElementSibling.childElementCount * 44 > list.getBoundingClientRect().bottom && h.getBoundingClientRect().top - list.getBoundingClientRect().top > 180); return; }
        const b = ev.target.closest('[data-do]'); if (b && DO[b.dataset.do]) DO[b.dataset.do](b.dataset.id || '', b);
      };
      const onSubmit = (ev) => { if (!ev.target.matches('[data-form]')) return; ev.preventDefault(); submit($('[data-text]').value); };
      const onKey = (ev) => {
        if (ev.key === 'Escape' && root.querySelector('.is-card-open') && ev.target.closest('[data-panel]')) { DO.panel(); return; } if (ev.target.matches('[data-text]') && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); submit(ev.target.value); } };
      const onInput = (ev) => { if (ev.target.matches('[data-text]')) { u.drafts[draftKey] = ev.target.value; grow(ev.target); } };
      const onScroll = (ev) => { if (ev.target.matches && ev.target.matches('[data-body]') && atEnd(ev.target)) { const j = $('[data-do=jump]'); if (j) j.hidden = true; } };
      // 목록 너비 조절
      // 너비 조절: 목록 오른쪽 테두리, 경험 카드 왼쪽 테두리를 끌거나 포커스한 뒤 ←→ (두 번 누르면 처음 너비)
      const app = $('.chat-app');
      const widthOf = (k) => { const el = $(GRIP[k].el); return el ? el.getBoundingClientRect().width : 0; };
      const cardCol = () => app.classList.contains('has-card') && window.innerWidth > 1240; // 경험 카드가 한 단을 차지하는가
      const maxW = (k) => { const g = GRIP[k]; const other = k === 'tree' ? (cardCol() ? widthOf('card') : 0) : widthOf('tree'); return Math.max(g.min, Math.min(g.max, app.clientWidth - other - 360)); }; // 대화는 360px 이상 남긴다
      app.querySelectorAll('[data-grip]').forEach((grip) => {
        const k = grip.dataset.grip; const g = GRIP[k];
        const setW = (w, save) => { w = Math.round(Math.max(g.min, Math.min(maxW(k), w))); app.style.setProperty(g.prop, w + 'px'); grip.setAttribute('aria-valuenow', w); if (save) try { localStorage.setItem(g.key, String(w)); } catch (e) { /* ignore */ } };
        grip.setAttribute('aria-valuenow', Math.round(widthOf(k)));
        grip.onpointerdown = (ev) => {
          if (ev.button !== 0) return; ev.preventDefault(); grip.setPointerCapture(ev.pointerId);
          const x0 = ev.clientX; const w0 = widthOf(k); app.classList.add('is-resizing'); grip.classList.add('is-drag');
          grip.onpointermove = (e) => setW(w0 + (e.clientX - x0) * g.dir, false);
          grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; app.classList.remove('is-resizing'); grip.classList.remove('is-drag'); setW(widthOf(k), true); };
        };
        grip.ondblclick = () => { app.style.removeProperty(g.prop); try { localStorage.removeItem(g.key); } catch (e) { /* ignore */ } grip.setAttribute('aria-valuenow', Math.round(widthOf(k))); };
        // 화살표는 테두리가 움직이는 쪽으로
        grip.onkeydown = (ev) => { const d = { ArrowLeft: -16, ArrowRight: 16 }[ev.key]; if (d) { ev.preventDefault(); setW(widthOf(k) + d * g.dir, true); } else if (ev.key === 'Home' || ev.key === 'End') { ev.preventDefault(); setW(ev.key === 'Home' ? g.min : g.max, true); } };
      });
      const EV = [['click', onClick], ['submit', onSubmit], ['keydown', onKey], ['input', onInput]];
      EV.forEach(([n, f]) => root.addEventListener(n, f)); root.addEventListener('scroll', onScroll, true);

      view = { chatId: cur.chatId, draw, drawTree, rerender: () => rerender() }; const me = view;
      $('[data-tree]').scrollTop = u.treeTop;
      if (u.keep && u.keep.chatId === cur.chatId && cur.chatId) { $('[data-body]').scrollTop = u.keep.top; } else toNewest();
      u.keep = null;
      const on = $('.chat-row.is-on'); if (on) on.scrollIntoView({ block: 'nearest' });
      const open = $('.cc-detail'); const sc = $('[data-card-scroll]'); if (open && sc) sc.scrollTop += open.getBoundingClientRect().top - sc.getBoundingClientRect().top - 8; // 펼쳐 둔 카드부터 보이게
      fillDraft(!isMobile() && !document.querySelector('#modal-root > *'));
      if (cur.isNew && S.getProject(cur.projectId)) {
        if (params.text) submit(params.text);
      } else if (cur.chat) { // 답을 쓰다 새로 고침했거나 로그아웃했던 대화는 이어서 답한다
        const last = cur.chat.msgs[cur.chat.msgs.length - 1]; if (last && last.who === 'me' && !u.typing[cur.chatId]) answer(cur.chatId);
      }
      return () => {
        const tr = $('[data-tree]'); if (tr) u.treeTop = tr.scrollTop;
        if (view === me) view = null;
        EV.forEach(([n, f]) => root.removeEventListener(n, f)); root.removeEventListener('scroll', onScroll, true);
      };
    },
  };
})(window.App);
