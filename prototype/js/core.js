/* App core: store, router, ui helpers, mock AI. 모든 화면이 이 API만 사용한다. */
window.App = window.App || {};
(function (App) {
  // v14: 대화방은 프로젝트의 것 (chat.cardId 없음, focus 로 오른쪽 카드를 펼친다)
  // v13: 계정별 저장 · 휴지통 · 카드의 이력서 한 줄(resumeLine) · 자소서 여러 카드(expIds)와 본문(answer) · 지원 기업의 역량 맵 제거
  const dataKey = (accountId) => `rewrite-proto-v14:${accountId}`;
  const TRASH_DAYS = 30;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  // 프로젝트 카테고리 13개 고정 (docs/requirements.md 5.0). 새로 만들 수 없다. 카테고리별 입력 항목은 js/project-form.js
  App.categories = ['직장', '인턴', '아르바이트', '공모전 및 대회', '대외활동', '동아리', '학업', '스터디 및 교육', '사이드 프로젝트', '봉사 활동', '해외 경험', '창업 및 프리랜서', '기타'];
  // 예전에 저장한 프로젝트를 지금 모양으로: 목록 밖 카테고리 → 예시는 시드 값, 나머지는 기타 · 맡은 역할(role) → 개요에 옮겨 적는다
  function fixProject(p, demo) {
    const seed = (demo && window.SEED.projects.find((x) => x.id === p.id)) || null;
    if (p.category === '봉사활동') p.category = '봉사 활동';
    if (!App.categories.includes(p.category)) p.category = (seed && seed.category) || '기타';
    if (!p.details) { p.details = clone((seed && seed.details) || {}); p.stack = clone((seed && seed.stack) || []); if (p.role && !seed) p.summary = [p.summary, `맡은 역할: ${p.role}`].filter(Boolean).join('\n'); }
    if (!p.stack) p.stack = [];
    // 달까지만 있던 예시 기간은 시드의 날짜로 (사용자가 달을 바꿨으면 그대로)
    if (seed && p.period) ['start', 'end'].forEach((k) => { if (/^\d{4}-\d{2}$/.test(p.period[k] || '') && String(seed.period[k]).startsWith(p.period[k])) p.period[k] = seed.period[k]; });
    delete p.role;
  }

  /* ---------------- Store ---------------- */
  const blank = (me) => ({ user: { name: (me && me.name) || '', email: (me && me.email) || '', targetJob: '', onboarded: false }, projects: [], experiences: [], chats: [], github: null, applications: [], resume: Object.assign(EMPTY_RESUME(), { profile: Object.assign(EMPTY_RESUME().profile, { name: (me && me.name) || '', email: (me && me.email) || '' }) }), trash: [] });
  let owner = null; // 지금 state 가 누구의 것인지 (다른 탭에서 계정이 바뀐 뒤 남의 저장소에 쓰지 않도록)
  function load() {
    const me = App.auth.current(); owner = me ? me.id : null;
    if (!me) return blank(null);
    let s = null;
    try { const raw = localStorage.getItem(dataKey(me.id)); if (raw) s = JSON.parse(raw); } catch (e) { /* ignore */ }
    if (!s && me.demo) { const d = clone(window.SEED); s = { user: Object.assign(d.user, { email: me.email }), projects: d.projects, experiences: d.experiences, chats: d.chats, github: d.github || null, applications: d.applications, resume: d.resume || EMPTY_RESUME(), trash: d.trash || [] }; }
    if (!s) s = blank(me);
    if (me.demo) addLaterSeed(s);
    s.projects.concat((s.trash || []).flatMap((t) => (t.data && t.data.projects) || [])).forEach((p) => fixProject(p, me.demo));
    s.experiences.forEach((e) => { delete e.period; }); // 기간은 프로젝트에만 있다
    s.trash = (s.trash || []).filter((t) => daysLeft(t) > 0); // 기간이 지난 휴지통 항목은 지운다
    return s;
  }
  // 예시 계정: 나중에 더한 예시 대화방(SEED.later)을 이미 저장된 데이터에도 한 번 넣는다. 지운 방은 다시 넣지 않는다 (seeded 에 남긴다)
  function addLaterSeed(s) {
    const later = window.SEED.later || []; s.seeded = s.seeded || [];
    later.forEach((x) => {
      if (s.seeded.includes(x.chat)) return; s.seeded.push(x.chat);
      const c = window.SEED.chats.find((y) => y.id === x.chat);
      if (!c || s.chats.some((y) => y.id === c.id) || !s.projects.some((p) => p.id === c.projectId)) return;
      s.chats.push(clone(c));
      (x.trash || []).forEach((id) => { const t = (window.SEED.trash || []).find((y) => y.id === id); if (t && !(s.trash || []).some((y) => y.id === id)) s.trash = (s.trash || []).concat(clone(t)); });
    });
  }
  function EMPTY_RESUME() { return { profile: { name: '', headline: '', email: '', phone: '', github: '', blog: '', intro: '' }, skills: [], entries: [], versions: [] }; }
  function persist() { const me = App.auth.current(); if (!me || me.id !== owner) return; try { localStorage.setItem(dataKey(me.id), JSON.stringify(state)); } catch (e) { /* ignore */ } }
  let dryRun = false; // S.dry() 안: 바꾼 것을 저장하지도 알리지도 않는다
  function emit() { if (dryRun) return; persist(); }
  // 날짜는 로컬 기준
  const pad2 = (n) => String(n).padStart(2, '0');
  const fmtDay = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const localDay = () => fmtDay(new Date());
  const today = localDay;
  const nowAt = () => { const d = new Date(); return `${fmtDay(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const parseDay = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y || 1970, (m || 1) - 1, d || 1); };
  const daysLeft = (t) => TRASH_DAYS - Math.floor((parseDay(today()) - parseDay(String(t.deletedAt).slice(0, 10))) / 86400000);
  const uid = (p) => p + Math.random().toString(36).slice(2, 8);
  let state = load();
  // 역량은 정해 둔 12개 안에서만 (없는 이름은 버린다)
  const cleanKw = (list) => [...new Set((list || []).filter((k) => window.SEED.keywords.some((x) => x.name === k)))];
  const EMPTY_STAR = () => ({ situation: '', task: '', action: '', result: '' });

  App.store = {
    get state() { return state; },
    projectName(p) { return (p && p.title) || ''; },
    // 로컬 날짜 도우미
    localDay, fmtDay, parseDay,
    touch() { emit(); },
    dataKey,
    // 로그인·로그아웃한 뒤 그 계정의 데이터로 바꾼다
    switchAccount() { state = load(); this._dropRefs(); if (App.auth.current()) emit(); },
    // 다른 탭에서 저장한 내용을 다시 읽는다 (저장하지 않음)
    reload() { state = load(); this._dropRefs(); },

    // ---------------- 경험 카드 (projectId 필수) ----------------
    // 대화방(feed), GitHub 레포 분석(addGithubCards), 직접 만들기(createManual)로 생긴다. 사용자는 카드에서 제목·STAR·역량(edit), 이력서 한 줄(setResumeLine), 회고(setRetrospect)를 직접 고친다
    list() { return state.experiences.slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')); },
    get(id) { return state.experiences.find((e) => e.id === id) || null; },
    cardsOf(projectId) { return this.list().filter((e) => e.projectId === projectId); },
    create(partial = {}) {
      const p = this.getProject(partial.projectId); if (!p) return null; // 카드는 반드시 프로젝트 안에
      const exp = Object.assign({
        id: uid('e'), projectId: null, title: '제목 없는 카드', role: this.projectRole(p), summary: '',
        star: EMPTY_STAR(), resumeLine: '', retrospect: '', keywords: [], source: 'chat', evidence: null, createdAt: today(), updatedAt: today(),
      }, clone(partial)); delete exp.period; // 기간은 프로젝트에만 있다
      exp.star = Object.assign(EMPTY_STAR(), exp.star); exp.keywords = cleanKw(exp.keywords);
        if (!exp.resumeLine && App.ai.starFilled(exp)) exp.resumeLine = App.ai.resumeLine(exp);
      state.experiences.push(exp); p.updatedAt = today();
      emit(); return exp;
    },
    // 직접 만들기: AI 없이 제목만으로 빈 카드를 만든다. 나머지는 카드에서 직접 쓴다
    createManual(projectId, title) { return this.create({ projectId, title, titled: true, source: 'manual' }); },
    // 카드에서 직접 고치기 — patch: { title?, star?: { situation… }, keywords? }
    // rev 를 바꿔서 대화방의 「되돌리기」가 직접 고친 것을 덮지 않게 한다. 이력서 한 줄은 따로(setResumeLine)
    edit(id, patch = {}) {
      const e = this.get(id); if (!e) return null;
      if (patch.title != null && patch.title.trim()) { e.title = patch.title.trim(); e.titled = true; }
      if (patch.star) Object.keys(EMPTY_STAR()).forEach((k) => { if (patch.star[k] != null) e.star[k] = String(patch.star[k]).trim(); });
      if (patch.keywords) e.keywords = cleanKw(patch.keywords);
      e.rev = uid('r'); e.updatedAt = today(); const p = this.getProject(e.projectId); if (p) p.updatedAt = today();
      emit(); return e;
    },
    // 회고: 사용자가 직접 쓰는 글. AI 는 읽어서 고치지 않는다
    setRetrospect(id, text) { const e = this.get(id); if (!e) return null; e.retrospect = String(text || '').trim(); emit(); return e; },
    // 이력서 한 줄: 사용자가 고치면 그대로 남는다. 마스터 이력서에 담긴(직접 고치지 않은) 줄도 같이 바뀐다
    setResumeLine(id, text) {
      const e = this.get(id); if (!e) return null;
      if (!e.resumeLineEdited) e.aiLine = e.resumeLine; // 되돌릴 AI 문장
      e.resumeLine = String(text || '').trim().replace(/\s+/g, ' '); e.resumeLineEdited = true; this._syncLine(e); emit(); return e;
    },
    _syncLine(e) { if (e.resumeLine) state.resume.entries.forEach((en) => en.bullets.forEach((b) => { if (b.source && b.source.type === 'card' && b.source.expId === e.id && !b.edited) b.text = e.resumeLine; })); },
    // 경험 카드를 휴지통으로. 대화방은 프로젝트의 것이라 그대로 남는다
    remove(id) {
      const e = this.get(id); if (!e) return null;
      state.experiences = state.experiences.filter((x) => x.id !== id);
      state.chats.forEach((c) => { if (c.focus === id) c.focus = null; if (c.last && c.last.cardId === id) c.last = null; });
      return this._toTrash('card', e.title, e.projectId, { experiences: [e] });
    },
    // 완전히 지워진 카드를 가리키던 채팅·지원 기업 연결을 푼다 (휴지통에 있는 카드는 되살릴 수 있으므로 남겨 둔다)
    _dropRefs() {
      const kept = new Set(state.trash.flatMap((t) => (t.data.experiences || []).map((e) => e.id)));
      const ok = (id) => kept.has(id) || state.experiences.some((e) => e.id === id);
      const chats = state.chats.concat(state.trash.flatMap((t) => t.data.chats || []));
      const apps = state.applications.concat(state.trash.flatMap((t) => t.data.applications || []));
      chats.forEach((c) => { if (c.focus && !ok(c.focus)) c.focus = null; });
      apps.forEach((a) => {
        (a.essays || []).forEach((q) => { q.expIds = (q.expIds || []).filter(ok); });
        (a.interview || []).forEach((q) => { if (q.expId && !ok(q.expId)) q.expId = null; });
      });
    },

    // ---------------- 휴지통 ----------------
    // state.trash = [{ id, type:'project'|'chat'|'card'|'app', title, projectId, deletedAt, data:{ projects?, chats?, experiences?, applications? } }]
    // 프로젝트를 버리면 그 안의 채팅·경험 카드가 한 묶음으로 들어간다. 30일이 지나면 저절로 지워진다
    TRASH_DAYS, daysLeft,
    trash() { return state.trash.slice().reverse().sort((a, b) => b.deletedAt.localeCompare(a.deletedAt)); },
    getTrash(id) { return state.trash.find((t) => t.id === id) || null; },
    _toTrash(type, title, projectId, data) { const t = { id: uid('t'), type, title, projectId: projectId || null, deletedAt: nowAt(), data: clone(data) }; state.trash.push(t); emit(); return t; },
    // 되살리기. 속한 프로젝트도 휴지통에 있으면 함께 되살린다 → { hash: 되살린 것의 주소, withProject: 함께 되살린 프로젝트 이름 }
    restore(id) {
      const t = this.getTrash(id); if (!t) return null; let withProject = '';
      if (t.type !== 'project' && t.projectId && !this.getProject(t.projectId)) {
        const pt = state.trash.find((x) => x.type === 'project' && x.projectId === t.projectId); if (!pt) return null;
        this.restore(pt.id); withProject = pt.title;
      }
      const d = t.data;
      (d.projects || []).forEach((p) => { p.repos = (p.repos || []).filter((r) => !this.projectOfRepo(r.owner, r.name)); state.projects.push(p); });
      state.chats.push(...(d.chats || [])); state.experiences.push(...(d.experiences || [])); state.applications.push(...(d.applications || []));
      state.trash = state.trash.filter((x) => x.id !== id); emit();
      const one = { project: () => '#/vault/p/' + d.projects[0].id, chat: () => '#/chat/' + d.chats[0].id, card: () => '#/card/' + d.experiences[0].id, app: () => '#/apply/' + d.applications[0].id }[t.type]();
      return { hash: one, withProject };
    },
    // 완전 삭제. 프로젝트를 완전히 지우면 그 프로젝트에서 따로 버린 채팅·카드도 함께 지운다
    purge(id) {
      const t = this.getTrash(id); if (!t) return;
      state.trash = state.trash.filter((x) => x.id !== id && !(t.type === 'project' && x.projectId === t.projectId));
      this._dropRefs(); emit();
    },
    emptyTrash() { state.trash = []; this._dropRefs(); emit(); },

    // ---------------- 프로젝트 (해커톤·팀과제·알바·스터디도 모두 프로젝트). status: ongoing | done ----------------
    // details: 카테고리별 추가 항목 · stack: 기술 스택. 항목 이름은 js/project-form.js
    projectRole(p) { const d = (p && p.details) || {}; return d.job || d.task || ''; },
    projectOrg(p) { const d = (p && p.details) || {}; return d.company || d.workplace || d.host || d.club || d.school || d.edu || d.place || ''; },
    projects() { return state.projects.slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')); },
    getProject(id) { return state.projects.find((p) => p.id === id) || null; },
    createProject(partial = {}) {
      const p = Object.assign({
        id: uid('p'), title: '', category: '기타', period: { start: '', end: '' }, status: 'ongoing', summary: '', details: {}, stack: [], repos: [], createdAt: today(), updatedAt: today(),
      }, clone(partial));
      state.projects.push(p); emit(); return p;
    },
    updateProject(id, patch) { const p = this.getProject(id); if (!p) return null; Object.assign(p, clone(patch), { updatedAt: today() }); emit(); return p; },
    // 완료: 종료일이 비어 있으면 오늘로 적는다 (시작일을 모르면 비워 둔다). 다시 진행하면 종료일을 지운다
    setProjectDone(id, done) {
      const p = this.getProject(id); if (!p) return null; const { start = '', end = '' } = p.period || {}; const now = today();
      return this.updateProject(id, { status: done ? 'done' : 'ongoing', period: { start, end: !done ? '' : end || (start && (start > now ? start : now)) } });
    },
    // 프로젝트를 휴지통으로 (그 안의 채팅·경험 카드까지 한 묶음)
    removeProject(id) {
      const p = this.getProject(id); if (!p) return null;
      const mine = (x) => x.projectId === id;
      const data = { projects: [p], chats: state.chats.filter(mine), experiences: state.experiences.filter(mine) };
      state.projects = state.projects.filter((x) => x.id !== id); state.chats = state.chats.filter((x) => !mine(x)); state.experiences = state.experiences.filter((x) => !mine(x));
      return this._toTrash('project', p.title, id, data);
    },

    // ---------------- 대화방 (프로젝트마다 여러 개. 나누는 기준은 사용자가 정한다) ----------------
    // chat = { id, projectId, title, focus, last?, msgs:[{ id, who:'ai'|'me', text, at, card?, kind?:'github'|'link', stage?, touch? }], createdAt, updatedAt }
    // focus: 오른쪽에서 펼쳐 보는 카드 (사용자가 고르거나, AI 가 방금 고친 카드). 그 프로젝트의 카드는 모두 오른쪽에 보인다
    // msg.card: 그 말이 담긴(me) / 그 말이 묻는(ai) 경험 카드 · ai.touch: { card, created, fields:[...] } 이 답에서 바꾼 카드와 칸
    // me 메시지: done 카드에 담은 말 · command 카드에 담지 않는 말
    rename(chatId, title) { const c = this.getChat(chatId); if (!c || c.daily) return; c.title = title; c.named = true; emit(); },
    chats() { return state.chats.slice().reverse().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')); },
    // 프로젝트의 대화방. 「오늘의 질문」 방(daily)이 늘 맨 위
    chatsOf(projectId) { const l = this.chats().filter((c) => c.projectId === projectId); return l.filter((c) => c.daily).concat(l.filter((c) => !c.daily)); },
    /* 오늘의 질문: 프로젝트마다 고정된 대화방 하나 (이름을 바꾸거나 지울 수 없다). 날마다 AI 가 질문을 하나 남긴다 (App.chat.askToday) */
    dailyOf(projectId) { return state.chats.find((c) => c.daily && c.projectId === projectId) || null; },
    ensureDaily() {
      const miss = state.projects.filter((p) => !this.dailyOf(p.id)); if (!miss.length) return;
      miss.forEach((p) => state.chats.push({ id: uid('c'), projectId: p.id, title: '오늘의 질문', daily: true, focus: null, msgs: [], createdAt: nowAt(), updatedAt: '' }));
      emit();
    },
    // 그날 사용자가 남긴 기록 수: 보낸 말 + 만든 카드 → { 'YYYY-MM-DD': n }
    activity() {
      const out = {}; const add = (day) => { if (day) out[day] = (out[day] || 0) + 1; };
      state.chats.forEach((c) => c.msgs.forEach((m) => { if (m.who === 'me') add(String(m.at || '').slice(0, 10)); }));
      state.experiences.forEach((e) => { if (e.source !== 'chat') add(String(e.createdAt || '').slice(0, 10)); }); // 대화로 만든 카드는 말이 이미 셌다
      return out;
    },
    getChat(id) { return state.chats.find((c) => c.id === id) || null; },
    createChat(partial = {}) {
      const c = Object.assign({ id: uid('c'), projectId: null, title: '새 채팅', focus: null, msgs: [], createdAt: nowAt(), updatedAt: nowAt() }, clone(partial));
      state.chats.push(c); emit(); return c;
    },
    // 오른쪽에서 펼칠 카드 (null 이면 모든 카드)
    setFocus(chatId, cardId) { const c = this.getChat(chatId); if (!c) return; const e = cardId && this.get(cardId); c.focus = e && e.projectId === c.projectId ? cardId : null; emit(); },
    removeChat(id) {
      const c = this.getChat(id); if (!c || c.daily) return null; // 오늘의 질문 방은 지우지 않는다
      state.chats = state.chats.filter((x) => x.id !== id);
      return this._toTrash('chat', c.title, c.projectId, { chats: [c] });
    },
    addMsg(chatId, msg) {
      const c = this.getChat(chatId); if (!c) return null;
      const m = Object.assign({ id: uid('m'), who: 'ai', text: '', at: nowAt() }, clone(msg));
      c.msgs.push(m); c.updatedAt = m.at; emit(); return m;
    },
    updateMsg(chatId, msgId, patch) { const c = this.getChat(chatId); const m = c && c.msgs.find((x) => x.id === msgId); if (!m) return null; Object.assign(m, clone(patch)); emit(); return m; },
    /* 들은 말을 이 프로젝트의 카드 하나에 담는다. cardId 가 없으면 새 카드를 만든다.
       changes: { field, add } 뒤에 덧붙임 | { field, after } 통째로 바꿈 · patch(e): 담은 뒤의 카드로 요약과 이력서 한 줄을 정한다
       담은 카드가 그 방의 focus 가 된다. last 는 마지막으로 담은 일의 앞모습 (무엇이 바뀌었는지 보여 주고 되돌리는 데 쓴다) */
    feed(chatId, { cardId = null, changes = [], keywords, title = '', patch }) {
      const c = this.getChat(chatId); if (!c) return null;
      let e = cardId ? this.get(cardId) : null; if (cardId && (!e || e.projectId !== c.projectId)) return null;
      const before = e ? clone(e) : null;
      if (!e) {
        if (!changes.some((ch) => ch.field in EMPTY_STAR() && ch.add)) return null; // 빈 카드는 만들지 않는다
        e = this.create({ projectId: c.projectId, title: title || '제목 없는 카드', auto: true }); if (!e) return null; // auto: 이력서 한 줄을 이야기에 맞춰 다시 쓴다
      }
      const join = (cur, add) => (cur && cur.trim() ? (cur.includes(add.trim()) ? cur : `${cur.trim()} ${add.trim()}`) : add.trim());
      changes.forEach((ch) => { const o = ch.field in EMPTY_STAR() ? e.star : ['summary', 'role', 'title'].includes(ch.field) ? e : null; if (o) o[ch.field] = ch.add != null ? join(o[ch.field], ch.add) : ch.after; });
      if (keywords) e.keywords = cleanKw(keywords);
      if (patch) patch(e);
      this._syncLine(e);
      e.rev = uid('r'); e.updatedAt = today(); c.last = { cardId: e.id, before, rev: e.rev }; c.focus = e.id;
      const p = this.getProject(c.projectId); if (p) p.updatedAt = today();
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
       → { card, created } | { removed, trash } | { error:'gone'|'changed'|'project' }. 제안한 뒤에 카드가 바뀌었으면 반영하지 않는다 */
    applyProposal(chatId, p) {
      const c = this.getChat(chatId); if (!c) return { error: 'gone' };
      if (p.op === 'delete') { const e = this.get(p.cardId); if (!e) return { error: 'gone' }; return { removed: e, trash: this.remove(e.id) }; }
      if (p.op === 'create') {
        const pr = this.getProject(c.projectId); if (!pr) return { error: 'project' };
        if (this.get(p.after.id)) return { error: 'changed' };
        const e = Object.assign(clone(p.after), { projectId: c.projectId, rev: uid('r'), createdAt: today(), updatedAt: today() });
        state.experiences.push(e); this._syncLine(e); c.last = { cardId: e.id, before: null, rev: e.rev }; c.focus = e.id; pr.updatedAt = today();
        emit(); return { card: e, created: true };
      }
      const i = state.experiences.findIndex((x) => x.id === p.cardId); const cur = state.experiences[i]; if (!cur) return { error: 'gone' };
      if ((cur.rev || '') !== (p.before.rev || '')) return { error: 'changed' };
      const before = clone(cur); const e = Object.assign(clone(p.after), { retrospect: cur.retrospect, rev: uid('r'), updatedAt: today() }); // 회고는 사용자의 글이라 그대로
      state.experiences[i] = e; this._syncLine(e); c.last = { cardId: e.id, before, rev: e.rev }; c.focus = e.id;
      const pr = this.getProject(c.projectId); if (pr) pr.updatedAt = today();
      emit(); return { card: e, created: false };
    },
    // 마지막으로 담은 일만 되돌린다. 그 뒤에 카드가 바뀌었으면 되돌리지 않는다. 새로 만든 카드는 휴지통으로. 회고와 직접 고친 이력서 한 줄은 그대로 둔다
    canRevert(chatId) { const c = this.getChat(chatId); const e = c && c.last && this.get(c.last.cardId); return !!(e && c.last.rev === e.rev); },
    revert(chatId) {
      if (!this.canRevert(chatId)) return null; const c = this.getChat(chatId); const i = state.experiences.findIndex((x) => x.id === c.last.cardId); const cur = state.experiences[i];
      if (!c.last.before) { c.last = null; const t = this.remove(cur.id); return { removed: cur, trash: t }; }
      const line = cur.resumeLineEdited ? { resumeLine: cur.resumeLine, resumeLineEdited: true, aiLine: cur.aiLine } : {};
      state.experiences[i] = Object.assign(clone(c.last.before), { retrospect: cur.retrospect }, line);
      c.last = null; this._syncLine(state.experiences[i]); emit(); return { card: state.experiences[i] };
    },

    // ---------------- GitHub ----------------
    // state.github = { login, name, url, source:'github'|'sample', fetchedAt, owners:[{ login, type:'user'|'org', name, projects:[{ number, title, url }], repos:[{ owner, name, url, description, language, pushedAt, fork }] }] } | null
    github() { return state.github; },
    setGithub(account) { state.github = account ? clone(account) : null; emit(); return state.github; },
    // 이 레포를 연결한 프로젝트
    projectOfRepo(owner, name) { const k = `${owner}/${name}`.toLowerCase(); return state.projects.find((p) => (p.repos || []).some((r) => `${r.owner}/${r.name}`.toLowerCase() === k)) || null; },
    // repo = { owner, name, url, branch, analyzedAt, commits, prs }
    linkRepo(projectId, repo) {
      const p = this.getProject(projectId); if (!p) return null;
      const k = `${repo.owner}/${repo.name}`.toLowerCase();
      state.projects.forEach((x) => { if (x.id !== projectId) x.repos = (x.repos || []).filter((r) => `${r.owner}/${r.name}`.toLowerCase() !== k); });
      p.repos = p.repos || []; const cur = p.repos.find((r) => `${r.owner}/${r.name}`.toLowerCase() === k);
      if (cur) Object.assign(cur, clone(repo)); else p.repos.push(clone(repo));
      p.updatedAt = today(); emit(); return p;
    },
    unlinkRepo(projectId, owner, name) {
      const p = this.getProject(projectId); if (!p) return null; const k = `${owner}/${name}`.toLowerCase();
      p.repos = (p.repos || []).filter((r) => `${r.owner}/${r.name}`.toLowerCase() !== k); emit(); return p;
    },
    // GitHub 레포로 프로젝트 만들기: values 는 입력 폼의 값(이름의 기본값은 레포 이름). 이미 이 레포를 연결한 프로젝트가 있으면 그 프로젝트를 돌려준다
    createProjectFromRepo(repo, values) {
      const cur = this.projectOfRepo(repo.owner, repo.name); if (cur) return cur;
      const p = this.createProject(Object.assign({ title: repo.name }, values));
      this.linkRepo(p.id, { owner: repo.owner, name: repo.name, url: repo.url, branch: repo.branch || '' });
      return this.getProject(p.id);
    },
    // 레포 분석 결과(STAR 초안) → 경험 카드. drafts: [{ key, title, summary, star, keywords, period?, role?, evidence }]. key 가 같은 카드가 이미 있으면 건너뛴다
    addGithubCards(projectId, drafts) {
      // 같은 작업으로 만든 카드가 휴지통에 있으면 새로 만들지 않고 되살린다
      const made = drafts.filter((d) => !this.cardByKey(d.key)).map((d) => {
        const t = state.trash.find((x) => x.type === 'card' && x.projectId === projectId && x.data.experiences.some((e) => e.key === d.key || ((e.evidence || {}).keys || []).includes(d.key)));
        if (t) { this.restore(t.id); return this.get(t.data.experiences[0].id); }
        const { trashed, ...draft } = d; return this.create(Object.assign(draft, { projectId, source: 'github' }));
      }).filter(Boolean);
      // 기간을 비워 둔 프로젝트는 커밋·PR 의 기간으로 채운다. 마지막 작업이 두 달보다 오래됐으면 끝난 프로젝트
      const p = this.getProject(projectId);
      if (p && made.length && !(p.period && p.period.start)) {
        const ms = drafts.map((d) => d.period).filter((x) => x && x.start); const starts = ms.map((m) => m.start).sort(); const last = ms.map((m) => m.end || m.start).sort().pop() || '';
        const d = new Date(); d.setMonth(d.getMonth() - 2); const old = last && last < fmtDay(d).slice(0, 7);
        this.updateProject(projectId, { period: { start: starts[0] || '', end: old ? last : '' }, status: old ? 'done' : 'ongoing' });
      }
      return made;
    },
    cardByKey(key) { return (key && state.experiences.find((e) => e.key === key || (e.evidence && (e.evidence.keys || []).includes(key)))) || null; },

    // 지원 기업 (기업 + 직무 단위로 자소서·면접 준비를 따로 관리)
    // essay = { id, text, limit, keywords, expIds:[고른 경험 카드], answer:'자소서 본문', note } · interview = { id, text, keywords, source, expId, note, checked }
    // status: preparing(지원 준비중) | applied(지원 완료) | passed(합격) | failed(불합격)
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
    removeApp(id) { const a = this.getApp(id); if (!a) return null; state.applications = state.applications.filter((x) => x.id !== id); return this._toTrash('app', a.company, null, { applications: [a] }); },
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
    // ---------------- 마스터 이력서 (state.resume) ----------------
    // 이력서에 쓸 수 있는 모든 재료가 쌓이는 곳. included=true 인 것만 '현재 이력서'에 보인다.
    // entry = { id, section:'project'|'career'|'activity'|'education'|'award', title, org, period:{start,end}, role, projectId?, included, order, bullets:[Bullet] }
    // Bullet = { id, text, edited?(이력서에서 직접 고침), included, addedAt, source:{ type:'card'|'manual', projectId?, expId? } }
    // skill = { id, name, group:'언어'|'프레임워크·라이브러리'|'DB·인프라'|'도구·협업', included, source? }
    // version = { id, name, note, savedAt, snapshot:{profile,skills,entries} }
    resume() { return state.resume; },
    resumeBullets() { return state.resume.entries.flatMap((e) => e.bullets.map((b) => Object.assign({ entryId: e.id }, b))); },
    updateResumeProfile(patch) { Object.assign(state.resume.profile, clone(patch)); emit(); },
    resumeEntry(id) { return state.resume.entries.find((e) => e.id === id) || null; },
    addResumeEntry(partial = {}) {
      const e = Object.assign({ id: uid('re'), section: 'project', title: '', org: '', period: { start: '', end: '' }, role: '', projectId: null, included: true, order: state.resume.entries.length, bullets: [] }, clone(partial));
      state.resume.entries.push(e); emit(); return e;
    },
    updateResumeEntry(id, patch) { const e = this.resumeEntry(id); if (!e) return null; Object.assign(e, clone(patch)); emit(); return e; },
    removeResumeEntry(id) {
      const e = this.resumeEntry(id); if (!e) return;
      state.resume.entries = state.resume.entries.filter((x) => x.id !== id); emit();
    },
    reorderResumeEntries(orderIds) { orderIds.forEach((id, i) => { const e = this.resumeEntry(id); if (e) e.order = i; }); emit(); },
    // items: [{ text, source }] → 이력서 항목에 bullet 으로 추가. 같은 경험 카드(expId)는 중복 추가하지 않는다
    addResumeBullets(entryId, items) {
      const e = this.resumeEntry(entryId); if (!e) return null;
      items.forEach((it) => {
        const src = clone(it.source || { type: 'manual' });
        if (src.expId && e.bullets.some((b) => b.source && b.source.expId === src.expId)) return;
        e.bullets.push({ id: uid('rb'), text: it.text, included: it.included !== false, addedAt: localDay(), source: src });
      });
      emit(); return e;
    },
    updateResumeBullet(entryId, bulletId, patch) {
      const e = this.resumeEntry(entryId); const b = e && e.bullets.find((x) => x.id === bulletId); if (!b) return null;
      Object.assign(b, clone(patch)); emit(); return b;
    },
    removeResumeBullet(entryId, bulletId) {
      const e = this.resumeEntry(entryId); if (!e) return;
      e.bullets = e.bullets.filter((x) => x.id !== bulletId); emit();
    },
    reorderResumeBullets(entryId, orderIds) {
      const e = this.resumeEntry(entryId); if (!e) return;
      e.bullets.sort((a, b) => orderIds.indexOf(a.id) - orderIds.indexOf(b.id)); emit();
    },
    skillGroup(name) {
      const n = String(name).toLowerCase();
      if (/^(java|kotlin|javascript|typescript|python|go|c\+\+|c#|c|rust|swift|sql)$/.test(n)) return '언어';
      if (/(mysql|postgres|redis|mongo|docker|kubernetes|aws|gcp|nginx|kafka|elastic|github actions|jenkins|h2|sqlite|firebase)/.test(n)) return 'DB·인프라';
      if (/(git|jira|notion|slack|figma|swagger|postman|junit|jest)/.test(n)) return '도구·협업';
      return '프레임워크·라이브러리';
    },
    addSkill(partial) { const s = Object.assign({ id: uid('rs'), name: '', group: '프레임워크·라이브러리', included: true, source: { type: 'manual' } }, clone(partial)); state.resume.skills.push(s); emit(); return s; },
    updateSkill(id, patch) { const s = state.resume.skills.find((x) => x.id === id); if (!s) return; Object.assign(s, clone(patch)); emit(); },
    removeSkill(id) { state.resume.skills = state.resume.skills.filter((x) => x.id !== id); emit(); },
    // 버전: 현재 이력서(포함 상태 포함) 스냅숏
    saveResumeVersion(name, note = '') {
      const r = state.resume;
      const v = { id: uid('rv'), name: name || `버전 ${r.versions.length + 1}`, note, savedAt: localDay(), snapshot: clone({ profile: r.profile, skills: r.skills, entries: r.entries }) };
      r.versions.unshift(v); emit(); return v;
    },
    restoreResumeVersion(id) {
      const r = state.resume; const v = r.versions.find((x) => x.id === id); if (!v) return;
      Object.assign(r, clone(v.snapshot));
      emit();
    },
    removeResumeVersion(id) { state.resume.versions = state.resume.versions.filter((x) => x.id !== id); emit(); },

    // 사용자
    updateUser(patch) { Object.assign(state.user, patch); if (patch.name) App.auth.rename(patch.name); emit(); },
  };

  App.store._dropRefs();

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
    // 경험 카드 → 이력서 한 줄 (essay-writer.js 가 제공한다)
    resumeLine(exp) { return exp.summary || exp.title; },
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
  // 프로젝트 상태 태그 (진행중 / 완료)
  
  App.ui = {
    esc,
    keywordChip(name, matched) { return `<span class="kw${matched ? ' is-match' : ''}" data-kw="${esc(name)}">${esc(name)}</span>`; },
    statusTag(status) { return status === 'done' ? '<span class="tag tag-done">완료</span>' : '<span class="tag tag-ongoing">진행중</span>'; },
    period(p) { if (!p || !p.start) return '기간 미입력'; const f = (s) => s.replace(/-/g, '.'); return p.end === p.start ? f(p.start) : `${f(p.start)} ~ ${p.end ? f(p.end) : '진행중'}`; },
    date(s) { const d = parseDay(String(s || '').slice(0, 10)); return s ? `${d.getMonth() + 1}월 ${d.getDate()}일` : ''; },
    // 어느 프로젝트의 카드인지 — 경험 카드가 보이는 모든 곳에 붙인다. opts.link 면 프로젝트로 가는 링크
    projChip(projectId, opts = {}) {
      const p = App.store.getProject(projectId); const pt = p ? null : App.store.trash().find((t) => t.type === 'project' && t.projectId === projectId); const name = p ? p.title : pt ? pt.title : '지워진 프로젝트';
      return opts.link && p ? `<a class="proj-chip" href="#/vault/p/${encodeURIComponent(p.id)}">${App.icon('folder', 15)}<span>${esc(name)}</span></a>` : `<span class="proj-chip">${App.icon('folder', 15)}<span>${esc(name)}</span></span>`;
    },
    // 휴지통에 있는 경험 카드 (없으면 null)
    trashedCard(id) { for (const t of App.store.trash()) { const e = (t.data.experiences || []).find((x) => x.id === id); if (e) return e; } return null; },
    // 휴지통에 있는 카드를 가리킬 때: 어느 프로젝트의 어떤 카드였는지까지
    goneCard(id) { const e = this.trashedCard(id); return e ? `${this.projChip(e.projectId)}<span>${esc(e.title)} (휴지통)</span>` : '<span>지워진 카드</span>'; },
    // 경험 카드 (Figma EXPERIENCE00). 클릭 시 상세로 이동. 기간은 카드가 속한 프로젝트의 기간이다. opts: { matched:[강조할 역량], period:false 면 기간을 숨긴다(프로젝트 화면) }. 놓는 곳은 .exp-grid
    expCard(e, opts = {}) {
      const kws = e.keywords.slice(0, 4).map((k) => `<span class="exp-kw${(opts.matched || []).includes(k) ? ' is-match' : ''}"># ${esc(k)}</span>`);
      const rows = [kws.slice(0, 2), kws.slice(2)].filter((r) => r.length).map((r) => `<div class="exp-kw-row">${r.join('')}</div>`).join('');
      const p = App.store.getProject(e.projectId);
      return `<article class="exp-card" data-href="#/card/${e.id}">
        <div class="exp-card-face"><a class="exp-card-title${e.title.length <= 7 ? ' is-short' : ''}" href="#/card/${e.id}">${esc(e.title)}</a>
          ${e.source === 'github' ? '<span class="exp-src"><img src="assets/figma/github-fill-16.svg" width="16" height="15.6" alt="GitHub에서 만든 카드" /></span>' : ''}
          ${this.character(e.keywords, 'exp-card-char')}<div class="exp-card-kws">${rows}</div></div>
        <div class="exp-card-top"><span class="proj-chip"><img src="assets/figma/folder-orange.svg" width="11" height="10" alt="" /><span>${esc(p ? p.title : '지워진 프로젝트')}</span></span>${opts.period === false || !p || !(p.period || {}).start ? '' : `<span class="exp-card-period" title="프로젝트 기간">${esc(this.period(p.period).replace(' ~ ', '~'))}</span>`}</div>
        <p class="exp-card-sum">${esc(e.resumeLine || e.summary)}</p>
      </article>`;
    },
    // 캐릭터: 첫 역량이 「분석적 사고」면 돋보기를 든 보라, 그 밖에는 퍼즐을 든 파랑
    character(keywords, cls = '') { return `<img class="${cls}" src="assets/figma/character-${(keywords || [])[0] === '분석적 사고' ? 'purple' : 'blue'}.png" alt="" />`; },
    // 프로젝트 폴더 (Figma PROJECT00). 놓는 곳은 .folder-grid. 메뉴 버튼은 data-act="edit|done|reopen|remove" data-id
    projectFolder(p) {
      const href = `#/vault/p/${encodeURIComponent(p.id)}`; const repos = p.repos || []; const id = esc(p.id);
      const act = (a, icon, label, cls = '') => `<button type="button" class="${cls}" data-act="${a}" data-id="${id}">${App.icon(icon, 16)}${label}</button>`;
      return `<article class="folder" data-href="${href}"><span class="folder-count">카드 ${App.store.cardsOf(p.id).length}장</span>
        <img class="folder-shape" src="assets/figma/folder-shape.svg" alt="" /><span class="tag tag-cat">${esc(p.category || '기타')}</span>
        <div class="folder-body"><a class="folder-name" href="${href}" title="${esc(p.title)}">${esc(p.title)}</a><span class="folder-period">${esc(this.period(p.period))}</span></div>
        ${repos.length ? `<span class="folder-repo"><img src="assets/figma/github-fill.svg" alt="" /><span class="truncate">${esc(repos[0].owner)}/${esc(repos[0].name)}</span>${repos.length > 1 ? `<span>외 ${repos.length - 1}개</span>` : ''}</span>` : ''}
        <div class="menu"><button type="button" class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(p.title)} 메뉴"><img src="assets/figma/more-vertical.svg" width="16" height="16" alt="" /></button>
          <div class="menu-list">${act('edit', 'edit', '수정')}${p.status === 'done' ? act('reopen', 'restore', '다시 진행하기') : act('done', 'check', '프로젝트 완료')}<hr>${act('remove', 'trash', '휴지통으로 옮기기', 'is-danger')}</div></div></article>`;
    },
    // 고르는 칩 한 줄. items: [{ v, label }] → button[data-pill]. 넘치면 화살표로 넘긴다 (pillRowMount 를 함께 부른다)
    pillRow(items, cur, label) {
      return `<div class="pill-row" role="group" aria-label="${esc(label)}"><div class="pill-track">${items.map((x) => `<button type="button" class="pill${x.v === cur ? ' is-on' : ''}" data-pill="${esc(x.v)}" aria-pressed="${x.v === cur}">${esc(x.label)}</button>`).join('')}</div><button type="button" class="pill-next" aria-label="칩 더 보기"><img src="assets/figma/chevron-right.svg" width="20" height="20" alt="" /></button></div>`;
    },
    pillRowMount(root, onPick) {
      const row = root.querySelector('.pill-row'); if (!row) return () => {};
      const track = row.querySelector('.pill-track'); const next = row.querySelector('.pill-next');
      const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
      const sync = () => { next.hidden = track.scrollWidth <= row.clientWidth + 6; next.classList.toggle('is-end', !next.hidden && atEnd()); next.setAttribute('aria-label', atEnd() ? '칩 처음으로' : '칩 더 보기'); };
      next.onclick = () => { track.scrollLeft = atEnd() ? 0 : track.scrollLeft + track.clientWidth * 0.8; };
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
      root.appendChild(el); setTimeout(() => el.remove(), opts.action ? 6000 : 2600);
    },
    // 휴지통으로 보낸 뒤 안내 + 되돌리기. entry = App.store.remove*() 가 돌려준 휴지통 항목
    trashed(entry, name, msg) {
      if (!entry) return;
      this.toast(msg || `${name || `「${entry.title}」`} 항목을 휴지통으로 옮겼어요`, { action: '되돌리기', onAction: () => { const r = App.store.restore(entry.id); if (r) { App.navigate(r.hash); App.ui.toast('되돌렸어요'); } } });
    },
    // modal({ title, body(html), confirmText, cancelText, danger, size:'lg', hideCancel, hideConfirm, onConfirm(root)→false 면 닫지 않음(Promise 가능), onOpen(root), onClose })
    modal(o) {
      const root = document.getElementById('modal-root'); const back = document.activeElement;
      root.innerHTML = `<div class="modal-backdrop"><div class="modal ${o.size === 'lg' ? 'modal-lg' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div class="modal-head" id="modal-title">${esc(o.title || '')}</div><div class="modal-body">${o.body || ''}</div>
        ${o.hideCancel && o.hideConfirm ? '' : `<div class="modal-foot">${o.hideCancel ? '' : `<button type="button" class="btn" data-m="cancel">${esc(o.cancelText || '취소')}</button>`}
        ${o.hideConfirm ? '' : `<button type="button" class="btn ${o.danger ? 'btn-danger' : 'btn-primary'}" data-m="ok">${esc(o.confirmText || '확인')}</button>`}</div>`}</div></div>`;
      const box = root.querySelector('.modal'); const me = root.firstElementChild;
      const close = () => { if (root.firstElementChild !== me) return; root.innerHTML = ''; document.removeEventListener('keydown', onKey, true); if (o.onClose) o.onClose(); if (back && back.isConnected && back.focus) back.focus({ preventScroll: true }); };
      const onKey = (ev) => {
        if (root.firstElementChild !== me) { document.removeEventListener('keydown', onKey, true); return; }
        if (ev.key === 'Escape') { ev.stopPropagation(); close(); return; }
        if (ev.key !== 'Tab') return;
        const f = [...box.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')].filter((x) => x.offsetParent !== null); if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); } else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); } else if (!box.contains(document.activeElement)) { ev.preventDefault(); first.focus(); }
      };
      document.addEventListener('keydown', onKey, true);
      const cancel = root.querySelector('[data-m=cancel]'); const ok = root.querySelector('[data-m=ok]');
      if (cancel) cancel.onclick = close;
      me.onmousedown = (ev) => { if (ev.target === me) close(); };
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
    ['#/login', 'login'], ['#/signup', 'signup'], ['#/onboarding', 'onboarding'], ['#/home', 'home'],
    // AI 채팅: 프로젝트마다 여러 채팅방. #/chat/new?project=&card=&kw=&text=&github=1 은 새 채팅 (card: 오른쪽에서 먼저 펼칠 카드 · github=1: GitHub 에서 이야깃거리 찾기부터)
    ['#/chat/:room', 'chat'], ['#/chat', 'chat'],
    // 프로젝트는 경험 위키 안의 묶음 페이지. /github 는 연결한 레포를 분석해 이 프로젝트의 경험 카드를 만드는 화면
    ['#/vault/p/:id/github', 'projectGithub'], ['#/vault/p/:id', 'projects'], ['#/vault', 'vault'], ['#/timeline', 'timeline'], ['#/card/:id', 'card'],
    ['#/apply/:id/:tab', 'apply'], ['#/apply/:id', 'apply'], ['#/apply', 'apply'],
    ['#/settings', 'settings'], ['#/resume', 'resume'], ['#/trash', 'trash'],
  ];
  // 옛 주소 → 새 주소
  App.legacyHash = (hash) => (/^#\/ask(?=\/|\?|$)/.test(hash) ? hash.replace(/^#\/ask/, '#/chat') : /^#\/github/.test(hash) ? '#/vault' : /^#\/apply\/[^/]+\/competency/.test(hash) ? hash.replace(/\/competency.*/, '') : null);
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
    return { name: 'home', params: query };
  };
})(window.App);