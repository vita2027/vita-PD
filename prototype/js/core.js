/* App core: store, router, ui helpers, mock AI. 모든 화면이 이 API만 사용한다. */
window.App = window.App || {};
(function (App) {
  const dataKey = (accountId) => `rewrite-proto-v23:${accountId}`; // 저장하는 모양이 바뀌면 번호를 올려 새로 시작한다
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // 프로젝트 카테고리 13개 고정 (docs/requirements.md 5.0). 새로 만들 수 없다. 카테고리별 입력 항목은 js/project-form.js
  App.categories = ['직장', '인턴', '아르바이트', '공모전 및 대회', '대외활동', '동아리', '학업', '스터디 및 교육', '사이드 프로젝트', '봉사 활동', '해외 경험', '창업 및 프리랜서', '기타'];

  /* ---------------- Store ---------------- */
  const blank = (me) => ({ user: { name: (me && me.name) || '', email: (me && me.email) || '', targetJob: '', onboarded: false, consents: [], sessions: [] }, projects: [], experiences: [], chats: [], daily: [], activity: {}, github: null, applications: [], resume: Object.assign(EMPTY_RESUME(), { profile: Object.assign(EMPTY_RESUME().profile, { name: (me && me.name) || '', email: (me && me.email) || '' }) }), submissions: [], archive: [], shelf: [] });
  let owner = null; // 지금 state 가 누구의 것인지 (다른 탭에서 계정이 바뀐 뒤 남의 저장소에 쓰지 않도록)
  function load() {
    const me = App.auth.current(); owner = me ? me.id : null;
    if (!me) return blank(null);
    let s = null;
    try { const raw = localStorage.getItem(dataKey(me.id)); if (raw) s = JSON.parse(raw); } catch (e) { /* ignore */ }
    if (!s) s = me.demo ? seeded(me) : blank(me);
    here(s);
    s.projects.forEach((p) => { const { end } = p.period; if (p.status !== 'done' && end && end <= fmtDay(new Date())) p.status = 'done'; }); // 미리 적어 둔 종료일이 되면 완료
    return s;
  }
  /* 로그인한 기기: user.sessions = [{ id, device, createdAt, lastUsedAt }]. 이 브라우저는 하나의 기기 id 를 가진다 (서버의 auth_sessions 한 줄)
     기기 이름은 브라우저 정보에서 만들고, 브라우저 정보 원문과 IP 는 남기지 않는다 */
  const DEVICE = 'rewrite-device';
  function deviceId() { let id = null; try { id = localStorage.getItem(DEVICE); if (!id) { id = uid('d'); localStorage.setItem(DEVICE, id); } } catch (e) { id = 'd-here'; } return id; }
  function deviceLabel(ua = navigator.userAgent) {
    const browser = /Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? 'Whale' : /SamsungBrowser\//.test(ua) ? '삼성 인터넷' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '브라우저';
    const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
    return os ? `${browser} · ${os}` : browser;
  }
  // 불러올 때 이 기기를 목록에 올리고 마지막 사용을 오늘로
  function here(s) {
    const id = deviceId(); const at = nowAt(); const me = s.user.sessions.find((x) => x.id === id);
    if (me) me.lastUsedAt = at; else s.user.sessions.push({ id, device: deviceLabel(), createdAt: at, lastUsedAt: at });
  }
  // 지우거나 보관한 프로젝트·카드를 가리키던 연결을 끊는다: 대화방이 펼쳐 둔 카드, 자소서·면접에 고른 카드, 이력서의 줄과 프로젝트 항목. 보관함에서 꺼내도 돌아오지 않는다
  function dropRefs(s) {
    const cards = new Set(s.experiences.map((e) => e.id)); const projects = new Set(s.projects.map((p) => p.id));
    // 찾은 작업의 카드가 지워졌으면 그 작업은 다시 목록에 보인다 (보관한 카드는 있으니 그대로)
    const kept = new Set(s.archive.flatMap((a) => a.experiences).concat(s.shelf.map((x) => x.card)).map((e) => e.id).concat([...cards]));
    s.projects.concat(s.archive.map((a) => a.project)).forEach((p) => p.drafts.forEach((d) => { if (d.cardId && !kept.has(d.cardId)) d.cardId = null; }));
    s.chats.forEach((c) => { if (c.focus && !cards.has(c.focus)) c.focus = null; if (c.last && !cards.has(c.last.cardId)) c.last = null; });
    s.applications.forEach((a) => {
      (a.essays || []).forEach((q) => { q.expIds = (q.expIds || []).filter((id) => cards.has(id)); });
      (a.interview || []).forEach((q) => { if (q.expId && !cards.has(q.expId)) q.expId = null; });
    });
    s.resume.entries = s.resume.entries.filter((e) => !e.projectId || projects.has(e.projectId));
    s.resume.entries.forEach((e) => { e.bullets = e.bullets.filter((b) => !(b.source && b.source.type === 'card') || cards.has(b.source.expId)); });
  }
  // 예시 계정의 처음 데이터
  function seeded(me) {
    const { user, projects, experiences, chats, daily, activity, github, applications, resume, submissions, archive, shelf } = clone(window.SEED);
    return { user: Object.assign(user, { email: me.email }), projects, experiences, chats, daily, activity, github, applications, resume, submissions, archive, shelf };
  }
  function EMPTY_RESUME() { return { profile: { name: '', headline: '', email: '', phone: '', github: '', blog: '', intro: '' }, skills: [], entries: [] }; }
  function persist() { const me = App.auth.current(); if (!me || me.id !== owner) return; try { localStorage.setItem(dataKey(me.id), JSON.stringify(state)); } catch (e) { /* ignore */ } }
  let dryRun = false; // S.dry() 안: 바꾼 것을 저장하지도 알리지도 않는다
  let writes = 0; // 저장한 횟수. 화면을 떠나며 저장했는지 안다 (app.js render)
  function emit() { writes += 1; if (dryRun) return; persist(); }
  // 날짜는 로컬 기준
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const localDay = () => fmtDay(new Date());
  const today = localDay;
  const stamp = () => `${nowAt()}:${pad2(new Date().getSeconds())}`; // 카드·프로젝트가 바뀐 때 (순서를 정한다)
  const nowAt = () => { const d = new Date(); return `${fmtDay(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const parseDay = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y || 1970, (m || 1) - 1, d || 1); };
  const uid = (p) => p + Math.random().toString(36).slice(2, 8);
  let state = load();
  // 역량은 정해 둔 12개 안에서만 (없는 이름은 버린다)
  const cleanKw = (list) => [...new Set((list || []).filter((k) => window.SEED.keywords.some((x) => x.name === k)))];
  const EMPTY_STAR = () => ({ situation: '', task: '', action: '', result: '' });

  App.store = {
    get state() { return state; },
    get writes() { return writes; },
    projectName(p) { return (p && p.title) || ''; },
    // 로컬 날짜 도우미
    localDay, fmtDay, parseDay,
    touch() { emit(); },
    dataKey,
    // 로그인·로그아웃한 뒤 그 계정의 데이터로 바꾼다
    switchAccount() { state = load(); if (App.auth.current()) emit(); },
    // 다른 탭에서 저장한 내용을 다시 읽는다 (저장하지 않음)
    reload() { state = load(); },

    // ---------------- 경험 카드 (projectId 필수) ----------------
    // 대화방(feed), GitHub 찾은 작업(makeCards), 직접 만들기(createManual)로 생긴다. 사용자는 카드에서 제목·STAR·역량(edit), 이력서 한 줄(setResumeLine), 회고(setRetrospect)를 직접 고친다
    // 어디서나 최근에 바뀐 카드부터. 같은 때면 나중에 만든 카드가 먼저
    list() { return state.experiences.slice().reverse().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')); },
    get(id) { return state.experiences.find((e) => e.id === id) || null; },
    cardsOf(projectId) { return this.list().filter((e) => e.projectId === projectId); },
    create(partial = {}) {
      const p = this.getProject(partial.projectId); if (!p) return null; // 카드는 반드시 프로젝트 안에
      const exp = Object.assign({
        id: uid('e'), projectId: null, title: '제목 없는 카드',
        star: EMPTY_STAR(), resumeLine: '', retrospect: '', keywords: [], evidence: null, createdAt: today(), updatedAt: stamp(),
      }, clone(partial));
      exp.star = Object.assign(EMPTY_STAR(), exp.star); exp.keywords = cleanKw(exp.keywords);
      state.experiences.push(exp); p.updatedAt = stamp();
      emit(); return exp;
    },
    // 직접 만들기: AI 없이 제목만으로 빈 카드를 만든다. 나머지는 카드에서 직접 쓴다
    createManual(projectId, title) { const e = this.create({ projectId, title }); if (e) this._record(); return e; },
    // 카드에서 직접 고치기 — patch: { title?, star?: { situation… }, keywords? }
    // rev 를 바꿔서 대화방의 「되돌리기」가 직접 고친 것을 덮지 않게 한다
    edit(id, patch = {}) {
      const e = this.get(id); if (!e) return null;
      if (patch.title != null && patch.title.trim()) e.title = patch.title.trim();
      if (patch.star) Object.keys(EMPTY_STAR()).forEach((k) => { if (patch.star[k] != null) e.star[k] = String(patch.star[k]).trim(); });
      if (patch.keywords) e.keywords = cleanKw(patch.keywords);
      e.rev = uid('r'); e.updatedAt = stamp(); const p = this.getProject(e.projectId); if (p) p.updatedAt = stamp();
      emit(); return e;
    },
    // 회고: 사용자가 직접 쓰는 글. AI 는 읽어서 고치지 않는다
    setRetrospect(id, text) { const e = this.get(id); if (!e) return null; e.retrospect = String(text || '').trim(); emit(); return e; },
    // 이력서 한 줄을 직접 고친다. 마스터 이력서에 담긴(직접 고치지 않은) 줄도 같이 바뀐다
    setResumeLine(id, text) {
      const e = this.get(id); if (!e) return null;
      e.resumeLine = String(text || '').trim().replace(/\s+/g, ' '); e.rev = uid('r'); emit(); return e;
    },
    // 경험 카드를 지운다 (되살릴 수 없다). 대화방은 프로젝트의 것이라 그대로 남는다
    remove(id) { const e = this.get(id); if (!e) return null; state.experiences = state.experiences.filter((x) => x.id !== id); dropRefs(state); emit(); return e; },
    // 이 카드들(과 프로젝트)이 쓰인 이력서·자소서·면접의 수. 지우거나 보관하면 끊기는 연결이다
    linkCount(cardIds, projectId) { // 이력서는 실제로 보이는 줄만 센다
      const has = (id) => cardIds.includes(id); let n = state.resume.entries.filter((e) => e.included && ((projectId && e.projectId === projectId) || e.bullets.some((b) => b.included && b.source && has(b.source.expId)))).length;
      state.applications.forEach((a) => { n += (a.essays || []).filter((q) => (q.expIds || []).some(has)).length + (a.interview || []).filter((q) => has(q.expId)).length; }); return n;
    },

    // ---------------- 보관함 (프로젝트 · 경험 카드) ----------------
    // state.archive = [{ project, chats, daily, experiences, archivedAt }]. 보관한 프로젝트와 그 안의 대화방·오늘의 질문 답·카드는 보관함 말고는 어디에도 보이지 않는다
    // state.shelf = [{ card, archivedAt }]. 한 장씩 따로 보관한 카드. 꺼내면 원래 프로젝트로 돌아가고, 그 프로젝트를 지우면 함께 지워진다
    archive() { return state.archive.slice().reverse().sort((a, b) => b.archivedAt.localeCompare(a.archivedAt)); },
    getArchived(projectId) { return state.archive.find((a) => a.project.id === projectId) || null; },
    archivedCard(id) { return (id && this._putCards().find((e) => e.id === id)) || null; },
    _putCards() { return state.archive.flatMap((a) => a.experiences).concat(state.shelf.map((x) => x.card)); },
    // 따로 보관한 카드 (projectId 를 주면 그 프로젝트의 것만). 최근에 보관한 것부터
    shelf(projectId) { return state.shelf.filter((x) => !projectId || x.card.projectId === projectId).reverse().sort((a, b) => b.archivedAt.localeCompare(a.archivedAt)); },
    archiveCard(id) { const e = this.get(id); if (!e) return null; state.experiences = state.experiences.filter((x) => x !== e); state.shelf.push({ card: e, archivedAt: nowAt() }); dropRefs(state); emit(); return e; },
    // 꺼내기. 프로젝트가 보관 중이면 프로젝트를 먼저 꺼내야 한다 (null)
    unarchiveCard(id) { const x = state.shelf.find((y) => y.card.id === id); if (!x || !this.getProject(x.card.projectId)) return null; state.shelf = state.shelf.filter((y) => y !== x); state.experiences.push(x.card); emit(); return x.card; },
    removeShelved(id) { state.shelf = state.shelf.filter((x) => x.card.id !== id); emit(); },
    _dropShelf(projectId) { state.shelf = state.shelf.filter((x) => x.card.projectId !== projectId); },
    _take(id) {
      const p = this.getProject(id); if (!p) return null; const mine = (x) => x.projectId === id; const not = (x) => !mine(x);
      const a = { project: p, chats: state.chats.filter(mine), daily: state.daily.filter(mine), experiences: state.experiences.filter(mine), archivedAt: nowAt() };
      state.projects = state.projects.filter((x) => x.id !== id); state.chats = state.chats.filter(not); state.daily = state.daily.filter(not); state.experiences = state.experiences.filter(not);
      dropRefs(state); return a;
    },
    archiveProject(id) { const a = this._take(id); if (!a) return null; state.archive.push(a); emit(); return a; },
    // 꺼내기. 그사이 다른 프로젝트에 연결된 레포는 빼고 돌아온다
    unarchive(id) {
      const a = this.getArchived(id); if (!a) return null; const p = a.project;
      p.repos.filter((r) => this.projectOfRepo(r.owner, r.name)).forEach((r) => this._dropRepo(p, r.owner, r.name));
      state.projects.push(p); state.chats.push(...a.chats); state.daily.push(...a.daily); state.experiences.push(...a.experiences);
      state.archive = state.archive.filter((x) => x !== a); emit(); return p;
    },
    removeArchived(id) { this._dropShelf(id); state.archive = state.archive.filter((a) => a.project.id !== id); emit(); },

    // ---------------- 프로젝트 (해커톤·팀과제·알바·스터디도 모두 프로젝트). status: ongoing | done ----------------
    // details: 카테고리별 추가 항목 · stack: 기술 스택. 항목 이름은 js/project-form.js
    projectRole(p) { const d = (p && p.details) || {}; return d.job || d.task || ''; },
    projectOrg(p) { const d = (p && p.details) || {}; return d.company || d.workplace || d.host || d.club || d.school || d.edu || d.place || ''; },
    // 어디서나 같은 순서: 진행 중(최근에 바뀐 것부터) → 완료(최근에 끝난 것부터)
    projects() {
      const at = (p) => String((p.status === 'done' && p.period.end) || p.updatedAt || '');
      return state.projects.slice().reverse().sort((a, b) => (a.status === 'done') - (b.status === 'done') || at(b).localeCompare(at(a)));
    },
    getProject(id) { return state.projects.find((p) => p.id === id) || null; },
    createProject(partial = {}) {
      const p = Object.assign({
        id: uid('p'), title: '', category: '기타', period: { start: '', end: '' }, status: 'ongoing', summary: '', details: {}, stack: [], repos: [], drafts: [], createdAt: today(), updatedAt: stamp(),
      }, clone(partial));
      state.projects.push(p); emit(); return p;
    },
    updateProject(id, patch) { const p = this.getProject(id); if (!p) return null; Object.assign(p, clone(patch), { updatedAt: stamp() }); emit(); return p; },
    // 완료: 종료일을 오늘로 적는다. 다시 진행하면 종료일을 지운다
    setProjectDone(id, done) {
      const p = this.getProject(id); if (!p) return null;
      return this.updateProject(id, { status: done ? 'done' : 'ongoing', period: { start: p.period.start, end: done ? today() : '' } });
    },
    // 프로젝트를 지운다: 그 안의 채팅·경험 카드까지 (되살릴 수 없다)
    removeProject(id) { const a = this._take(id); if (a) { this._dropShelf(id); emit(); } return a && a.project; },

    // ---------------- 대화방 (프로젝트마다 여러 개. 나누는 기준은 사용자가 정한다) ----------------
    // chat = { id, projectId, title, focus, last?, msgs:[{ id, who:'ai'|'me', text, at, card?, kind?:'github'|'link', stage?, touch? }], createdAt, updatedAt }
    // focus: 오른쪽에서 펼쳐 보는 카드 (사용자가 고르거나, AI 가 방금 고친 카드). 그 프로젝트의 카드는 모두 오른쪽에 보인다
    // msg.card: 그 말이 담긴(me) / 그 말이 묻는(ai) 경험 카드 · ai.touch: { card, created, fields:[...] } 이 답에서 바꾼 카드와 칸
    // me 메시지: done 카드에 담은 말 · command 카드에 담지 않는 말
    rename(chatId, title) { const c = this.getChat(chatId); if (!c) return; c.title = title; emit(); },
    // 대화방 이름: 비어 있으면 「새 채팅」. 첫 대화가 끝나면 AI 가 한 번 짓고 (이름이 있으면 짓지 않는다), 그 뒤로는 사용자만 바꾼다
    chatTitle(c) { return c.title || '새 채팅'; },
    nameChat(chatId, title) { const c = this.getChat(chatId); if (!c || c.title || !title) return; c.title = title.slice(0, 40); emit(); },
    chats() { return state.chats.slice().reverse().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')); },
    chatsOf(projectId) { return this.chats().filter((c) => c.projectId === projectId); },
    /* 오늘의 질문 답: state.daily = [{ id, projectId, day, question, answer }]. 프로젝트마다 하루 하나, 답한 것만 남는다
       질문은 저장하지 않고 날짜와 프로젝트로 고르고 (App.daily.questionOf), 답할 때 그 질문을 함께 적어 둔다. AI 는 쓰지 않는다 */
    dailyOf(projectId) { return state.daily.filter((d) => d.projectId === projectId).sort((a, b) => b.day.localeCompare(a.day)); }, // 최근 날부터
    dailyToday(projectId) { return state.daily.find((d) => d.projectId === projectId && d.day === today()) || null; },
    addDaily(projectId, question, answer) { if (!this.getProject(projectId) || this.dailyToday(projectId)) return null; const d = { id: uid('dq'), projectId, day: today(), question, answer }; state.daily.push(d); this._record(); emit(); return d; },
    updateDaily(id, answer) { const d = state.daily.find((x) => x.id === id); if (!d) return; d.answer = answer; emit(); },
    removeDaily(id) { state.daily = state.daily.filter((x) => x.id !== id); emit(); },
    restoreDaily(d) { if (!this.getProject(d.projectId) || state.daily.some((x) => x.projectId === d.projectId && x.day === d.day)) return; state.daily.push(d); emit(); },
    // 잔디: 날마다 남긴 기록 수 { 'YYYY-MM-DD': n }. 말을 보내거나, 오늘의 질문에 답하거나, 대화가 아닌 곳에서 카드를 만들 때 하나씩 는다. 지워도 줄지 않는다
    activity() { return state.activity; },
    _record() { const day = today(); state.activity[day] = (state.activity[day] || 0) + 1; },
    getChat(id) { return state.chats.find((c) => c.id === id) || null; },
    createChat(partial = {}) {
      const c = Object.assign({ id: uid('c'), projectId: null, title: '', focus: null, msgs: [], createdAt: nowAt(), updatedAt: nowAt() }, clone(partial));
      state.chats.push(c); emit(); return c;
    },
    // 오른쪽에서 펼칠 카드 (null 이면 모든 카드)
    setFocus(chatId, cardId) { const c = this.getChat(chatId); if (!c) return; const e = cardId && this.get(cardId); c.focus = e && e.projectId === c.projectId ? cardId : null; emit(); },
    removeChat(id) {
      const c = this.getChat(id); if (!c) return null;
      state.chats = state.chats.filter((x) => x.id !== id);
      emit(); return c;
    },
    addMsg(chatId, msg) {
      const c = this.getChat(chatId); if (!c) return null;
      const m = Object.assign({ id: uid('m'), who: 'ai', text: '', at: nowAt() }, clone(msg));
      c.msgs.push(m); c.updatedAt = m.at; if (m.who === 'me') this._record(); emit(); return m;
    },
    updateMsg(chatId, msgId, patch) { const c = this.getChat(chatId); const m = c && c.msgs.find((x) => x.id === msgId); if (!m) return null; Object.assign(m, clone(patch)); emit(); return m; },
    /* 들은 말을 이 프로젝트의 카드 하나에 담는다. cardId 가 없으면 새 카드를 만든다.
       changes: { field, add } 뒤에 덧붙임 | { field, after } 통째로 바꿈 · patch(e): 담은 뒤의 카드로 요약과 이력서 한 줄을 정한다
       담은 카드가 그 방의 focus 가 된다. last 는 마지막으로 담은 일의 앞모습 (무엇이 바뀌었는지 보여 주고 되돌리는 데 쓴다) */
    feed(chatId, { cardId = null, changes = [], keywords, title = '', patch, links = [] }) {
      const c = this.getChat(chatId); if (!c) return null;
      let e = cardId ? this.get(cardId) : null; if (cardId && (!e || e.projectId !== c.projectId)) return null;
      const before = e ? clone(e) : null;
      if (!e) {
        if (!changes.some((ch) => ch.field in EMPTY_STAR() && ch.add)) return null; // 빈 카드는 만들지 않는다
        e = this.create({ projectId: c.projectId, title: title || '제목 없는 카드', auto: true }); if (!e) return null; // auto: 대화로 만든 카드. 가짜 AI 가 이야기 전체로 제목·역량·이력서 한 줄을 다시 쓴다 (chat.js settle)
      }
      const join = (cur, add) => (cur && cur.trim() ? (cur.includes(add.trim()) ? cur : `${cur.trim()} ${add.trim()}`) : add.trim());
      changes.forEach((ch) => { const o = ch.field in EMPTY_STAR() ? e.star : ch.field === 'title' ? e : null; if (o) o[ch.field] = ch.add != null ? join(o[ch.field], ch.add) : ch.after; });
      if (keywords) e.keywords = cleanKw(keywords);
      if (patch) patch(e);
      e.rev = uid('r'); e.updatedAt = stamp(); c.last = { cardId: e.id, before, rev: e.rev, links: this._link(c.projectId, links, e.id) }; c.focus = e.id;
      const p = this.getProject(c.projectId); if (p) p.updatedAt = stamp();
      emit(); return { card: e, created: !before, before };
    },
    // 미리 해 보기: 지금 상태의 복사본에서 fn 을 돌려 결과만 돌려준다. 진짜 상태는 그대로 (AI 가 바꾸기 전에 허락을 받을 때)
    dry(fn) {
      if (dryRun) return fn(); const real = state; state = clone(real); dryRun = true;
      try { const r = fn(); return r == null ? r : clone(r); } finally { state = real; dryRun = false; }
    },
    // AI 채팅이 카드를 바꾸기 전에 허락을 받는가: 'ask' 매번 묻기 | 'auto' 바로 반영
    cardPerm() { return state.user.cardPerm === 'ask' ? 'ask' : 'auto'; },
    setCardPerm(v) { state.user.cardPerm = v === 'ask' ? 'ask' : 'auto'; emit(); },
    /* 허락받은 제안을 반영한다. p = { op:'create'|'update'|'delete', cardId, before, after }
       → { card, created } | { removed } | { error:'gone'|'changed'|'project' }. 제안한 뒤에 카드가 바뀌었으면 반영하지 않는다 */
    applyProposal(chatId, p) {
      const c = this.getChat(chatId); if (!c) return { error: 'gone' };
      if (p.op === 'delete') { const e = this.get(p.cardId); if (!e) return { error: 'gone' }; this.remove(e.id); return { removed: e }; }
      if (p.op === 'create') {
        const pr = this.getProject(c.projectId); if (!pr) return { error: 'project' };
        if (this.get(p.after.id)) return { error: 'changed' };
        const e = Object.assign(clone(p.after), { projectId: c.projectId, rev: uid('r'), createdAt: today(), updatedAt: stamp() });
        state.experiences.push(e); c.last = { cardId: e.id, before: null, rev: e.rev, links: this._link(c.projectId, p.links, e.id) }; c.focus = e.id; pr.updatedAt = stamp();
        emit(); return { card: e, created: true };
      }
      const i = state.experiences.findIndex((x) => x.id === p.cardId); const cur = state.experiences[i]; if (!cur) return { error: 'gone' };
      if ((cur.rev || '') !== (p.before.rev || '')) return { error: 'changed' };
      const before = clone(cur); const e = Object.assign(clone(p.after), { retrospect: cur.retrospect, rev: uid('r'), updatedAt: stamp() }); // 회고는 사용자의 글이라 그대로
      state.experiences[i] = e; c.last = { cardId: e.id, before, rev: e.rev, links: this._link(c.projectId, p.links, e.id) }; c.focus = e.id;
      const pr = this.getProject(c.projectId); if (pr) pr.updatedAt = stamp();
      emit(); return { card: e, created: false };
    },
    // 마지막으로 담은 일만 되돌린다. 그 뒤에 카드가 바뀌었으면 되돌리지 않는다. 새로 만든 카드는 지운다. 회고는 그대로 둔다
    canRevert(chatId) { const c = this.getChat(chatId); const e = c && c.last && this.get(c.last.cardId); return !!(e && c.last.rev === e.rev); },
    revert(chatId) {
      if (!this.canRevert(chatId)) return null; const c = this.getChat(chatId); const i = state.experiences.findIndex((x) => x.id === c.last.cardId); const cur = state.experiences[i];
      this._unlink(c.projectId, c.last.links, cur.id); // 이 일로 이어 붙인 찾은 작업도 되돌린다
      if (!c.last.before) { c.last = null; this.remove(cur.id); return { removed: cur }; }
      state.experiences[i] = Object.assign(clone(c.last.before), { retrospect: cur.retrospect });
      c.last = null; emit(); return { card: state.experiences[i] };
    },

    // ---------------- GitHub ----------------
    // state.github = { login, name, url, source:'github'|'sample', fetchedAt, warnings:[문장], owners:[{ login, type:'user'|'org', name, source?:'contributed', repos:[{ owner, name, url, description, language, pushedAt, fork }] }] } | null
    github() { return state.github; },
    setGithub(account) { state.github = account ? clone(account) : null; emit(); return state.github; },
    // 이 레포를 연결한 프로젝트
    projectOfRepo(owner, name) { const k = `${owner}/${name}`.toLowerCase(); return state.projects.find((p) => p.repos.some((r) => `${r.owner}/${r.name}`.toLowerCase() === k)) || null; },
    // 이 레포를 연결한 채 보관함에 있는 프로젝트
    archivedOfRepo(owner, name) { const k = `${owner}/${name}`.toLowerCase(); const a = state.archive.find((x) => x.project.repos.some((r) => `${r.owner}/${r.name}`.toLowerCase() === k)); return a ? a.project : null; },
    // repo = { owner, name, url, branch, analyzedAt, analyzedSha }. analyzedAt(ISO 시각)·analyzedSha: 어디까지 읽었는지. 다음 분석은 그 뒤만 읽는다
    linkRepo(projectId, repo) {
      const p = this.getProject(projectId); if (!p) return null;
      const k = `${repo.owner}/${repo.name}`.toLowerCase();
      state.projects.forEach((x) => { if (x.id !== projectId) this._dropRepo(x, repo.owner, repo.name); }); // 다른 프로젝트에 연결돼 있었으면 옮겨 온다
      const cur = p.repos.find((r) => `${r.owner}/${r.name}`.toLowerCase() === k);
      if (cur) Object.assign(cur, clone(repo)); else p.repos.push(clone(repo));
      p.updatedAt = stamp(); emit(); return p;
    },
    unlinkRepo(projectId, owner, name) {
      const p = this.getProject(projectId); if (!p) return null;
      this._dropRepo(p, owner, name);
      emit(); return p;
    },
    // 프로젝트에서 레포를 뺀다. 카드가 되지 않은 그 레포의 작업도 지운다 (다시 연결하면 처음부터 읽어 다시 찾는다)
    _dropRepo(p, owner, name) {
      const k = `${owner}/${name}`.toLowerCase();
      p.repos = p.repos.filter((r) => `${r.owner}/${r.name}`.toLowerCase() !== k);
      p.drafts = p.drafts.filter((d) => d.cardId || d.repo.toLowerCase() !== k);
    },
    /* 찾은 작업: project.drafts = [{ key, repo, title, resumeLine, star, keywords, evidence, run, foundAt, cardId }]
       레포 분석이 찾은 경험 카드 후보. 분석 회차가 아니라 프로젝트에 쌓이고, 프로젝트 화면과 그 프로젝트의 모든 대화방이 함께 쓴다.
       key 는 출처(PR 번호·규칙·커밋)로 정해져 같은 작업이 다시 나오면 더하지 않는다. cardId: 이 작업으로 만들었거나 이어 붙인 카드 (카드를 지우면 비워진다 → dropRefs) */
    drafts(projectId) { const p = this.getProject(projectId); return (p ? p.drafts : []).slice().sort((a, b) => b.foundAt.localeCompare(a.foundAt)); },
    leftDrafts(projectId) { return this.drafts(projectId).filter((d) => !d.cardId); },
    // 새로 찾은 작업을 더한다. 이미 있는 key 는 건너뛴다 → 더한 작업
    addDrafts(projectId, list, run) {
      const p = this.getProject(projectId); if (!p) return []; const at = stamp();
      const added = list.filter((d) => !p.drafts.some((x) => x.key === d.key)).map((d) => Object.assign(clone(d), { run, foundAt: at, cardId: null }));
      p.drafts.push(...added); if (added.length) emit(); return added;
    },
    // 고른 작업을 하나씩 경험 카드로 만든다. 이미 카드가 된 작업은 건너뛴다 → 만든 카드
    makeCards(projectId, keys) {
      return this.leftDrafts(projectId).filter((d) => keys.includes(d.key)).map((d) => {
        const e = this.create({ projectId, title: d.title, resumeLine: d.resumeLine, star: d.star, keywords: d.keywords, evidence: d.evidence });
        if (e) { this._record(); this.getProject(projectId).drafts.find((x) => x.key === d.key).cardId = e.id; emit(); }
        return e;
      }).filter(Boolean);
    },
    // 채팅에서 근거를 붙인 카드에 같은 작업을 이어 붙인다 (같은 경험이 카드 두 장이 되지 않게) → 이어 붙인 key
    _link(projectId, keys, cardId) {
      const p = this.getProject(projectId); if (!p || !(keys || []).length) return [];
      return p.drafts.filter((d) => !d.cardId && keys.includes(d.key)).map((d) => { d.cardId = cardId; return d.key; });
    },
    _unlink(projectId, keys, cardId) { const p = this.getProject(projectId); (p ? p.drafts : []).forEach((d) => { if ((keys || []).includes(d.key) && d.cardId === cardId) d.cardId = null; }); },

    // 지원 기업 (기업 + 직무 단위로 자소서·면접 준비를 따로 관리)
    // essay = { id, text, limit, keywords, expIds:[고른 경험 카드], answer:'자소서 본문', note } · interview = { id, text, keywords, source, expId, note, checked }
    // status: preparing(지원 준비 중) | applied(지원 완료) | passed(합격) | failed(불합격)
    // rank: 같은 상태 칸 안에서 사용자가 끌어다 정한 순서
    apps() {
      const order = { preparing: 0, applied: 1, passed: 2, failed: 3 };
      const rk = (a) => (typeof a.rank === 'number' ? a.rank : 999);
      return state.applications.slice().sort((a, b) => ((order[a.status] ?? 9) - (order[b.status] ?? 9)) || (rk(a) - rk(b)) || (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    },
    // 아직 결과가 나지 않은(준비·진행 중인) 지원 기업
    activeApps() { return this.apps().filter((a) => a.status === 'preparing' || a.status === 'applied'); },
    // 보드에서 끌어 옮기기: status 변경 + 그 칸의 순서(orderIds) 저장
    moveApp(id, status, orderIds) {
      const a = this.getApp(id); if (!a) return;
      a.status = status; a.updatedAt = today();
      (orderIds || []).forEach((x, i) => { const t = this.getApp(x); if (t) t.rank = i; });
      emit();
    },
    getApp(id) { return state.applications.find((a) => a.id === id) || null; },
    _cleanApp(a) { ['essays', 'interview'].forEach((k) => (a[k] || []).forEach((q) => { q.keywords = cleanKw(q.keywords); })); return a; },
    createApp(partial = {}) {
      const app = Object.assign({
        id: uid('a'), company: '', job: '', status: 'preparing', deadline: '', url: '', jdText: '',
        essays: [], interview: [], memo: '', createdAt: today(), updatedAt: today(),
      }, clone(partial));
      state.applications.push(this._cleanApp(app)); emit(); return app;
    },
    updateApp(id, patch) { const a = this.getApp(id); if (!a) return null; this._cleanApp(Object.assign(a, clone(patch), { updatedAt: today() })); emit(); return a; },
    removeApp(id) { const a = this.getApp(id); if (!a) return null; state.applications = state.applications.filter((x) => x.id !== id); state.submissions.forEach((x) => { if (x.appId === id) x.appId = null; }); emit(); return a; },
    // list: 'essays' | 'interview'
    addAppItem(appId, list, item) {
      const a = this.getApp(appId); if (!a) return null;
      const it = Object.assign({ id: uid(list === 'essays' ? 'q' : 'i') }, clone(item));
      a[list].push(it); this._cleanApp(a); a.updatedAt = today(); emit(); return it;
    },
    updateAppItem(appId, list, itemId, patch) {
      const a = this.getApp(appId); if (!a) return null;
      const it = a[list].find((x) => x.id === itemId); if (!it) return null;
      Object.assign(it, clone(patch)); this._cleanApp(a); a.updatedAt = today(); emit(); return it;
    },
    removeAppItem(appId, list, itemId) {
      const a = this.getApp(appId); if (!a) return;
      a[list] = a[list].filter((x) => x.id !== itemId); a.updatedAt = today(); emit();
    },
    // ---------------- 이력서: 마스터(state.resume) 하나와 제출용(state.submissions) 여러 개 ----------------
    // 둘은 같은 모양 { profile, skills, entries } 이고 included=true 인 것만 이력서에 보인다. 아래 함수는 마지막 인자 r 로 고칠 이력서를 받는다 (없으면 마스터)
    // entry = { id, section:'project'|'career'|'activity'|'education'|'award', title, org, period:{start,end}, role, projectId?, included, order, bullets:[Bullet] }
    // Bullet = { id, text?, included, addedAt, source:{ type:'card'|'manual', projectId?, expId? } }
    //   카드 줄은 글을 갖지 않고 카드의 이력서 한 줄을 그대로 보인다. 직접 쓴 줄(manual)만 text 를 갖는다
    // skill = { id, name, group:'언어'|'프레임워크·라이브러리'|'DB·인프라'|'도구·협업', included, source? }
    resume() { return state.resume; },
    inResume(expId) { return state.resume.entries.some((e) => e.included && e.bullets.some((b) => b.included && b.source && b.source.expId === expId)); },
    updateResumeProfile(patch, r = state.resume) { Object.assign(r.profile, clone(patch)); this.resumeSaved(r); },
    resumeEntry(id, r = state.resume) { return r.entries.find((e) => e.id === id) || null; },
    addResumeEntry(partial = {}, r = state.resume) {
      const e = Object.assign({ id: uid('re'), section: 'project', title: '', org: '', period: { start: '', end: '' }, role: '', projectId: null, included: true, order: r.entries.length, bullets: [] }, clone(partial));
      r.entries.push(e); this.resumeSaved(r); return e;
    },
    updateResumeEntry(id, patch, r = state.resume) { const e = this.resumeEntry(id, r); if (!e) return null; Object.assign(e, clone(patch)); this.resumeSaved(r); return e; },
    removeResumeEntry(id, r = state.resume) { r.entries = r.entries.filter((x) => x.id !== id); this.resumeSaved(r); },
    reorderResumeEntries(orderIds, r = state.resume) { orderIds.forEach((id, i) => { const e = this.resumeEntry(id, r); if (e) e.order = i; }); this.resumeSaved(r); },
    // items: [{ text, source }] → 이력서 항목에 bullet 으로 추가. 같은 경험 카드(expId)는 중복 추가하지 않는다
    addResumeBullets(entryId, items, r = state.resume) {
      const e = this.resumeEntry(entryId, r); if (!e) return null;
      items.forEach((it) => {
        const src = clone(it.source || { type: 'manual' });
        if (src.expId && e.bullets.some((b) => b.source && b.source.expId === src.expId)) return;
        e.bullets.push(Object.assign({ id: uid('rb') }, src.type === 'card' ? {} : { text: it.text || '' }, { included: it.included !== false, addedAt: localDay(), source: src }));
      });
      this.resumeSaved(r); return e;
    },
    updateResumeBullet(entryId, bulletId, patch, r = state.resume) {
      const e = this.resumeEntry(entryId, r); const b = e && e.bullets.find((x) => x.id === bulletId); if (!b) return null;
      Object.assign(b, clone(patch)); this.resumeSaved(r); return b;
    },
    removeResumeBullet(entryId, bulletId, r = state.resume) {
      const e = this.resumeEntry(entryId, r); if (!e) return;
      e.bullets = e.bullets.filter((x) => x.id !== bulletId); this.resumeSaved(r);
    },
    reorderResumeBullets(entryId, orderIds, r = state.resume) {
      const e = this.resumeEntry(entryId, r); if (!e) return;
      e.bullets.sort((a, b) => orderIds.indexOf(a.id) - orderIds.indexOf(b.id)); this.resumeSaved(r);
    },
    skillGroup(name) {
      const n = String(name).toLowerCase();
      if (/^(java|kotlin|javascript|typescript|python|go|c\+\+|c#|c|rust|swift|sql)$/.test(n)) return '언어';
      if (/(mysql|postgres|redis|mongo|docker|kubernetes|aws|gcp|nginx|kafka|elastic|github actions|jenkins|h2|sqlite|firebase)/.test(n)) return 'DB·인프라';
      if (/(git|jira|notion|slack|figma|swagger|postman|junit|jest)/.test(n)) return '도구·협업';
      return '프레임워크·라이브러리';
    },
    addSkill(partial, r = state.resume) { const s = Object.assign({ id: uid('rs'), name: '', group: '프레임워크·라이브러리', included: true, source: { type: 'manual' } }, clone(partial)); r.skills.push(s); this.resumeSaved(r); return s; },
    updateSkill(id, patch, r = state.resume) { const s = r.skills.find((x) => x.id === id); if (!s) return; Object.assign(s, clone(patch)); this.resumeSaved(r); },
    removeSkill(id, r = state.resume) { r.skills = r.skills.filter((x) => x.id !== id); this.resumeSaved(r); },
    resumeSaved(r) { const s = state.submissions.find((x) => x.content === r); if (s) s.updatedAt = stamp(); emit(); },
    // 제출용 이력서 = { id, name, appId: 낼 지원 기업(없으면 null, 지원 하나에 하나), content: 이력서, createdAt, updatedAt }
    // 마스터를 복사해 만들고 그 뒤로는 따로 움직인다. 카드·프로젝트를 가리키지 않고 문장을 글자로 갖는다 (복사는 js/screens/resume.js 의 copyOfMaster)
    submissions() { return state.submissions.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); }, // 최근에 고친 순서
    getSubmission(id) { return state.submissions.find((x) => x.id === id) || null; },
    submissionOf(appId) { return state.submissions.find((x) => x.appId === appId) || null; },
    createSubmission({ name, appId = null, content }) { const s = { id: uid('sr'), name, appId, content: clone(content), createdAt: nowAt(), updatedAt: stamp() }; state.submissions.push(s); emit(); return s; },
    updateSubmission(id, { name, appId }) { const s = this.getSubmission(id); if (!s) return; Object.assign(s, { name, appId, updatedAt: stamp() }); emit(); },
    removeSubmission(id) { state.submissions = state.submissions.filter((x) => x.id !== id); emit(); },

    // 사용자
    /* 약관·수신 동의 이력: user.consents = [{ kind:'terms'|'privacy'|'marketing', version, agreed, at }]. 고치지 않고 더하기만 한다. 지금 상태는 kind 마다 가장 최근 것 */
    // 로그인한 기기: 이 기기 먼저, 그다음 최근에 쓴 순서
    sessions() { const id = deviceId(); return state.user.sessions.slice().sort((a, b) => (b.id === id) - (a.id === id) || b.lastUsedAt.localeCompare(a.lastUsedAt)).map((x) => Object.assign({ here: x.id === id }, x)); },
    endSession(id = deviceId()) { state.user.sessions = state.user.sessions.filter((x) => x.id !== id); emit(); },
    endAllSessions() { state.user.sessions = []; emit(); },
    TERMS_VERSION: '2026-12',
    consentOf(kind) { const l = state.user.consents.filter((c) => c.kind === kind); return l[l.length - 1] || null; },
    addConsents(agreed) { const at = nowAt(); Object.entries(agreed).forEach(([kind, v]) => state.user.consents.push({ kind, version: this.TERMS_VERSION, agreed: !!v, at })); emit(); },
    updateUser(patch) { Object.assign(state.user, patch); if (patch.name) App.auth.rename(patch.name); emit(); },
  };


  /* ---------------- Keywords ---------------- */
  // 역량 카테고리 12개 고정 (window.SEED.keywords). 새로 만들 수 없다
  App.keywords = {
    all() { return window.SEED.keywords; },
    names() { return window.SEED.keywords.map((k) => k.name); },
    has(name) { return window.SEED.keywords.some((k) => k.name === name); },
    clean: cleanKw,
    get(name) { return window.SEED.keywords.find((k) => k.name === name) || { name, tone: 'gray', desc: '', hints: [] }; },
  };

  /* ---------------- Mock AI ---------------- */
  App.ai = {
    // 텍스트에서 역량 키워드 추출 (힌트 단어 매칭)
    extractKeywords(text) {
      const found = [];
      window.SEED.keywords.forEach((k) => { if (k.hints.some((h) => text.includes(h))) found.push(k.name); });
      return found.slice(0, 3);
    },
    // 자소서/면접 질문 → 핵심 역량 1~3개
    questionKeywords(text) {
      const kws = this.extractKeywords(text);
      const extra = { '갈등': '커뮤니케이션', '주도': '추진력', '실패': '도전정신', '새로운 기술': '학습능력', '고객': '기획력', '사용자': '기획력', '개선': '문제 해결력', '협업': '협업능력', '도전': '도전정신', '창의': '창의력' };
      Object.keys(extra).forEach((w) => { if (text.includes(w) && !kws.includes(extra[w])) kws.push(extra[w]); });
      return cleanKw(kws.length ? kws : ['문제 해결력', '협업능력']).slice(0, 3);
    },
    // 핵심 역량에 맞는 모든 경험 카드 (맞는 역량이 많은 순 → STAR 가 잘 채워진 순) [{ exp, matched:[역량] }]
    cardsFor(keywords) {
      return this.rankCards(state.experiences).map((exp) => ({ exp, matched: exp.keywords.filter((k) => (keywords || []).includes(k)) }))
        .filter((r) => r.matched.length).sort((a, b) => b.matched.length - a.matched.length);
    },
    // 채워진 STAR 칸 수 (0~4)
    starFilled(e) { return ['situation', 'task', 'action', 'result'].filter((k) => (e.star || {})[k]).length; },
    // 대표 카드 순서: STAR 가 더 채워지고 결과에 수치가 있는 카드 먼저, 같으면 최근 수정순
    rankCards(list) {
      const n = (e) => this.starFilled(e) + (/\d/.test((e.star || {}).result || '') ? 0.5 : 0);
      return list.slice().sort((a, b) => n(b) - n(a) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    },
    // 문장을 max 자 안쪽으로 짧게
    brief(t, max = 60) {
      const s = String(t || '').trim().replace(/\s+/g, ' '); if (s.length <= max) return s;
      const first = s.split(/(?<=[.!?。])\s+/)[0]; return first.length <= max ? first : first.slice(0, max) + '…';
    },
    // 채용공고(JD) 텍스트 → 요구 역량 [{ name, weight(1~3), reason }]
    analyzeJD(text) {
      const t = String(text || '');
      const extra = {
        '트래픽': '문제 해결력', '장애': '문제 해결력', '안정': '실행력', '품질': '실행력', '코드 리뷰': '협업능력', '리뷰': '커뮤니케이션', '협업': '협업능력',
        '유관 부서': '커뮤니케이션', '이해관계자': '커뮤니케이션', '빠르게': '학습능력', '성장': '도전정신', '신기술': '학습능력', '도전': '도전정신',
        '오너십': '추진력', '주인의식': '추진력', '능동': '추진력', '지표': '분석적 사고', '로그': '분석적 사고', '고객': '기획력', '사용자': '기획력', '기획': '기획력',
        '설계': '의사결정 능력', '아키텍처': '의사결정 능력', '리딩': '리더십', '아이디어': '창의력',
      };
      const score = {}; const why = {};
      const sentences = t.split(/[\n.·•]/).map((x) => x.trim()).filter(Boolean);
      sentences.forEach((sen) => {
        const found = new Set(this.extractKeywords(sen));
        Object.keys(extra).forEach((w) => { if (sen.includes(w)) found.add(extra[w]); });
        found.forEach((k) => { score[k] = (score[k] || 0) + 1; if (!why[k]) why[k] = sen.length > 48 ? sen.slice(0, 48) + '…' : sen; });
      });
      let list = Object.keys(score).map((k) => ({ name: k, weight: Math.min(3, score[k]), reason: why[k] }));
      if (!list.length) list = [{ name: '문제 해결력', weight: 2, reason: '' }, { name: '협업능력', weight: 2, reason: '' }];
      return list.sort((a, b) => b.weight - a.weight).slice(0, 6);
    },
    // 자소서 문항을 다 썼는가: 본문이 있고, AI 가 비워 둔 [ ] 가 남아 있지 않고, 글자 수를 넘지 않는다
    essayDone(q) {
      const t = String(q.answer || '').trim(); if (!t || (q.limit && t.length > q.limit)) return false;
      return !(((q.gen && q.gen.text) || '').match(/\[[^[\]\n]+\]/g) || []).some((s) => t.includes(s));
    },
    // 지원 기업 준비도: 다 쓴 자소서 문항 비율과 준비를 마친 면접 질문 비율의 평균
    readiness(app) {
      const essays = app.essays || []; const iv = app.interview || [];
      const essaysDone = essays.filter((q) => this.essayDone(q)).length; const ivDone = iv.filter((q) => q.checked).length;
      const ratio = (done, total) => (total ? done / total : 0);
      return { score: Math.round((ratio(essaysDone, essays.length) + ratio(ivDone, iv.length)) / 2 * 100), essaysDone, essaysTotal: essays.length, interviewDone: ivDone, interviewTotal: iv.length };
    },
    // 지원 기업별 예상 면접 질문 생성 [{ text, keywords, source: 'competency'|'essay'|'common', expId }]
    interviewSuggestions(app) {
      const out = [];
      out.push({ text: `${app.company}에 지원한 이유는 무엇인가요?`, keywords: [], source: 'common', expId: null });
      out.push({ text: '1분 자기소개를 해 주세요.', keywords: [], source: 'common', expId: null });
      if (String(app.jdText || '').trim()) this.analyzeJD(app.jdText).slice(0, 4).forEach((c) => {
        const k = App.keywords.get(c.name);
        out.push({ text: `${k.desc.replace(/ 경험$/, '')} 경험을 구체적으로 말씀해 주세요.`, keywords: [c.name], source: 'competency', expId: null });
      });
      (app.essays || []).forEach((q) => (q.expIds || []).forEach((id) => {
        const e = state.experiences.find((x) => x.id === id); if (!e) return;
        out.push({ text: `자소서에 쓴 「${e.title.split(' — ')[0]}」에서 다른 선택지는 없었나요? 왜 그 방법을 택했나요?`, keywords: q.keywords || [], source: 'essay', expId: e.id });
        if (!/\d/.test(e.star.result || '')) out.push({ text: `「${e.title.split(' — ')[0]}」의 결과를 수치로 설명할 수 있나요?`, keywords: q.keywords || [], source: 'essay', expId: e.id });
      }));
      return out;
    },
    // 경험 카드를 짧은 STAR 문장으로 (답변 카드·개요용)
    starBrief(e) {
      const first = (t, max) => {
        const s = String(t || '').trim(); if (!s) return '';
        const parts = s.split(/(?<=[.!?。])\s+/); let o = parts[0];
        for (let i = 1; i < parts.length && (o + ' ' + parts[i]).length <= max; i++) o += ' ' + parts[i];
        return o.length > max + 30 ? o.slice(0, max) + '…' : o;
      };
      const st = e.star || {};
      return { situation: first([st.situation, st.task].filter(Boolean).join(' '), 70), action: first(st.action, 90), result: first(st.result, 70) };
    },
    // 짧은 지연으로 AI 응답 흉내
    think(ms = 700) { return new Promise((r) => setTimeout(r, ms)); },
  };

  /* ---------------- UI helpers ---------------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  App.ui = {
    esc,
    keywordChip(name, matched) { return `<span class="kw${matched ? ' is-match' : ''}" data-kw="${esc(name)}">${esc(name)}</span>`; },
    // 프로젝트 기간은 어디서나 이 모양: 진행 중이면 「2026.09.07 ~」, 끝났으면 「2026.09.07 ~ 2026.12.15」. 상태 배지는 따로 두지 않는다
    period(p) { const f = (s) => s.replace(/-/g, '.'); return `${f(p.start)} ~${p.end ? ` ${f(p.end)}` : ''}`; },
    // 날짜도 어디서나 2026.09.07 (시각이 붙어 있으면 뗀다)
    date(s) { return String(s || '').slice(0, 10).replace(/-/g, '.'); },
    // 어느 프로젝트의 카드인지 — 경험 카드가 보이는 모든 곳에 붙인다. opts.link 면 프로젝트로 가는 링크
    projChip(projectId, opts = {}) {
      const p = App.store.getProject(projectId); const a = p ? null : App.store.getArchived(projectId); const name = p ? p.title : a ? a.project.title : '지워진 프로젝트';
      return opts.link && p ? `<a class="proj-chip" href="#/vault/p/${encodeURIComponent(p.id)}">${App.icon('folder', 15)}<span>${esc(name)}</span></a>` : `<span class="proj-chip">${App.icon('folder', 15)}<span>${esc(name)}</span></span>`;
    },
    // 경험 카드 (Figma EXPERIENCE00). 클릭 시 상세로 이동. 기간은 카드가 속한 프로젝트의 기간이다. opts: { matched:[강조할 역량], period:false 면 기간을 숨긴다(프로젝트 화면) }. 놓는 곳은 .exp-grid
    expCard(e, opts = {}) {
      const kws = e.keywords.slice(0, 4).map((k) => `<span class="exp-kw${(opts.matched || []).includes(k) ? ' is-match' : ''}"># ${esc(k)}</span>`);
      const rows = [kws.slice(0, 2), kws.slice(2)].filter((r) => r.length).map((r) => `<div class="exp-kw-row">${r.join('')}</div>`).join('');
      const p = App.store.getProject(e.projectId);
      return `<article class="exp-card${this.cardTone(e.keywords)}" data-href="#/card/${e.id}">
        <div class="exp-card-face"><a class="exp-card-title${e.title.length <= 7 ? ' is-short' : ''}" href="#/card/${e.id}">${esc(e.title)}</a>
          <span class="exp-card-glow"></span>${this.character(e.keywords, 'exp-card-char')}<div class="exp-card-kws">${rows}</div></div>
        <div class="exp-card-top"><span class="proj-chip"><img src="assets/figma/folder-orange.svg" width="11" height="10" alt="" /><span>${esc(p ? p.title : '지워진 프로젝트')}</span></span>${opts.period === false || !p ? '' : `<span class="exp-card-period" title="프로젝트 기간">${esc(this.period(p.period))}</span>`}</div>
        <p class="exp-card-sum">${esc(e.resumeLine || e.star.situation)}</p>
      </article>`;
    },
    // 캐릭터: 첫 역량이 「분석적 사고」면 돋보기를 든 보라, 그 밖에는 퍼즐을 든 파랑
    character(keywords, cls = '') { return `<img class="${cls}" src="assets/figma/character-${this.cardTone(keywords) ? 'purple' : 'blue'}.png" alt="" />`; },
    // 경험 카드의 빛깔은 캐릭터를 따른다. 카드를 그리는 요소의 class 에 붙인다
    cardTone(keywords) { return (keywords || [])[0] === '분석적 사고' ? ' is-violet' : ''; },
    // 프로젝트 폴더 (Figma PROJECT00). 레포는 프로젝트에 연결하므로 GitHub 로고는 여기에만 (경험 카드에는 두지 않는다). 놓는 곳은 .folder-grid. 메뉴 버튼은 data-act="edit|archive|remove" data-id
    projectFolder(p) {
      const href = `#/vault/p/${encodeURIComponent(p.id)}`; const repos = p.repos; const id = esc(p.id);
      const act = (a, icon, label, cls = '') => `<button type="button" class="${cls}" data-act="${a}" data-id="${id}">${App.icon(icon, 16)}${label}</button>`;
      return `<article class="folder" data-href="${href}"><span class="folder-count">카드 ${App.store.cardsOf(p.id).length}장</span>
        <img class="folder-shape" src="assets/figma/folder-shape.svg" alt="" /><span class="tag tag-cat">${esc(p.category)}</span>
        <div class="folder-body"><a class="folder-name" href="${href}" title="${esc(p.title)}">${esc(p.title)}</a><span class="folder-period">${esc(this.period(p.period))}</span></div>
        ${repos.length ? `<span class="folder-repo"><img src="assets/figma/github-fill.svg" width="16" height="16" alt="GitHub 레포" /><span class="truncate">${esc(repos[0].owner)}/${esc(repos[0].name)}</span>${repos.length > 1 ? `<span>외 ${repos.length - 1}개</span>` : ''}</span>` : ''}
        <div class="menu"><button type="button" class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(p.title)} 메뉴"><img src="assets/figma/more-vertical.svg" width="16" height="16" alt="" /></button>
          <div class="menu-list">${act('edit', 'edit', '수정')}${act('archive', 'archive', '보관함으로 옮기기')}<hr>${act('remove', 'trash', '삭제하기', 'is-danger')}</div></div></article>`;
    },
    // 고르는 칩 한 줄. items: [{ v, label }] → button[data-pill]. 넘치면 양쪽 화살표로 넘긴다 (pillRowMount 를 함께 부른다)
    pillRow(items, cur, label) {
      return `<div class="pill-row" role="group" aria-label="${esc(label)}"><div class="pill-track">${items.map((x) => `<button type="button" class="pill${x.v === cur ? ' is-on' : ''}" data-pill="${esc(x.v)}" aria-pressed="${x.v === cur}">${esc(x.label)}</button>`).join('')}</div><div class="pill-arrows"><button type="button" class="pill-arrow is-prev" aria-label="이전 칩 보기"><img src="assets/figma/chevron-right.svg" width="20" height="20" alt="" /></button><button type="button" class="pill-arrow" aria-label="다음 칩 보기"><img src="assets/figma/chevron-right.svg" width="20" height="20" alt="" /></button></div></div>`;
    },
    pillRowMount(root, onPick) {
      const row = root.querySelector('.pill-row'); if (!row) return () => {};
      const track = row.querySelector('.pill-track'); const arrows = row.querySelector('.pill-arrows'); const [prev, next] = arrows.children;
      // 넘칠 때만 양쪽 화살표를 보인다. 더 갈 곳이 없는 쪽은 흐리게 (포커스를 잃지 않게 disabled 대신 aria-disabled)
      const sync = () => {
        arrows.hidden = track.scrollWidth <= row.clientWidth + 6;
        prev.setAttribute('aria-disabled', String(track.scrollLeft <= 4)); next.setAttribute('aria-disabled', String(track.scrollLeft + track.clientWidth >= track.scrollWidth - 4));
      };
      prev.onclick = () => { track.scrollLeft -= track.clientWidth * 0.8; }; next.onclick = () => { track.scrollLeft += track.clientWidth * 0.8; };
      track.onscroll = sync; window.addEventListener('resize', sync);
      track.onclick = (ev) => {
        const b = ev.target.closest('[data-pill]'); if (!b) return;
        track.querySelectorAll('[data-pill]').forEach((x) => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); }); onPick(b.dataset.pill);
      };
      const on = track.querySelector('.is-on'); if (on && on.offsetLeft + on.offsetWidth > track.clientWidth) track.scrollLeft = on.offsetLeft - 40;
      sync(); return () => window.removeEventListener('resize', sync);
    },
    // 쪽 번호: button[data-page]. 한 쪽뿐이면 그리지 않는다
    pager(page, total) {
      if (total < 2) return ''; const from = Math.max(1, Math.min(page - 2, total - 4)); const nums = []; for (let i = from; i <= Math.min(total, from + 4); i += 1) nums.push(i);
      const arrow = (cls, to, img, label, off) => `<button type="button" class="${cls}" data-page="${to}" aria-label="${label}" ${off ? 'disabled' : ''}><img src="assets/figma/${img}.svg" width="40" height="40" alt="" /></button>`;
      return `<nav class="pager" aria-label="쪽">${arrow('is-prev', page - 1, page === 1 ? 'page-prev' : 'page-next', '이전 쪽', page === 1)}${nums.map((n) => `<button type="button" data-page="${n}" aria-label="${n}쪽" ${n === page ? 'aria-current="page"' : ''}>${n}</button>`).join('')}${arrow(page === total ? 'is-last' : '', page + 1, page === total ? 'page-prev' : 'page-next', '다음 쪽', page === total)}</nav>`;
    },
    // GitHub 근거 (경험 카드 · GitHub 초안): { counts: 커밋·PR·코드 수, body: 상세 } | 없으면 null
    evidence(x) {
      const ev = x || {}; const sample = !!(window.SEED.repoSamples || {})[String(ev.repo || '').toLowerCase()];
      // 예시 레포는 실제로 없는 주소라서 링크를 걸지 않는다
      const link = (url, html, cls) => (!sample && /^https:\/\//.test(url || '') ? `<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener">${html}</a>` : `<span class="${cls}">${html}</span>`);
      const row = (url, tag, text, date) => link(url, `<b>${esc(tag)}</b><span>${esc(text)}</span><time>${esc(this.date(date))}</time>`, 'cd-ev-row');
      const code = (f) => {
        const hl = new Set(f.hl || []); const start = f.start || 1; const range = f.end && f.end !== start ? `${start}-${f.end}` : start;
        const lines = String(f.code || '').split('\n').map((t, i) => `<span class="cd-code-line${hl.has(start + i) ? ' is-hl' : ''}"><i>${start + i}</i>${esc(t) || ' '}</span>`).join('');
        return `<div class="cd-code">${link(f.url, `${esc(f.path)}:${range}`, 'cd-code-path')}<pre tabindex="0" aria-label="${esc(f.path)}">${lines}</pre></div>`;
      };
      const groups = [
        ['커밋', '개', (ev.commits || []).map((c) => row(c.url, String(c.sha || '').slice(0, 7), c.message, c.date))],
        ['PR', '개', (ev.prs || []).map((p) => row(p.url, '#' + p.number, p.title, p.date))],
        ['코드', '곳', (ev.files || []).map(code)],
      ].filter(([, , items]) => items.length);
      if (!groups.length) return null;
      return {
        counts: groups.map(([l, u, i]) => `<span>${l} ${i.length}${u}</span>`).join(''),
        body: `${ev.repo ? `<p class="meta"><span>${App.icon('github', 15)}${esc(ev.repo)}</span>${sample ? '<span class="tag">예시</span>' : ''}</p>` : ''}${groups.map(([label, , items]) => `<div><h3 class="label">${label}</h3>${items.join('')}</div>`).join('')}`,
      };
    },
    /* 직접 쓰는 칸: <div data-wr> 안에 입력칸 하나와 wrFoot(). 고치면 저장·취소가 켜진다.
       저장을 누르면 입력칸에서 'wr-save' 가 난다(화면이 저장하고 wrSaved). 화면을 떠날 때도 화면이 저장한다 */
    wrFoot(extra = '') { return `<div class="wr-foot">${extra}<span class="subtle wr-state" role="status" data-wr-state></span><button type="button" class="btn btn-sm btn-ghost" data-wr-cancel hidden>취소</button><button type="button" class="btn btn-sm" data-wr-save disabled>저장</button></div>`; },
    wrSync(t, state = '') {
      const box = t && t.closest('[data-wr]'); if (!box) return; const on = t.value !== t.defaultValue; const b = box.querySelector('[data-wr-save]');
      b.disabled = !on; b.classList.toggle('btn-primary', on); box.querySelector('[data-wr-cancel]').hidden = !on; box.querySelector('[data-wr-state]').textContent = on ? '' : state;
    },
    wrSaved(t) { const had = t.closest('[data-wr]').contains(document.activeElement); t.defaultValue = t.value; this.wrSync(t, '저장했어요'); if (had && document.activeElement !== t) t.focus(); },
    // toast(msg, { action:'되돌리기', onAction })
    toast(msg, opts = {}) {
      const root = document.getElementById('toast-root');
      const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.textContent = msg;
      if (opts.action) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = opts.action;
        b.onclick = () => { el.remove(); opts.onAction(); }; el.appendChild(b);
      }
      root.appendChild(el);
      // 마우스나 초점이 올라가 있는 동안은 사라지지 않는다
      const ms = opts.action ? 6000 : 2600; let timer = setTimeout(() => el.remove(), ms);
      const hold = () => clearTimeout(timer); const go = () => { clearTimeout(timer); timer = setTimeout(() => el.remove(), ms); };
      el.addEventListener('pointerenter', hold); el.addEventListener('pointerleave', go); el.addEventListener('focusin', hold); el.addEventListener('focusout', go);
    },
    // 카드가 없는 곳의 단추
    makeCard({ kw = '' } = {}) { return `<button type="button" class="btn btn-primary" data-chat data-chat-kw="${esc(kw)}">${App.icon('chat', 16)}AI 채팅으로 만들기</button>`; },
    // 입력칸 이름 옆의 필수·선택 표시
    REQ: '<span class="pf-req" aria-hidden="true">*</span>', OPT: '<span class="subtle">(선택)</span>',
    // 남은 날 알약 (홈 · 지원 기업). 사흘 안이면 빨강
    dday(day) {
      const S = App.store; const n = Math.round((S.parseDay(day) - S.parseDay(S.localDay())) / 86400000);
      const [text, lv] = n < 0 ? ['마감 지남', 'past'] : [n ? `D-${n}` : '오늘 마감', n <= 3 ? 'urgent' : ''];
      return `<span class="dday" data-lv="${lv}">${text}</span>`;
    },
    // 역량 고르기 (경험 카드 · 자소서 문항 · 면접 질문)
    MAX_KW: 3,
    kwPicker(sel) { return `<div class="ap-kws" data-kwpick>${App.keywords.all().map((k) => `<button type="button" class="kw" data-kwpick-k="${esc(k.name)}" aria-pressed="${(sel || []).includes(k.name)}" title="${esc(k.desc)}">${esc(k.name)}</button>`).join('')}</div>`; },
    // 목표 직무: 버튼으로 고르거나 아래 칸에 적는다. 값은 칸(input)에 있고, 버튼을 눌러도 칸에서 input 이 난다 (app.js)
    JOBS: ['백엔드 개발자', '프론트엔드 개발자', '서비스 기획자', 'PM/PO', '데이터 분석가', 'UX/UI 디자이너', '마케터'],
    jobPicker(id, value, attrs = '') {
      return `<div class="job-pick" data-jobpick><div class="seg" role="group" aria-label="직무 고르기">${this.JOBS.map((j) => `<button type="button" class="seg-btn${j === value ? ' is-on' : ''}" data-job="${esc(j)}" aria-pressed="${j === value}">${esc(j)}</button>`).join('')}</div>
        <input class="input" id="${id}" maxlength="30" placeholder="목록에 없으면 직접 적어 주세요" value="${esc(value)}" ${attrs} /></div>`;
    },
    kwPicked(root) { return [...root.querySelectorAll('[data-kwpick-k][aria-pressed="true"]')].map((b) => b.dataset.kwpickK); },
    // 받침에 맞는 조사를 붙인다: josa('결과', '을', '를') → 결과를
    josa(w, a, b) { const c = String(w).charCodeAt(String(w).length - 1) - 0xac00; return w + (c >= 0 && c <= 11171 && c % 28 === 0 ? b : a); },
    // 입력칸 아래의 오류 글. msg 가 비면 지운다
    fieldError(input, msg) {
      const e = document.getElementById(input.id + '-e'); e.hidden = !msg; e.innerHTML = msg ? `${App.icon('warning', 15)}<span>${esc(msg)}</span>` : ''; if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); if (msg) input.focus();
    },
    // 이름 하나를 바꾸는 창. max: 글자 수 제한. onSave 는 창이 닫힌 뒤에 부른다
    renameModal({ title, label, value, max, onSave }) {
      this.modal({
        title, confirmText: '저장', body: `<div class="field"><label class="label" for="rn-v">${esc(label)}</label><input class="input" id="rn-v" maxlength="${max}" value="${esc(value)}" aria-describedby="rn-v-e" /><p class="field-error" id="rn-v-e" role="alert" hidden></p></div>`,
        onOpen(r) { r.querySelector('#rn-v').select(); },
        onConfirm: (r) => { const i = r.querySelector('#rn-v'); const v = i.value.trim(); if (!v) { this.fieldError(i, `${this.josa(label, '을', '를')} 적어 주세요.`); return false; } setTimeout(() => onSave(v), 0); return true; },
      });
    },
    // 다시 그려서 사라진 초점을 되찾는다: 그대로 있으면 그것, 메뉴 안이었으면 그 메뉴의 단추, 다시 그려졌으면 같은 단추, 없으면 화면 제목
    focusKey(el) {
      if (!el || el === document.body || !el.getAttribute) return null; const menu = el.closest('.menu-list'); const t = menu ? menu.parentElement.querySelector('[aria-haspopup]') : el;
      if (t.id) return { el: t, sel: '#' + CSS.escape(t.id) };
      const sel = t.tagName.toLowerCase() + ['data-act', 'data-do', 'data-ae', 'data-iv', 'data-id', 'data-e', 'data-key', 'data-fk', 'href', 'aria-label'].map((k) => (t.hasAttribute(k) ? `[${k}="${CSS.escape(t.getAttribute(k))}"]` : '')).join('');
      return { el: t, sel: sel.includes('[') ? sel : '' };
    },
    refocus(key) {
      const seen = (x) => x && x.isConnected && x.getClientRects().length && !x.disabled; let t = key && (seen(key.el) ? key.el : key.sel ? document.querySelector('#app ' + key.sel) : null);
      if (!seen(t)) { t = [...document.querySelectorAll('#app h1')].find(seen); if (!t) return; t.tabIndex = -1; }
      t.focus({ preventScroll: true });
    },
    // 지우기 전에 한 번 묻는다. 지우면 되살릴 수 없다. fn 은 창이 닫힌 뒤에 부른다
    // undo: 지운 뒤 알림에서 되돌릴 수 있으면 「되돌릴 수 없어요」를 빼고 묻는다
    confirmRemove({ title, body = '', undo, onConfirm }) {
      this.modal({ title, danger: true, confirmText: '삭제하기', body: `${body}${undo ? '' : '<p>삭제하면 되돌릴 수 없어요.</p>'}`, onConfirm() { setTimeout(onConfirm, 0); return true; } });
    },
    // modal({ title, body(html), confirmText, cancelText, danger, size:'lg', hideCancel, hideConfirm, onConfirm(root)→false 면 닫지 않음(Promise 가능), onOpen(root), onClose })
    modal(o) {
      const root = document.getElementById('modal-root'); const back = this.focusKey(document.activeElement);
      root.innerHTML = `<div class="modal-backdrop"><div class="modal ${o.size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head" id="modal-title">${esc(o.title || '')}</div><div class="modal-body">${o.body || ''}</div>
        ${o.hideCancel && o.hideConfirm ? '' : `<div class="modal-foot">${o.hideCancel ? '' : `<button type="button" class="btn" data-m="cancel">${esc(o.cancelText || '취소')}</button>`}
        ${o.hideConfirm ? '' : `<button type="button" class="btn ${o.danger ? 'btn-danger' : 'btn-primary'}" data-m="ok">${esc(o.confirmText || '확인')}</button>`}</div>`}</div></div>`;
      const box = root.querySelector('.modal'); const me = root.firstElementChild;
      const close = () => { if (root.firstElementChild !== me) return; root.innerHTML = ''; document.removeEventListener('keydown', onKey, true); if (o.onClose) o.onClose(); if (back) this.refocus(back); };
      // 쓰던 내용이 있으면 바깥을 누르거나 Esc 를 눌러도 닫지 않는다
      let wrote = false; const dismiss = () => { if (!wrote) { close(); return; } this.toast('쓰던 내용이 있어요. 닫으려면 「취소」를 눌러 주세요'); };
      const onKey = (ev) => {
        if (root.firstElementChild !== me) { document.removeEventListener('keydown', onKey, true); return; }
        if (ev.key === 'Escape') { if (ev.target.closest && ev.target.closest('.dp')) return; ev.stopPropagation(); dismiss(); return; } // 펼친 달력은 달력이 닫는다
        if (ev.key !== 'Tab') return;
        const f = [...box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter((x) => x.offsetParent !== null); if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); } else if (!box.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
      };
      document.addEventListener('keydown', onKey, true);
      const cancel = root.querySelector('[data-m=cancel]'); const ok = root.querySelector('[data-m=ok]');
      if (cancel) cancel.onclick = close;
      me.onmousedown = (ev) => { if (ev.target === me) { ev.preventDefault(); dismiss(); } };
      if (cancel) box.addEventListener('input', (ev) => { const t = ev.target; if (t.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=search]), [data-date]')) wrote = t.value !== t.defaultValue || wrote; });
      if (ok) ok.onclick = async () => { const r = o.onConfirm && o.onConfirm(root); if (r && r.then) { ok.disabled = true; const v = await r.catch(() => false); ok.disabled = false; if (v !== false) close(); } else if (r !== false) close(); };
      box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing && ok && ev.target.matches('input:not([type=checkbox]):not([type=radio]):not([type=search])') && !ev.target.closest('form')) { ev.preventDefault(); ok.click(); } });
      if (o.onOpen) o.onOpen(root, close);
      if (!box.contains(document.activeElement)) { const f = box.querySelector('input:not([type=checkbox]):not([type=radio]),textarea,select') || (o.danger ? cancel : ok) || cancel; if (f) f.focus(); }
      return close;
    },
    closeModal() { const b = document.querySelector('#modal-root > .modal-backdrop'); if (b) document.getElementById('modal-root').innerHTML = ''; },
  };

  /* ---------------- Router ---------------- */
  // 화면 등록: App.screens.<name> = { title, layout?: 'shell'|'full', render(params) => html, mount?(root, params) => cleanupFn? }
  App.screens = App.screens || {};
  App.routes = [
    ['#/login', 'login'], ['#/onboarding', 'onboarding'], ['#/home', 'home'],
    // AI 채팅: 프로젝트마다 여러 채팅방. #/chat/new?project=&card=&kw=&text=&github=1 은 새 채팅 (card: 오른쪽에서 먼저 펼칠 카드 · github=1: GitHub 에서 이야깃거리 찾기부터)
    ['#/chat/:room', 'chat'], ['#/chat', 'chat'],
    // 프로젝트는 경험 위키 안의 묶음 페이지. /github 는 연결한 레포를 분석해 이 프로젝트의 경험 카드를 만드는 화면
    ['#/vault/p/:id/github', 'projectGithub'], ['#/vault/p/:id', 'projects'], ['#/vault', 'vault'], ['#/timeline', 'timeline'], ['#/card/:id', 'card'],
    ['#/apply/:id/:tab', 'apply'], ['#/apply/:id', 'apply'], ['#/apply', 'apply'],
    ['#/settings', 'settings'], ['#/github', 'github'], ['#/resume', 'resume'], ['#/resume/:id', 'resume'], ['#/archive', 'archive'],
  ];
  // 채팅 시작: AI 채팅의 새 채팅을 연다. { projectId, cardId(오른쪽에서 이 카드를 펼쳐 두고 시작), keyword(이 역량 경험 찾기), text, github }
  App.startChat = ({ projectId = '', cardId = '', keyword = '', text = '', github = false } = {}) => {
    const card = cardId && App.store.get(cardId); if (card) projectId = card.projectId;
    const q = new URLSearchParams(); if (projectId) q.set('project', projectId); if (card) q.set('card', card.id); if (keyword) q.set('kw', keyword); if (text) q.set('text', text); if (github) q.set('github', '1');
    const s = q.toString(); App.navigate('#/chat/new' + (s ? '?' + s : ''));
  };
  App.navigate = (hash) => { if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = hash; };
  App.matchRoute = function (hash) {
    const [path, qs] = (hash || '#/home').split('?');
    const query = Object.fromEntries(new URLSearchParams(qs || ''));
    for (const [pattern, name] of App.routes) {
      const pp = pattern.split('/'), hp = path.split('/');
      if (pp.length !== hp.length) continue;
      const params = {}; let ok = true;
      pp.forEach((seg, i) => { if (seg.startsWith(':')) { try { params[seg.slice(1)] = decodeURIComponent(hp[i]); } catch (e) { ok = false; } } else if (seg !== hp[i]) ok = false; });
      if (ok) return { name, params: Object.assign(params, query) };
    }
    return { name: path === '#/' ? 'home' : 'notfound', params: query };
  };
})(window.App);