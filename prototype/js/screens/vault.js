/* 경험 위키 — #/vault            프로젝트 폴더 (?cat=<카테고리>&page=<쪽>)
              #/vault?view=cards 경험 카드 (?q=<제목>&kw=<역량>&project=<프로젝트 id>&page=<쪽>) */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store;
  const ym = (v) => String(v || '').replace(/-/g, '.');
  const PER = { projects: 12, cards: 8 };

  function readState(params) {
    const kw = App.keywords.has(params.kw) ? params.kw : ''; const q = params.q || '';
    const project = S.getProject(params.project) ? params.project : '';
    return { view: params.view === 'cards' || kw || q || project ? 'cards' : 'projects', kw, q, project, cat: App.categories.includes(params.cat) ? params.cat : '', page: Math.max(1, parseInt(params.page, 10) || 1) };
  }

  // 진행중 태그가 따로 있으므로 기간에 "~ 진행중"을 되풀이하지 않는다. 프로젝트 화면에서 쓴다
  App.ui.projectPeriod = (p) => {
    const { start = '', end = '' } = p.period || {}; if (!start) return '';
    if (end) return start === end ? ym(start) : `${ym(start)} ~ ${ym(end)}`;
    return p.status === 'ongoing' ? `${ym(start)}부터` : ym(start);
  };
  // 한 쪽만큼 자른다. 지운 뒤 쪽이 줄었으면 마지막 쪽으로
  function paged(st, list, draw, cls) {
    const per = PER[st.view]; const total = Math.ceil(list.length / per); st.page = Math.min(st.page, Math.max(1, total));
    return `<div class="${cls}">${list.slice((st.page - 1) * per, st.page * per).map(draw).join('')}</div>${App.ui.pager(st.page, total)}`;
  }

  /* ---------- 프로젝트 ---------- */
  function projectsHTML(st) {
    // 진행중 먼저(최근에 고친 순), 끝난 것은 최근에 끝난 순
    const list = S.projects().filter((p) => !st.cat || p.category === st.cat); const last = (p) => (p.period && p.period.end) || String(p.updatedAt || '');
    const sorted = list.filter((p) => p.status === 'ongoing').concat(list.filter((p) => p.status !== 'ongoing').sort((a, b) => last(b).localeCompare(last(a))));
    if (sorted.length) return paged(st, sorted, (p) => App.ui.projectFolder(p), 'folder-grid');
    return `<div class="empty"><div class="empty-title">${esc(st.cat)} 프로젝트가 아직 없어요</div><button type="button" class="btn" data-act="clear">전체 보기</button></div>`;
  }
  const noProjects = () => `<div class="empty"><div class="empty-title">아직 프로젝트가 없어요</div><p>팀 과제, 동아리, 아르바이트도 프로젝트가 돼요.</p>
    <button type="button" class="btn btn-primary" data-act="new">${App.icon('plus', 16)}새 프로젝트</button></div>`;

  /* ---------- 경험 카드 ---------- */
  function findCards(st) {
    const tokens = st.q.toLowerCase().split(/\s+/).filter(Boolean);
    return S.list().filter((e) => (!st.kw || e.keywords.includes(st.kw)) && (!st.project || e.projectId === st.project) && tokens.every((t) => e.title.toLowerCase().includes(t)));
  }
  function cardsHTML(st) {
    const list = findCards(st);
    if (list.length) return paged(st, list, (e) => App.ui.expCard(e, { matched: st.kw ? [st.kw] : [] }), 'exp-grid');
    const on = st.q || st.kw || st.project;
    return `<div class="empty"><div class="empty-title">${on ? '조건에 맞는 경험 카드가 없어요' : '아직 경험 카드가 없어요'}</div>
      <div class="vt-empty-acts">${on ? '<button type="button" class="btn" data-act="clear">전체 보기</button>' : ''}${!on || st.kw ? `<button type="button" class="btn" data-chat data-chat-project="${esc(st.project)}" data-chat-kw="${esc(st.kw)}">${App.icon('chat', 16)}AI 채팅으로 만들기</button>` : ''}</div></div>`;
  }
  // 새 경험 카드: 카드는 반드시 프로젝트 안에 있으므로 프로젝트를 먼저 고른다
  function openNewCard() {
    App.ui.modal({
      title: '새 경험 카드', confirmText: '다음',
      body: `<div class="field"><label class="label" for="nc-project">프로젝트</label><select class="select" id="nc-project">${S.projects().map((p) => `<option value="${esc(p.id)}">${esc(p.title)}</option>`).join('')}</select></div>
        <div class="field" role="radiogroup" aria-label="만드는 방법"><label class="choice"><input type="radio" name="nc-how" value="chat" checked /><span class="choice-main"><span class="choice-title">AI 채팅으로 만들기</span><span class="choice-sub">AI와 이야기하면 카드가 채워져요.</span></span></label>
        <label class="choice"><input type="radio" name="nc-how" value="manual" /><span class="choice-main"><span class="choice-title">직접 만들기</span><span class="choice-sub">제목부터 하나씩 직접 써요.</span></span></label></div>`,
      onConfirm(r) {
        const id = r.querySelector('#nc-project').value; const how = r.querySelector('[name=nc-how]:checked').value;
        setTimeout(() => (how === 'chat' ? App.startChat({ projectId: id, cardId: '', keyword: '', github: false }) : App.ui.openManualCard(id)), 0); return true;
      },
    });
  }

  const listHTML = (st) => (st.view === 'cards' ? cardsHTML(st) : projectsHTML(st));
  function filterHTML(st) {
    if (st.view === 'projects') return `<div class="vt-filter">${App.ui.pillRow([{ v: '', label: '전체' }].concat(App.categories.map((c) => ({ v: c, label: c }))), st.cat, '프로젝트 카테고리')}</div>`;
    const p = S.getProject(st.project);
    return `<div class="vt-filter vt-filter-cards">${App.ui.pillRow([{ v: '', label: '전체' }].concat(App.keywords.names().map((k) => ({ v: k, label: k }))), st.kw, '역량')}
      <label class="vt-search"><img src="assets/figma/search.svg" width="20" height="20" alt="" /><input type="search" id="vt-q" value="${esc(st.q)}" placeholder="제목을 검색하세요" aria-label="경험 카드 제목 검색" /></label></div>
      ${p ? `<p class="vt-in"><span class="chip"><span>${esc(p.title)}</span><button type="button" class="chip-x" data-act="unproject" aria-label="${esc(p.title)} 조건 지우기">${App.icon('close', 14)}</button></span></p>` : ''}`;
  }

  App.screens.vault = {
    title: '경험 위키',
    render(params) {
      const st = readState(params || {}); const any = S.projects().length; const cards = st.view === 'cards';
      const tab = (on, href, label, n) => `<a class="tab${on ? ' is-on' : ''}" href="${href}"${on ? ' aria-current="page"' : ''}>${label}<span class="tab-count">${n}</span></a>`;
      return `<div class="page vt-page"><h1 class="page-title">경험 위키</h1>
        ${any ? `<div class="vt-bar"><nav class="tabs" aria-label="보기">${tab(!cards, '#/vault', '프로젝트', any)}${tab(cards, '#/vault?view=cards', '경험 카드', S.list().length)}</nav>
          <button type="button" class="btn btn-primary vt-new" data-act="${cards ? 'new-card' : 'new'}"><img src="assets/figma/plus.svg" width="24" height="24" alt="" />${cards ? '새 경험 카드' : '새 프로젝트'}</button></div>
        ${filterHTML(st)}<p class="sr-only" id="vt-count" role="status"></p><div id="vt-list">${listHTML(st)}</div>` : noProjects()}
      </div>`;
    },
    mount(root, params) {
      const st = readState(params || {}); const q = (sel) => root.querySelector(sel);
      // 카드를 보고 돌아와도 조건이 남도록 주소에 적어 둔다 (다시 그리지 않으므로 포커스가 유지된다)
      const refresh = (keepPage) => {
        if (!keepPage) st.page = 1;
        q('#vt-list').innerHTML = listHTML(st); q('#vt-count').textContent = st.view === 'cards' ? `경험 카드 ${findCards(st).length}장` : `프로젝트 ${S.projects().filter((p) => !st.cat || p.category === st.cat).length}개`;
        const qs = new URLSearchParams(st.view === 'cards' ? { view: 'cards' } : {}); ['q', 'project', 'kw', 'cat'].forEach((k) => { if (st[k]) qs.set(k, st[k]); }); if (st.page > 1) qs.set('page', st.page);
        const s = String(qs); history.replaceState(null, '', '#/vault' + (s ? '?' + s : ''));
      };
      const off = App.ui.pillRowMount(root, (v) => { st[st.view === 'cards' ? 'kw' : 'cat'] = v; refresh(); });
      root.onclick = (ev) => {
        const pg = ev.target.closest('[data-page]'); if (pg) { st.page = +pg.dataset.page; refresh(true); window.scrollTo(0, 0); const c = q('.pager [aria-current]'); if (c) c.focus({ preventScroll: true }); return; }
        const b = ev.target.closest('[data-act]'); if (!b) return; const id = b.dataset.id;
        const acts = {
          done: () => App.ui.setProjectDone(id, true), reopen: () => App.ui.setProjectDone(id, false),
          edit: () => App.ui.openProjectModal(S.getProject(id), () => { App.rerender(); App.ui.toast('저장했어요'); }),
          archive: () => App.ui.archiveProject(S.getProject(id), App.rerender), remove: () => App.ui.removeProject(S.getProject(id), App.rerender),
          new: () => App.repoFlow.openNewProject((p) => App.navigate('#/vault/p/' + encodeURIComponent(p.id)), { category: st.cat }),
          'new-card': openNewCard,
          clear: () => App.navigate(st.view === 'cards' ? '#/vault?view=cards' : '#/vault'),
          unproject: () => { st.project = ''; b.closest('.vt-in').remove(); refresh(); },
        };
        if (acts[b.dataset.act]) acts[b.dataset.act]();
      };
      if (q('#vt-q')) q('#vt-q').oninput = (ev) => { st.q = ev.target.value; refresh(); };
      return () => { root.onclick = null; off(); };
    },
  };
})(window.App);
