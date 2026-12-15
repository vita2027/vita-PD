/* GitHub 연결 흐름 (공용): App.repoFlow — 새 프로젝트 모달 · 레포 고르기 · 레포 분석 · STAR 초안 목록.
   경험 위키·프로젝트·AI 채팅·온보딩이 모두 이것만 쓴다.
   ① mountPicker(el, { onPick })            계정 주소 입력 → 레포 하나 고르기
   ② mountCreate(el, { onState })           새 프로젝트: GitHub에서 가져오기(레포 → 입력 폼) | 직접 만들기(입력 폼). 온보딩과 모달이 함께 쓴다
      openNewProject(done)                  ②를 모달로 → done(project)
   ③ connect(projectId, done)               이 프로젝트에 GitHub 레포 연결 → done(project)
   ④ analyze(projectId, { onProgress, isAlive }) 연결한 레포 분석 → { drafts, made, errors, notes, commits, prs }
   ⑤ draftsHTML(drafts, pickedKeys, opts) · saveDrafts(projectId, drafts)  초안 목록과 저장 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store;
  const keyOf = (r) => App.github.keyOf(r.owner, r.name);
  const ym = (d) => String(d || '').slice(0, 7).replace('-', '.');
  const PAGE = 8;

  /* ---------------- ① 레포 고르기 ---------------- */
  // opts: { onPick(repo|null), projectId(이 프로젝트에 연결하는 중), keepAccount(계정 바꾸기를 숨긴다: AI 채팅), picked(처음부터 골라 둘 레포 key) }
  function mountPicker(el, opts = {}) {
    const st = { q: '', all: false, busy: '', error: '', input: '', picked: opts.picked || '', changing: false };
    let run = 0;
    const repos = () => {
      const seen = new Set();
      return ((S.github() || {}).owners || []).flatMap((o) => o.repos.map((r) => Object.assign({ ownerName: o.name || o.login }, r)))
        .filter((r) => !seen.has(keyOf(r)) && seen.add(keyOf(r))).sort((a, b) => String(b.pushedAt || '').localeCompare(String(a.pushedAt || '')));
    };
    const pick = (k) => { st.picked = k; if (opts.onPick) opts.onPick(repos().find((r) => keyOf(r) === k) || null); };
    const focus = (sel) => { const n = el.querySelector(sel); if (n) n.focus(); };

    function accountHTML() {
      const off = st.busy ? 'disabled' : '';
      const foot = [st.busy ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-rf="sample">예시 계정으로 해 보기</button>',
        st.changing && !st.busy ? '<button type="button" class="btn btn-ghost btn-sm" data-rf="cancel">이전 계정으로</button>' : ''].join('');
      return `<form class="rf-account" data-rf-form novalidate>
        <div class="field"><label class="label" for="rf-url">GitHub 주소</label>
          <div class="rf-inline"><input class="input" id="rf-url" value="${esc(st.input)}" placeholder="github.com/내아이디" autocapitalize="off" autocomplete="off" spellcheck="false" ${off} aria-describedby="rf-url-d" ${st.error ? 'aria-invalid="true"' : ''} />
            <button class="btn" type="submit" ${off}>불러오기</button></div>
          ${st.error ? `<p class="field-error" id="rf-url-d" role="alert">${App.icon('warning', 15)}<span>${esc(st.error)}</span></p>` : '<p class="field-hint" id="rf-url-d">내 레포와 소속 조직의 공개 레포를 한 번에 불러와요.</p>'}</div>
        ${st.busy ? `<p class="rf-busy" role="status" tabindex="-1"><span class="spinner"></span><span data-rf-busy>${esc(st.busy)}</span></p>` : ''}
        <div class="rf-account-foot">${foot}</div>
      </form>`;
    }
    function rowHTML(r) {
      const linked = S.projectOfRepo(r.owner, r.name); const k = keyOf(r); const on = st.picked === k;
      const where = !linked ? '' : linked.id === opts.projectId ? '이 프로젝트에 연결됨' : `「${linked.title}」에 연결됨`;
      return `<label class="choice rf-repo ${on ? 'is-on' : ''}"><input type="radio" name="rf-repo" value="${esc(k)}" ${on ? 'checked' : ''} ${linked ? 'disabled' : ''} />
        <span class="choice-main"><span class="choice-title">${esc(r.name)}</span><span class="choice-sub">${esc(r.description || r.ownerName)}</span></span>
        <span class="rf-repo-meta">${where ? `<span>${esc(where)}</span>` : `<span>${esc(r.language || '')}</span><span>${ym(r.pushedAt)}</span>`}</span></label>`;
    }
    function listHTML() {
      const q = st.q.trim().toLowerCase();
      const list = repos().filter((r) => !q || keyOf(r) === st.picked || [r.name, r.description, r.language, r.owner, r.ownerName].join(' ').toLowerCase().includes(q));
      if (!list.length) return `<p class="rf-none">${q ? '찾는 레포가 없어요.' : opts.keepAccount ? '공개 레포가 없어요. GitHub 계정은 설정에서 바꿀 수 있어요.' : '공개 레포가 없어요. 다른 계정을 불러오거나 직접 만들어 주세요.'}</p>`;
      const shown = st.all || q ? list : list.filter((r, i) => i < PAGE || keyOf(r) === st.picked);
      return shown.map(rowHTML).join('') + (list.length > shown.length ? `<button type="button" class="btn btn-ghost btn-sm rf-more" data-rf="all">${list.length - shown.length}개 더 보기</button>` : '');
    }
    const drawList = () => { el.querySelector('[data-rf-list]').innerHTML = listHTML(); };
    function paint() {
      const g = S.github();
      if (!g || st.changing || st.busy) { el.innerHTML = accountHTML(); return; }
      el.innerHTML = `<div class="rf-bar"><span class="rf-who">${App.icon('github', 16)}<b>${esc(g.login)}</b>${g.source === 'sample' ? '<span class="tag">예시</span>' : ''}</span>${opts.keepAccount ? '' : '<button type="button" class="btn btn-ghost btn-sm" data-rf="change">계정 바꾸기</button>'}</div>
        ${(g.warnings || []).map((w) => `<p class="banner banner-warn rf-warn">${App.icon('warning')}<span>${esc(w)}</span></p>`).join('')}
        <div class="input-icon rf-search">${App.icon('search', 16)}<input class="input" type="search" data-rf-q value="${esc(st.q)}" placeholder="레포 검색" aria-label="레포 검색" /></div>
        <div class="rf-list" data-rf-list role="radiogroup" aria-label="GitHub 레포">${listHTML()}</div>`;
    }
    async function load(input) {
      const id = ++run; const me = (App.auth.current() || {}).id;
      st.input = input; st.error = ''; st.busy = App.github.ACCOUNT_STEPS[0]; paint(); focus('.rf-busy');
      const live = () => id === run && (App.auth.current() || {}).id === me && el.isConnected;
      try {
        const a = await App.github.fetchAccount(input, { onProgress: (p) => { if (!live()) return; st.busy = p.text || st.busy; const b = el.querySelector('[data-rf-busy]'); if (b) b.textContent = st.busy; } });
        if (!live()) return;
        S.setGithub(a); Object.assign(st, { busy: '', changing: false, q: '', all: false }); pick('');
      } catch (e) { if (!live()) return; st.busy = ''; st.error = e.message; }
      paint(); focus('#rf-url, [data-rf-q]');
    }
    el.addEventListener('submit', (ev) => {
      if (!ev.target.matches('[data-rf-form]')) return; ev.preventDefault(); ev.stopPropagation();
      const v = el.querySelector('#rf-url').value.trim(); if (v) { load(v); return; }
      st.input = ''; st.error = 'GitHub 주소를 적어 주세요.'; paint(); focus('#rf-url');
    });
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-rf]'); if (!b) return; const a = b.getAttribute('data-rf');
      if (a === 'sample') load(App.github.sampleAccount().login);
      else if (a === 'change') { Object.assign(st, { changing: true, error: '', input: '' }); pick(''); paint(); focus('#rf-url'); }
      else if (a === 'cancel') { st.changing = false; st.error = ''; paint(); focus('#rf-url, [data-rf-q]'); }
      else if (a === 'all') { st.all = true; drawList(); focus(`.rf-repo:nth-child(n+${PAGE + 1}) input:not(:disabled)`); }
    });
    el.addEventListener('input', (ev) => { if (ev.target.matches('[data-rf-q]')) { st.q = ev.target.value; drawList(); } });
    el.addEventListener('change', (ev) => { if (ev.target.name !== 'rf-repo') return; pick(ev.target.value); el.querySelectorAll('.rf-repo').forEach((r) => r.classList.toggle('is-on', r.querySelector('input').checked)); });
    paint();
    return { repaint: paint };
  }

  /* ---------------- ② 새 프로젝트 ---------------- */
  // 레포를 읽은 결과로 비어 있는 개요·기술 스택만 채운다. 실패하면 빈 채로 둔다 (사용자가 수정에서 적는다)
  function fillBlank(projectId, promise) {
    const me = (App.auth.current() || {}).id;
    promise.then((r) => {
      const p = S.getProject(projectId); if (!p || (App.auth.current() || {}).id !== me) return; const patch = {};
      if (!p.summary && r.summary) patch.summary = r.summary; if (!(p.stack || []).length && (r.stack || []).length) patch.stack = r.stack;
      if (!Object.keys(patch).length) return; S.updateProject(projectId, patch);
      if (location.hash === '#/vault/p/' + encodeURIComponent(projectId) && !document.querySelector('#modal-root > .modal-backdrop')) App.rerender();
    }).catch(() => {});
  }

  // opts: { category, keepAccount, onState({ label, ready }) }  → { next() }  next(): 다음 단계로 가거나 만들고, 만든 프로젝트를 돌려준다 (아직이면 null)
  function mountCreate(el, opts = {}) {
    const st = { mode: 'github', step: 'pick', repo: null, filledFor: '' }; let form = null;
    let draft = Object.assign(App.projectForm.blank(), { category: opts.category || '' });
    const reads = new Map(); // 레포마다 한 번만 읽는다
    const readRepo = (r) => { const k = keyOf(r); if (!reads.has(k)) { const p = App.github.describeRepo(r).then((v) => { p.value = v; return v; }, (e) => { reads.delete(k); p.failed = true; throw e; }); p.catch(() => {}); reads.set(k, p); } return reads.get(k); };
    el.innerHTML = `<div class="seg rf-seg" role="group" aria-label="만드는 방법"><button type="button" class="seg-btn" data-mode="github">${App.icon('github', 16)}GitHub에서 가져오기</button><button type="button" class="seg-btn" data-mode="manual">직접 만들기</button></div><div data-rf-pane></div>`;
    const picking = () => st.mode === 'github' && st.step === 'pick';
    const state = () => { if (opts.onState) opts.onState({ label: picking() ? '다음' : '프로젝트 만들기', ready: !picking() || !!st.repo }); };
    const keep = () => { if (form) draft = form.draft(); form = null; };
    // 레포가 바뀌거나 직접 만들기로 가면 그 레포에서 온 값은 비운다. 사용자가 고친 값은 남긴다
    function dropFilled() {
      if (!st.filledFor) return; const v = (reads.get(st.filledFor) || {}).value || {};
      if (draft.title === st.filledName) draft.title = ''; if (draft.summary === v.summary) draft.summary = ''; if (draft.stack === (v.stack || []).join(', ')) draft.stack = '';
      st.filledFor = '';
    }
    function draw(focus) {
      const pane = document.createElement('div'); pane.className = 'rf-pane'; pane.setAttribute('data-rf-pane', ''); el.querySelector('[data-rf-pane]').replaceWith(pane);
      el.querySelectorAll('[data-mode]').forEach((b) => { const on = b.dataset.mode === st.mode; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
      if (picking()) mountPicker(pane, { keepAccount: opts.keepAccount, picked: st.repo ? keyOf(st.repo) : '', onPick: (r) => { st.repo = r; state(); } });
      else {
        const r = st.mode === 'github' ? st.repo : null;
        if (r) {
          if (st.filledFor !== keyOf(r)) { dropFilled(); draft.title = r.name; st.filledFor = keyOf(r); st.filledName = r.name; }
          pane.innerHTML = `<div class="rf-chosen">${App.icon('github', 18)}<b>${esc(r.owner)}/${esc(r.name)}</b><button type="button" class="btn btn-ghost btn-sm" data-rf-back>레포 바꾸기</button></div><div data-rf-form-box></div>`;
          pane.querySelector('[data-rf-back]').onclick = () => { keep(); st.step = 'pick'; draw(true); };
        } else { dropFilled(); draft.stack = ''; }
        form = App.projectForm.mount(r ? pane.querySelector('[data-rf-form-box]') : pane, { draft, ai: r && readRepo(r), onRetry: r && (() => readRepo(r)) });
      }
      state();
      if (!focus) return; const box = el.closest('.modal-body'); if (box) box.scrollTop = 0; else window.scrollTo(0, 0);
      const f = picking() ? el.querySelector('[name=rf-repo]:checked, [data-rf-q], #rf-url') : el.querySelector(draft.category ? '#pf-title' : '#pf-category'); if (f) f.focus({ preventScroll: true });
    }
    el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-mode]'); if (!b || b.dataset.mode === st.mode) return; keep(); st.mode = b.dataset.mode; draw(st.mode === 'manual'); });
    draw();
    return {
      next() {
        if (picking()) { if (st.repo) { st.step = 'form'; draw(true); } return null; }
        const v = form && form.read(); if (!v) return null;
        if (st.mode === 'manual') return S.createProject(v);
        const p = S.createProjectFromRepo(st.repo, v); const ai = readRepo(st.repo); if (!ai.value) fillBlank(p.id, ai); // 다 읽기 전에 만들었으면 이어서 채운다
        return p;
      },
    };
  }

  function openNewProject(done, opts = {}) {
    let create = null;
    return App.ui.modal({
      title: '새 프로젝트', confirmText: '다음', size: 'lg', body: '<div data-rf-create></div>',
      onOpen(root) { const ok = root.querySelector('[data-m=ok]'); create = mountCreate(root.querySelector('[data-rf-create]'), Object.assign({}, opts, { onState: (x) => { ok.disabled = !x.ready; ok.textContent = x.label; } })); },
      onConfirm() {
        const p = create.next(); if (!p) return false;
        App.ui.toast(`「${p.title}」 프로젝트를 만들었어요`);
        if (done) setTimeout(() => { const made = S.getProject(p.id); if (made) done(made); }, 0);
        return true;
      },
    });
  }

  /* ---------------- ③ 연결 ---------------- */
  function connect(projectId, done, opts = {}) {
    const p = S.getProject(projectId); if (!p) return; let repo = null;
    App.ui.modal({
      title: `「${p.title}」에 GitHub 연결`, confirmText: '연결하기', size: 'lg', body: '<div data-rf-pane class="rf-pane"></div>',
      onOpen(root) { const ok = root.querySelector('[data-m=ok]'); ok.disabled = true; mountPicker(root.querySelector('[data-rf-pane]'), { projectId, keepAccount: opts.keepAccount, onPick: (r) => { repo = r; ok.disabled = !r; } }); },
      onConfirm() {
        if (!repo) return false;
        S.linkRepo(projectId, { owner: repo.owner, name: repo.name, url: repo.url, branch: repo.branch || 'main' });
        fillBlank(projectId, App.github.describeRepo(repo));
        App.ui.toast(`${repo.name} 레포를 연결했어요`); if (done) setTimeout(() => done(S.getProject(projectId)), 0);
        return true;
      },
    });
  }

  /* ---------------- ④ 분석 ---------------- */
  // onProgress({ step, text, repo, index, total }). drafts 는 아직 카드로 만들지 않은 것(trashed: 만들었다가 휴지통에 버린 것), made 는 이미 카드가 있는 것 [{ draft, card }]
  async function analyze(projectId, opts = {}) {
    const p = S.getProject(projectId); const repos = (p && p.repos) || []; const g = S.github(); const me = (App.auth.current() || {}).id;
    const login = g && g.source === 'github' && g.type !== 'org' ? g.login : '';
    const out = { drafts: [], made: [], errors: [], notes: [], commits: 0, prs: 0, sample: false };
    const alive = () => (!opts.isAlive || opts.isAlive()) && (App.auth.current() || {}).id === me && !!S.getProject(projectId);
    const trashed = new Set(S.trash().flatMap((t) => (t.data.experiences || []).flatMap((e) => [e.key, ...((e.evidence || {}).keys || [])]).filter(Boolean)));
    for (let i = 0; i < repos.length; i++) {
      const r = repos[i];
      try { // 연결할 때는 기본 브랜치를 모르므로(main 으로 적어 둠) 브랜치는 넘기지 않고 GitHub 의 기본 브랜치를 읽는다
        const res = await App.github.analyzeRepo({ owner: r.owner, name: r.name, url: r.url }, { login, onProgress: (x) => { if (opts.onProgress && alive()) opts.onProgress(Object.assign({}, x, { repo: r, index: i, total: repos.length })); } });
        if (!alive()) return null;
        const at = S.projectOfRepo(r.owner, r.name); if (!at || at.id !== projectId) continue; // 분석하는 사이 연결을 끊은 레포
        S.linkRepo(projectId, Object.assign({}, res.repo, { owner: r.owner, name: r.name }));
        out.commits += res.repo.commits || 0; out.prs += res.repo.prs || 0; if (res.source === 'sample') out.sample = true; if (res.note) out.notes.push(res.note);
        res.drafts.forEach((d) => { const card = S.cardByKey(d.key); if (card) out.made.push({ draft: d, card }); else out.drafts.push(Object.assign({}, d, trashed.has(d.key) ? { trashed: true } : {})); });
      } catch (e) { if (!alive()) return null; out.errors.push(`${r.name}: ${e.message}`); }
    }
    return out;
  }
  const STEPS = () => App.github.STEPS;
  const stepsHTML = (x) => `<ol class="steps">${STEPS().map((t, k) => `<li class="${k < x.step ? 'is-done' : k === x.step ? 'is-now' : ''}">${esc(k === x.step && x.text ? x.text : t)}</li>`).join('')}</ol>`;

  /* ---------------- ⑤ 초안 ---------------- */
  const STAR = [['situation', '상황'], ['task', '과제'], ['action', '행동'], ['result', '결과']];
  // picked: 고른 초안 key 의 Set. 체크박스는 [data-draft=<key>]
  function draftsHTML(drafts, picked, opts = {}) {
    return drafts.map((d) => {
      const ev = App.ui.evidence(d.evidence); const on = picked.has(d.key);
      return `<div class="rf-draft"><label class="choice ${on ? 'is-on' : ''}"><input type="checkbox" data-draft="${esc(d.key)}" ${on ? 'checked' : ''} ${opts.disabled ? 'disabled' : ''} />
          <span class="choice-main"><span class="choice-title">${esc(d.title)}</span><span class="choice-sub">${esc(App.ai.resumeLine(d))}</span>
            <span class="rf-draft-kws">${d.keywords.map((k) => `<span class="exp-kw" data-kw="${esc(k)}"># ${esc(k)}</span>`).join('')}${d.trashed ? '<span class="tag">휴지통에 있는 카드</span>' : ''}</span></span></label>
        <details class="rf-draft-more"><summary>${App.icon('chevron-right', 16)}자세히 보기${ev ? `<span class="meta">${ev.counts}</span>` : ''}</summary>
          <dl class="rf-star">${STAR.map(([k, l]) => `<div><dt>${l}</dt><dd>${d.star[k] ? esc(d.star[k]) : '<span class="subtle">비어 있어요. AI 채팅에서 채울 수 있어요.</span>'}</dd></div>`).join('')}</dl>
          ${ev ? `<div class="cd-ev-body rf-ev">${ev.body}</div>` : ''}</details></div>`;
    }).join('');
  }
  // trashed 같은 표시용 값은 카드에 남기지 않는다
  function saveDrafts(projectId, drafts) { return S.addGithubCards(projectId, drafts.map((d) => { const c = Object.assign({}, d); delete c.trashed; return c; })); }

  App.repoFlow = { mountPicker, mountCreate, openNewProject, connect, analyze, stepsHTML, draftsHTML, saveDrafts };
})(window.App);
