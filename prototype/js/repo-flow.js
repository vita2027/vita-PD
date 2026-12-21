/* GitHub 연결 흐름 (공용): App.repoFlow — 새 프로젝트 모달 · 레포 고르기 · 레포 분석 · STAR 초안 목록.
   경험 위키·프로젝트·AI 채팅·온보딩이 모두 이것만 쓴다.
   ① mountPicker(el, { onPick })            연결한 GitHub 계정의 레포 고르기. 여러 개 고를 수 있다 (계정 연결은 js/screens/github.js 에서만)
   ② mountCreate(el, { onState })           새 프로젝트: GitHub에서 가져오기(레포 → 입력 폼) | 직접 만들기(입력 폼). 온보딩과 모달이 함께 쓴다
      openNewProject(done)                  ②를 모달로 → done(project)
   ③ connect(projectId, done)               이 프로젝트에 GitHub 레포를 여러 개 골라 연결 → done(project)
   ④ analyze(projectId, { topic, onProgress, isAlive }) 연결한 레포에서 새로 생긴 부분(또는 주제)을 읽어 찾은 작업을 프로젝트에 더한다
      → { run, found, commits, prs, full, nothing, topic, errors, sample }
      readText(r)                            그 분석을 알리는 말 (「새 커밋 3개와 PR 1개를 읽고 작업 1개를 더 찾았어요.」)
   ⑤ draftsHTML(drafts, pickedKeys, opts)  찾은 작업 목록. 카드로 만드는 것은 App.store.makeCards */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store;
  const keyOf = (r) => App.github.keyOf(r.owner, r.name);
  const PAGE = 8;

  /* ---------------- ① 레포 고르기 ---------------- */
  // opts: { onPick(고른 순서대로 레포 목록), onLink(계정이 없을 때 연결하러 가기), projectId(이 프로젝트에 연결하는 중), picked(처음부터 골라 둘 레포 목록) }
  function mountPicker(el, opts = {}) {
    const st = { q: '', all: false, picked: new Set((opts.picked || []).map(keyOf)) };
    const repos = () => {
      const seen = new Set();
      return ((S.github() || {}).owners || []).flatMap((o) => o.repos)
        .filter((r) => !seen.has(keyOf(r)) && seen.add(keyOf(r))).sort((a, b) => String(b.pushedAt || '').localeCompare(String(a.pushedAt || '')));
    };
    const pick = (k, on) => { if (on) st.picked.add(k); else st.picked.delete(k); const all = repos(); opts.onPick([...st.picked].map((x) => all.find((r) => keyOf(r) === x))); };
    const focus = (sel) => { const n = el.querySelector(sel); if (n) n.focus(); };

    function rowHTML(r) {
      const put = S.archivedOfRepo(r.owner, r.name); const linked = S.projectOfRepo(r.owner, r.name) || put; const k = keyOf(r); const on = st.picked.has(k);
      const where = !linked ? '' : linked.id === opts.projectId ? '이 프로젝트에 연결됨' : `${linked === put ? '보관함의 ' : ''}「${linked.title}」에 연결됨`;
      return `<label class="choice rf-repo ${on ? 'is-on' : ''}"><input type="checkbox" name="rf-repo" value="${esc(k)}" ${on ? 'checked' : ''} ${linked ? 'disabled' : ''} />
        <img src="assets/figma/github-fill.svg" width="20" height="20" alt="" /><span class="rf-repo-name">${esc(r.owner)}/${esc(r.name)}</span>${where ? `<span class="rf-repo-meta">${esc(where)}</span>` : ''}</label>`;
    }
    function listHTML() {
      const q = st.q.trim().toLowerCase();
      const list = repos().filter((r) => !q || st.picked.has(keyOf(r)) || keyOf(r).includes(q));
      if (!list.length) return `<p class="rf-none">${q ? '찾는 레포가 없어요' : '가져올 수 있는 레포가 없어요'}</p>`;
      const shown = st.all || q ? list : list.filter((r, i) => i < PAGE || st.picked.has(keyOf(r)));
      return shown.map(rowHTML).join('') + (list.length > shown.length ? `<button type="button" class="btn btn-ghost btn-sm rf-more" data-rf="all">${list.length - shown.length}개 더 보기</button>` : '');
    }
    const drawList = () => { el.querySelector('[data-rf-list]').innerHTML = listHTML(); };
    function paint() {
      const g = S.github();
      if (!g) { el.innerHTML = `<div class="rf-gate">${App.icon('github', 28)}<p>연결하면 레포를 골라 프로젝트를 만들 수 있어요</p><button type="button" class="btn btn-primary" data-rf="link">GitHub 계정 연결하기</button></div>`; return; }
      el.innerHTML = `<div class="rf-bar"><span class="rf-who">${App.icon('github', 16)}<b>${esc(g.login)}</b>${g.source === 'sample' ? '<span class="tag">예시</span>' : ''}</span></div>
        <div class="input-icon rf-search">${App.icon('search', 16)}<input class="input" type="search" data-rf-q value="${esc(st.q)}" placeholder="레포 검색" aria-label="레포 검색" /></div>
        <div class="rf-list" data-rf-list role="group" aria-label="GitHub 레포">${listHTML()}</div>`;
    }
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-rf]'); if (!b) return; const a = b.getAttribute('data-rf');
      if (a === 'link') opts.onLink();
      else if (a === 'all') { st.all = true; drawList(); focus(`.rf-repo:nth-child(n+${PAGE + 1}) input:not(:disabled)`); }
    });
    el.addEventListener('input', (ev) => { if (ev.target.matches('[data-rf-q]')) { st.q = ev.target.value; drawList(); } });
    el.addEventListener('change', (ev) => { if (ev.target.name !== 'rf-repo') return; pick(ev.target.value, ev.target.checked); el.querySelectorAll('.rf-repo').forEach((r) => r.classList.toggle('is-on', r.querySelector('input').checked)); });
    paint();
  }

  /* ---------------- ② 새 프로젝트 ---------------- */
  // 기술 스택은 ', '로 이어 적고, 300자를 넘기는 이름은 뺀다
  const joinStack = (names) => [...new Set(names)].reduce((s, n) => { const next = s ? `${s}, ${n}` : n; return next.length > 300 ? s : next; }, '');
  // 레포를 다 읽고 하나로 모은다: 개요는 처음 찾은 것, 기술 스택은 모두 합친 것. 읽지 못한 레포는 빼고, 하나도 읽지 못했으면 실패
  async function describeAll(repos) {
    const res = await Promise.allSettled(repos.map((r) => App.github.describeRepo(r))); const list = res.filter((x) => x.status === 'fulfilled').map((x) => x.value);
    if (!list.length) throw res[0].reason;
    return { summary: (list.find((x) => x.summary) || {}).summary || '', stack: joinStack(list.flatMap((x) => x.stack)) };
  }
  const linkAll = (projectId, repos) => repos.forEach((r) => S.linkRepo(projectId, { owner: r.owner, name: r.name, url: r.url, branch: r.branch || 'main' }));
  // 레포를 읽은 결과로 비어 있는 개요·기술 스택만 채운다. 실패하면 빈 채로 둔다 (사용자가 수정에서 적는다)
  function fillBlank(projectId, promise) {
    const me = (App.auth.current() || {}).id;
    promise.then((r) => {
      const p = S.getProject(projectId); if (!p || (App.auth.current() || {}).id !== me) return; const patch = {};
      if (!p.summary && r.summary) patch.summary = r.summary; if (!p.stack && r.stack) patch.stack = r.stack;
      if (!Object.keys(patch).length) return; S.updateProject(projectId, patch);
      if (location.hash === '#/vault/p/' + encodeURIComponent(projectId) && !document.querySelector('#modal-root > .modal-backdrop')) App.rerender();
    }).catch(() => {});
  }

  // opts: { category, onLink, onState({ label, ready }) }  → { next() }  next(): 다음 단계로 가거나 만들고, 만든 프로젝트를 돌려준다 (아직이면 null)
  function mountCreate(el, opts = {}) {
    const st = { mode: S.github() ? 'github' : 'manual', step: 'pick', repos: [], filledFor: '' }; let form = null;
    let draft = Object.assign(App.projectForm.blank(), { category: opts.category || '' });
    const reads = new Map(); const keysOf = (repos) => repos.map(keyOf).join(' '); // 같은 레포를 고르면 한 번만 읽는다
    const read = (repos) => { const k = keysOf(repos); if (!reads.has(k)) { const p = describeAll(repos).then((v) => { p.value = v; return v; }, (e) => { reads.delete(k); throw e; }); p.catch(() => {}); reads.set(k, p); } return reads.get(k); };
    el.innerHTML = `<div class="seg rf-seg" role="group" aria-label="만드는 방법"><button type="button" class="seg-btn" data-mode="github">${App.icon('github', 16)}GitHub에서 가져오기</button><button type="button" class="seg-btn" data-mode="manual">직접 만들기</button></div><div data-rf-pane></div>`;
    const picking = () => st.mode === 'github' && st.step === 'pick';
    const state = () => { if (opts.onState) opts.onState({ label: picking() ? '다음' : '프로젝트 만들기', ready: !picking() || !!st.repos.length }); };
    const keep = () => { if (form) draft = form.draft(); form = null; };
    // 레포가 바뀌거나 직접 만들기로 가면 그 레포에서 온 값은 비운다. 사용자가 고친 값은 남긴다
    function dropFilled() {
      if (!st.filledFor) return; const v = (reads.get(st.filledFor) || {}).value || {};
      if (draft.title === st.filledName) draft.title = ''; if (draft.summary === v.summary) draft.summary = ''; if (draft.stack === v.stack) draft.stack = '';
      st.filledFor = '';
    }
    function draw(focus) {
      const pane = document.createElement('div'); pane.className = 'rf-pane'; pane.setAttribute('data-rf-pane', ''); el.querySelector('[data-rf-pane]').replaceWith(pane);
      el.querySelectorAll('[data-mode]').forEach((b) => { const on = b.dataset.mode === st.mode; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
      if (picking()) mountPicker(pane, { onLink: opts.onLink, picked: st.repos, onPick: (list) => { st.repos = list; state(); } });
      else {
        const repos = st.mode === 'github' ? st.repos : null;
        if (repos) {
          const names = repos.map((r) => `${r.owner}/${r.name}`);
          if (st.filledFor !== keysOf(repos)) { dropFilled(); if (!draft.title) draft.title = st.filledName = names[0].slice(0, 50); st.filledFor = keysOf(repos); } // 이름은 먼저 고른 레포로 채운다
          pane.innerHTML = `<div class="rf-chosen">${App.icon('github', 18)}<b>${names.map(esc).join('<br>')}</b><button type="button" class="btn btn-ghost btn-sm" data-rf-back>레포 바꾸기</button></div><div data-rf-form-box></div>`;
          pane.querySelector('[data-rf-back]').onclick = () => { keep(); st.step = 'pick'; draw(true); };
        } else dropFilled();
        form = App.projectForm.mount(repos ? pane.querySelector('[data-rf-form-box]') : pane, { draft, ai: repos && read(repos), onRetry: () => read(repos) });
      }
      state();
      if (!focus) return; const box = el.closest('.modal-body'); if (box) box.scrollTop = 0; else window.scrollTo(0, 0);
      const f = picking() ? el.querySelector('[name=rf-repo]:checked, [data-rf-q], [data-rf=link]') : el.querySelector(draft.category ? '#pf-title' : '#pf-category'); if (f) f.focus({ preventScroll: true });
    }
    el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-mode]'); if (!b || b.dataset.mode === st.mode) return; keep(); st.mode = b.dataset.mode; draw(st.mode === 'manual'); });
    draw();
    return {
      next() {
        if (picking()) { if (st.repos.length) { st.step = 'form'; draw(true); } return null; }
        const v = form && form.read(); if (!v) return null;
        const p = S.createProject(v); if (st.mode === 'manual') return p;
        linkAll(p.id, st.repos); const ai = read(st.repos); if (!ai.value) fillBlank(p.id, ai); // 다 읽기 전에 만들었으면 이어서 채운다
        return S.getProject(p.id);
      },
    };
  }

  function openNewProject(done, opts = {}) {
    let create = null;
    return App.ui.modal({
      title: '새 프로젝트', confirmText: '다음', size: 'lg', body: '<div data-rf-create></div>',
      onOpen(root) { const ok = root.querySelector('[data-m=ok]'); create = mountCreate(root.querySelector('[data-rf-create]'), Object.assign({}, opts, { onLink: () => App.githubLink.go(() => openNewProject(done, opts)), onState: (x) => { ok.disabled = !x.ready; ok.textContent = x.label; } })); },
      onConfirm() {
        const p = create.next(); if (!p) return false;
        App.ui.toast(`「${p.title}」 프로젝트를 만들었어요`);
        if (done) setTimeout(() => { const made = S.getProject(p.id); if (made) done(made); }, 0);
        return true;
      },
    });
  }

  /* ---------------- ③ 연결 ---------------- */
  // GitHub 계정과 레포가 모두 연결돼 레포를 읽을 수 있는가. 아니면 그 자리에 connectLabel 버튼 하나만 보여 준다
  const canRead = (p) => !!(S.github() && p && p.repos.length);
  const connectLabel = () => (S.github() ? '레포 연결하기' : 'GitHub 계정 연결하기');
  function connect(projectId, done) {
    const p = S.getProject(projectId); if (!p) return; let picked = [];
    if (!S.github()) { App.githubLink.go(() => (canRead(p) ? done(p) : connect(projectId, done))); return; } // 계정을 연결하고 돌아오면, 레포가 없을 때만 레포를 고른다
    App.ui.modal({
      title: `「${p.title}」에 레포 연결`, confirmText: '연결하기', size: 'lg', body: '<div data-rf-pane class="rf-pane"></div>',
      onOpen(root) { const ok = root.querySelector('[data-m=ok]'); ok.disabled = true; mountPicker(root.querySelector('[data-rf-pane]'), { projectId, onPick: (list) => { picked = list; ok.disabled = !list.length; ok.textContent = list.length ? `${list.length}개 연결하기` : '연결하기'; } }); },
      onConfirm() {
        linkAll(projectId, picked);
        fillBlank(projectId, describeAll(picked));
        App.ui.toast(`레포 ${picked.length}개를 연결했어요`); setTimeout(() => done(S.getProject(projectId)), 0);
        return true;
      },
    });
  }

  /* ---------------- ④ 분석 ---------------- */
  // 레포마다 어디까지 읽었는지(analyzedSha·analyzedAt) 넘겨 새 부분만 읽고, 찾은 작업을 프로젝트에 쌓는다. 주제로 찾을 때는 읽은 곳을 옮기지 않는다
  // onProgress({ step, text, repo, index, total }). found: 이번에 새로 더한 작업 수 (이미 있던 작업은 더하지 않는다)
  async function analyze(projectId, opts = {}) {
    const p = S.getProject(projectId); const repos = (p && p.repos) || []; const me = (App.auth.current() || {}).id; const topic = opts.topic || '';
    const out = { run: 'run' + Math.random().toString(36).slice(2, 8), found: 0, commits: 0, prs: 0, full: false, nothing: true, topic, errors: [], sample: false };
    const alive = () => (!opts.isAlive || opts.isAlive()) && (App.auth.current() || {}).id === me && !!S.getProject(projectId);
    for (let i = 0; i < repos.length; i++) {
      const r = repos[i];
      try { // 연결할 때는 기본 브랜치를 모르므로(main 으로 적어 둠) 브랜치는 넘기지 않고 GitHub 의 기본 브랜치를 읽는다
        const res = await App.github.analyzeRepo({ owner: r.owner, name: r.name, url: r.url }, { since: r.analyzedSha ? { sha: r.analyzedSha, at: r.analyzedAt } : null, topic, onProgress: (x) => { if (opts.onProgress && alive()) opts.onProgress(Object.assign({}, x, { repo: r, index: i, total: repos.length })); } });
        if (!alive()) return null;
        const at = S.projectOfRepo(r.owner, r.name); if (!at || at.id !== projectId) continue; // 분석하는 사이 연결을 끊은 레포
        if (!topic) S.linkRepo(projectId, Object.assign({}, r, res.repo, { owner: r.owner, name: r.name }));
        out.commits += res.read.commits; out.prs += res.read.prs; out.full = out.full || res.read.full; out.nothing = out.nothing && res.read.nothing; if (res.source === 'sample') out.sample = true;
        out.found += S.addDrafts(projectId, res.drafts, out.run).length;
      } catch (e) { if (!alive()) return null; out.errors.push(`${r.name}: ${e.message}`); }
    }
    if (out.errors.length) out.nothing = false;
    return out;
  }
  // 분석을 알리는 말
  function readText(r) {
    const read = [[r.commits, '커밋'], [r.prs, 'PR']].filter(([n]) => n).map(([n, l]) => `${l} ${n}개`); const josa = read.length > 1 ? '와 ' : '';
    const said = read.length ? read.join(josa).replace('커밋', r.full ? '커밋' : '새 커밋') : '';
    const wa = r.topic ? App.ui.josa(r.topic, '과', '와').slice(-1) : '';
    if (r.topic) return r.found ? `「${r.topic}」${wa} 관련된 작업 ${r.found}개를 더 찾았어요.` : `「${r.topic}」${wa} 관련된 새 작업은 없어요.`;
    if (r.nothing) return '새로 생긴 커밋이 없어요.';
    if (r.full && r.found) return `${said || '레포'}를 읽고 경험이 될 작업을 ${r.found}개 찾았어요.`;
    if (r.found) return `${said}를 읽고 작업 ${r.found}개를 더 찾았어요.`;
    return said ? `${said}를 읽었지만 새로 찾은 작업은 없어요.` : '새로 찾은 작업은 없어요.';
  }
  const STEPS = () => App.github.STEPS;
  const stepsHTML = (x) => `<ol class="steps">${STEPS().map((t, k) => `<li class="${k < x.step ? 'is-done' : k === x.step ? 'is-now' : ''}">${esc(k === x.step && x.text ? x.text : t)}</li>`).join('')}</ol>`;

  /* ---------------- ⑤ 초안 ---------------- */
  const STAR = [['situation', '상황'], ['task', '과제'], ['action', '행동'], ['result', '결과']];
  // picked: 고른 작업 key 의 Set. 체크박스는 [data-draft=<key>]. opts.run: 이 분석에서 찾은 작업에 「새로 찾음」을 붙인다
  function draftsHTML(drafts, picked, opts = {}) {
    return drafts.map((d) => {
      const ev = App.ui.evidence(d.evidence); const on = picked.has(d.key);
      return `<div class="rf-draft"><label class="choice ${on ? 'is-on' : ''}"><input type="checkbox" data-draft="${esc(d.key)}" ${on ? 'checked' : ''} ${opts.disabled ? 'disabled' : ''} />
          <span class="choice-main"><span class="choice-title">${esc(d.title)}${opts.run && d.run === opts.run ? ' <span class="tag">새로 찾음</span>' : ''}</span><span class="choice-sub">${esc(d.resumeLine)}</span>
            <span class="rf-draft-kws">${d.keywords.map((k) => `<span class="exp-kw" data-kw="${esc(k)}"># ${esc(k)}</span>`).join('')}</span></span></label>
        <details class="rf-draft-more"><summary>${App.icon('chevron-right', 16)}자세히 보기${ev ? `<span class="meta">${ev.counts}</span>` : ''}</summary>
          <dl class="rf-star">${STAR.map(([k, l]) => `<div><dt>${l}</dt><dd>${d.star[k] ? esc(d.star[k]) : '<span class="subtle">없음</span>'}</dd></div>`).join('')}</dl>
          ${ev ? `<div class="cd-ev-body rf-ev">${ev.body}</div>` : ''}</details></div>`;
    }).join('');
  }

  App.repoFlow = { mountPicker, mountCreate, openNewProject, connect, connectLabel, canRead, analyze, readText, stepsHTML, draftsHTML };
})(window.App);
