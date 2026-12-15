/* 프로젝트 — #/vault/p/:id
   머리 → GitHub → 경험 카드. 수정 모달은 App.ui.openProjectModal(p, done) (p 가 없으면 새 프로젝트: App.repoFlow) */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store;
  const me = () => (App.auth.current() || {}).id;

  /* ---------- 수정 모달 ---------- */
  App.ui.openProjectModal = function (p, done) {
    if (!p) return App.repoFlow.openNewProject(done);
    let form = null;
    return App.ui.modal({
      title: '프로젝트 수정', confirmText: '저장', body: '<div data-pj-form></div>',
      onOpen(root) { form = App.projectForm.mount(root.querySelector('[data-pj-form]'), { draft: App.projectForm.draftOf(p), stack: (p.repos || []).length > 0 }); root.querySelector('#pf-title').focus(); },
      onConfirm() {
        const v = form.read(); if (!v) return false;
        const saved = S.updateProject(p.id, v); if (done) setTimeout(() => done(saved), 0);
        return true;
      },
    });
  };

  // 완료 ↔ 진행중. 프로젝트 화면과 경험 위키 목록에서 쓴다
  App.ui.setProjectDone = function (id, done) {
    const p = S.getProject(id); if (!p) return; const who = me(); const before = { status: p.status, period: Object.assign({}, p.period) };
    S.setProjectDone(id, done); App.rerender();
    App.ui.toast(done ? `「${p.title}」 프로젝트를 완료했어요` : `「${p.title}」 프로젝트를 다시 진행해요`, { action: '되돌리기', onAction: () => { if (me() !== who || !S.getProject(id)) return; S.updateProject(id, before); App.rerender(); App.ui.toast('되돌렸어요'); } });
  };

  // 지우기·보관하기. 프로젝트 화면, 경험 위키의 폴더 메뉴, AI 채팅의 프로젝트 메뉴에서 쓴다. after: 끝난 뒤 (기본은 경험 위키로)
  const toVault = () => App.navigate('#/vault');
  App.ui.removeProject = function (p, after = toVault) {
    const n = [[S.cardsOf(p.id).length, '경험 카드', '장'], [S.chatsOf(p.id).length, '대화방', '개']].filter(([c]) => c).map(([c, l, u]) => `${l} ${c}${u}`).join(', ');
    App.ui.confirmRemove({
      title: '프로젝트를 삭제할까요?', body: `<p>「${esc(p.title)}」${n ? ` 안의 ${n}도 함께 지워져요.` : ' 프로젝트를 지워요.'} 다시 쓸 수도 있다면 보관함으로 옮겨 두세요.</p>`,
      onConfirm() { S.removeProject(p.id); after(); App.ui.toast(`「${p.title}」 프로젝트를 삭제했어요`); },
    });
  };
  App.ui.archiveProject = function (p, after = toVault) {
    const go = () => { S.archiveProject(p.id); after(); App.ui.toast(`「${p.title}」 프로젝트를 보관함으로 옮겼어요`, { action: '보관함 보기', onAction: () => App.navigate('#/archive') }); };
    if (!S.linkCount(S.cardsOf(p.id).map((e) => e.id), p.id)) { go(); return; } // 끊길 연결이 있을 때만 묻는다
    App.ui.modal({ title: '보관함으로 옮길까요?', confirmText: '보관함으로 옮기기', body: `<p>「${esc(p.title)}」 프로젝트의 경험 카드가 이력서나 지원 기업에 쓰이고 있어요. 옮기면 그 연결이 끊기고, 다시 꺼내도 돌아오지 않아요.</p>`, onConfirm() { setTimeout(go, 0); return true; } });
  };

  /* ---------- 머리 ---------- */
  const infoHTML = (p) => { const rows = App.projectForm.info(p); return rows.length ? `<dl class="pj-info">${rows.map(([l, v]) => `<div><dt>${esc(l)}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''; };
  function headHTML(p) {
    const period = (p.period || {}).start ? App.ui.period(p.period) : '';
    return `<header class="page-head pj-head"><div><h1>${esc(p.title)}</h1>
        <div class="meta pj-meta"><span class="tag tag-cat">${esc(p.category || '기타')}</span>${period ? `<span>${App.icon('calendar', 15)}${esc(period)}</span>` : ''}</div>
        ${p.summary ? `<p class="pj-summary">${esc(p.summary)}</p>` : ''}${infoHTML(p)}</div>
      <div class="page-head-actions">${p.status === 'done' ? `<button type="button" class="btn btn-ghost" data-act="reopen">${App.icon('restore', 16)}다시 진행하기</button>` : `<button type="button" class="btn" data-act="done">${App.icon('check', 16)}프로젝트 완료</button>`}
        <div class="menu"><button type="button" class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="프로젝트 메뉴">${App.icon('more')}</button>
        <div class="menu-list"><button type="button" data-act="edit">${App.icon('edit', 16)}수정</button><button type="button" data-act="archive">${App.icon('archive', 16)}보관함으로 옮기기</button><hr><button type="button" class="is-danger" data-act="remove">${App.icon('trash', 16)}삭제하기</button></div></div></div>
    </header>`;
  }

  /* ---------- GitHub ---------- */
  // 예시 레포는 실제로 없는 주소라서 링크를 걸지 않는다
  const isSample = (r) => !!(window.SEED.repoSamples || {})[App.github.keyOf(r.owner, r.name)];
  function repoRow(r, i) {
    const name = `${r.owner}/${r.name}`; const url = /^https:\/\//.test(r.url || '') ? r.url : `https://github.com/${name}`;
    return `<li class="pj-repo">${App.icon('github')}
      <span class="pj-repo-main">${isSample(r) ? `<span class="pj-repo-name">${esc(name)}</span><span class="tag">예시</span>` : `<a class="pj-repo-name" href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a>`}<span class="subtle">${r.analyzedAt ? `${App.ui.date(r.analyzedAt)} 분석` : '아직 분석하지 않았어요'}</span></span>
      <span class="menu"><button type="button" class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(r.name)} 레포 메뉴">${App.icon('more')}</button><span class="menu-list"><button type="button" data-act="unlink" data-i="${i}">${App.icon('unlink', 16)}연결 해제</button></span></span></li>`;
  }
  function githubHTML(p, primary) {
    const repos = p.repos || [];
    if (!repos.length) return `<section class="panel pj-gh" aria-label="GitHub"><div class="pj-gh-off">${App.icon('github', 20)}<p>GitHub를 연결하면 커밋과 PR에서 경험을 찾아 줘요.</p><button type="button" class="btn" data-act="connect">GitHub 연결</button></div></section>`;
    return `<section class="panel pj-gh" aria-label="GitHub"><ul class="pj-repos">${repos.map(repoRow).join('')}</ul>
      <div class="pj-gh-acts"><a class="btn ${primary ? 'btn-primary' : ''}" href="#/vault/p/${encodeURIComponent(p.id)}/github">${App.icon('github', 16)}GitHub로 경험 카드 만들기</a><button type="button" class="btn btn-ghost" data-act="connect">${App.icon('plus', 16)}레포 추가</button></div></section>`;
  }

  /* ---------- 경험 카드 ---------- */
  const chatBtn = (p, primary, cls = '') => `<button type="button" class="btn ${primary ? 'btn-primary' : ''} ${cls}" data-chat data-chat-project="${esc(p.id)}">${App.icon('chat', 16)}AI 채팅으로 만들기</button>`;
  const manualBtn = () => `<button type="button" class="btn btn-ghost" data-act="manual">${App.icon('edit', 16)}직접 만들기</button>`;
  const makeBtns = (p, primary) => `<div class="pj-make">${chatBtn(p, primary)}${manualBtn()}</div>`;
  // 직접 만들기: 제목만 받아 빈 카드를 만들고 카드 화면에서 나머지를 쓴다 (AI 없이)
  App.ui.openManualCard = function (projectId) {
    App.ui.modal({
      title: '경험 카드 직접 만들기', confirmText: '만들기',
      body: `<div class="field"><label class="label" for="mc-title">제목</label><input class="input" id="mc-title" maxlength="60" placeholder="예: 검색 API 응답 속도 개선" /><p class="field-hint">만든 뒤 카드에서 상황·과제·행동·결과와 역량을 직접 써요.</p><p class="field-error" id="mc-title-e" role="alert" hidden></p></div>`,
      onOpen(r) { r.querySelector('#mc-title').focus(); },
      onConfirm(r) {
        const i = r.querySelector('#mc-title'); const v = i.value.trim();
        if (!v) { const x = r.querySelector('#mc-title-e'); x.innerHTML = App.icon('warning', 15) + '<span>제목을 적어 주세요.</span>'; x.hidden = false; i.setAttribute('aria-invalid', 'true'); i.focus(); return false; }
        const e = S.createManual(projectId, v); if (!e) return true;
        setTimeout(() => { App.navigate('#/card/' + e.id); App.ui.toast('경험 카드를 만들었어요'); setTimeout(() => { const t = document.getElementById('cd-situation'); if (t) t.focus(); }, 0); }, 0);
        return true;
      },
    });
  };
  function cardsHTML(p, cards, primary) {
    const linked = (p.repos || []).length;
    return `<section class="section" data-pj-cards><div class="pj-sec-head"><h2 class="section-title">경험 카드 ${cards.length ? `<span class="count">${cards.length}</span>` : ''}</h2>${cards.length ? makeBtns(p, primary) : ''}</div>
      ${cards.length ? `<div class="exp-grid">${cards.map((e) => App.ui.expCard(e, { period: false })).join('')}</div>`
        : `<div class="empty pj-empty"><div class="empty-title">아직 경험 카드가 없어요</div><p>${linked ? '연결한 GitHub에서 여러 장을 한 번에 만들거나, AI와 이야기하며 한 장씩 만들 수 있어요.' : 'AI와 이야기하면 첫 카드가 만들어져요. GitHub를 연결하면 여러 장을 한 번에 만들 수도 있어요.'} AI 없이 직접 써도 돼요.</p>${makeBtns(p, primary)}</div>`}</section>`;
  }
  const ghFirstOf = (p) => (p.repos || []).length > 0 && !S.cardsOf(p.id).length; // 주 버튼은 하나만
  function missingHTML(id) {
    const a = S.getArchived(id);
    return `<div class="page"><div class="empty"><div class="empty-title">${a ? '보관함에 있는 프로젝트예요' : '프로젝트를 찾을 수 없어요'}</div>${a ? `<p>「${esc(a.project.title)}」</p><button type="button" class="btn btn-primary" data-out>꺼내기</button>` : '<a class="btn" href="#/vault">경험 위키로</a>'}</div></div>`;
  }

  App.screens.projects = {
    title: (params) => { const p = S.getProject(params.id); return p ? p.title : '프로젝트'; },
    crumb: () => [{ label: '경험 위키', href: '#/vault' }],
    render(params) {
      const p = S.getProject(params.id); if (!p) return missingHTML(params.id);
      const ghFirst = ghFirstOf(p); return `<div class="page">${headHTML(p)}${githubHTML(p, ghFirst)}${App.daily.html(p)}${cardsHTML(p, S.cardsOf(p.id), !ghFirst)}</div>`;
    },
    mount(root, params) {
      const id = params.id;
      const acts = {
        done: () => App.ui.setProjectDone(id, true),
        reopen: () => App.ui.setProjectDone(id, false),
        edit: () => App.ui.openProjectModal(S.getProject(id), () => { App.rerender(); App.ui.toast('저장했어요'); }),
        archive: () => App.ui.archiveProject(S.getProject(id)),
        remove: () => App.ui.removeProject(S.getProject(id)),
        connect: () => App.repoFlow.connect(id, () => App.rerender()),
        manual: () => App.ui.openManualCard(id),
        unlink: (b) => {
          const r = Object.assign({}, S.getProject(id).repos[Number(b.dataset.i)]); const who = me();
          S.unlinkRepo(id, r.owner, r.name); App.rerender();
          App.ui.toast(`${r.name} 연결을 해제했어요`, { action: '되돌리기', onAction: () => { if (me() !== who || !S.getProject(id) || S.projectOfRepo(r.owner, r.name)) return; S.linkRepo(id, r); App.rerender(); App.ui.toast('되돌렸어요'); } });
        },
      };
      root.onclick = (ev) => {
        if (ev.target.closest('[data-out]')) { if (S.unarchive(id)) { App.rerender(); App.ui.toast('프로젝트를 꺼냈어요'); } return; }
        const b = ev.target.closest('[data-act]'); if (b && S.getProject(id)) acts[b.dataset.act](b);
      };
      // 오늘의 질문에 답하면 아래 카드 목록도 바로 바뀐다
      const off = S.getProject(id) && App.daily.mount(root, S.getProject(id), { focus: !!params.daily, onChange() { const p = S.getProject(id); root.querySelector('[data-pj-cards]').outerHTML = cardsHTML(p, S.cardsOf(id), !ghFirstOf(p)); } });
      if (params.daily) history.replaceState(null, '', '#/vault/p/' + encodeURIComponent(id)); // 다시 그릴 때는 자리를 옮기지 않는다
      return () => { root.onclick = null; if (off) off(); };
    },
  };
})(window.App);
