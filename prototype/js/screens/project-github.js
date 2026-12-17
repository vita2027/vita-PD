/* GitHub로 경험 카드 만들기 — #/vault/p/:id/github
   들어오면 이 프로젝트의 찾은 작업 목록(App.store.drafts)을 먼저 보여 주고, 레포에 새로 생긴 부분이 있으면 읽어 더한다(App.repoFlow.analyze).
   같은 코드를 처음부터 다시 읽는 「다시 분석하기」는 없다. 더 찾고 싶으면 AI 채팅에서 주제를 말한다.
   GitHub 계정이나 레포가 연결돼 있지 않으면 프로젝트 화면으로 보낸다(js/app.js guard) */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store;
  const me = () => (App.auth.current() || {}).id || '';

  // 화면을 떠났다 돌아와도 결과가 남는다. 계정이 바뀌면 다른 계정의 것은 버린다
  // run = { who, prog, res, picked:Set, left }  res 가 없으면 읽는 중. left: 화면을 떠났다 (다시 들어오면 새로 생긴 부분을 또 확인한다)
  const runs = new Map();
  const keyOf = (id) => `${me()}:${id}`;
  let view = null; // 지금 보이는 화면 { key, root, pid }

  const runOf = (id) => runs.get(keyOf(id)) || null;
  async function start(p) {
    const key = keyOf(p.id); const prev = runOf(p.id);
    const run = { who: me(), prog: { step: 0, text: '', repo: p.repos[0], index: 0, total: p.repos.length }, res: null, picked: new Set(prev ? prev.picked : S.leftDrafts(p.id).map((d) => d.key)) };
    runs.set(key, run);
    const alive = () => runs.get(key) === run && me() === run.who;
    let res = null;
    try { res = await App.repoFlow.analyze(p.id, { isAlive: alive, onProgress: (x) => { run.prog = x; if (shown(key)) paintSteps(run); } }); } catch (e) { console.warn('[github] analyze', e); if (alive()) res = { found: 0, commits: 0, prs: 0, nothing: false, errors: ['분석을 마치지 못했어요. 다시 시도해 주세요.'] }; }
    if (!alive() || !res) { if (runs.get(key) === run) runs.delete(key); return; } // 그만두었거나 그사이 로그아웃했으면 버린다
    run.res = res; S.leftDrafts(p.id).filter((d) => d.run === res.run).forEach((d) => run.picked.add(d.key)); // 새로 찾은 작업은 골라 둔다
    if (shown(key)) paint();
  }
  const shown = (key) => !!view && view.key === key && view.root.isConnected;

  /* ---------- 읽는 중 ---------- */
  const repoLabel = (x) => `${x.repo ? x.repo.name : ''}${x.total > 1 ? ` (${x.index + 1}/${x.total})` : ''}`;
  function runHTML(run) {
    return `<div class="pg-run" aria-busy="true"><p class="meta"><span>${App.icon('github', 15)}<span data-pg-repo>${esc(repoLabel(run.prog))}</span></span><span>새로 생긴 부분을 읽고 있어요</span></p>
      <div data-pg-steps data-step="${run.prog.step}">${App.repoFlow.stepsHTML(run.prog)}</div><span class="sr-only" role="status" data-pg-say>${esc(run.prog.text || '분석하는 중')}</span></div>`;
  }
  // 단계가 그대로면 글자만 바꾼다 (돌아가는 표시가 끊기지 않게)
  function paintSteps(run) {
    const box = view.root.querySelector('[data-pg-steps]'); if (!box) return; const x = run.prog;
    view.root.querySelector('[data-pg-repo]').textContent = repoLabel(x);
    const now = box.querySelector('.is-now');
    if (box.dataset.step === String(x.step) && now) { now.textContent = x.text; return; }
    box.dataset.step = x.step; box.innerHTML = App.repoFlow.stepsHTML(x); view.root.querySelector('[data-pg-say]').textContent = x.text;
  }

  /* ---------- 고르기 ---------- */
  const chatBtn = (pid, primary) => `<button type="button" class="btn ${primary ? 'btn-primary' : ''}" data-chat data-chat-project="${esc(pid)}">${App.icon('chat', 16)}AI 채팅으로 만들기</button>`;
  const again = '<button type="button" class="btn btn-sm" data-act="again">다시 시도</button>';
  // 이 프로젝트에서 찾은 작업으로 만든(이어 붙인) 카드. 보관한 카드는 보이지 않는다
  const madeOf = (pid) => [...new Set(S.drafts(pid).map((d) => d.cardId).filter(Boolean))].map((id) => S.get(id)).filter(Boolean);
  function madeHTML(made) {
    if (!made.length) return '';
    return `<details class="pg-made"><summary>${App.icon('chevron-right', 16)}이미 카드로 만든 경험 ${made.length}개</summary>
      <div class="list">${made.map((c) => `<a class="list-row" href="#/card/${encodeURIComponent(c.id)}">${App.icon('card')}<span class="list-row-main"><span class="list-row-title">${esc(c.title)}</span></span></a>`).join('')}</div></details>`;
  }
  function barHTML(drafts, run) {
    const n = drafts.filter((d) => run.picked.has(d.key)).length;
    return `<label class="pg-all"><input type="checkbox" data-pg-all ${n === drafts.length ? 'checked' : ''} /><span>모두 고르기</span></label>
      <button type="button" class="btn btn-primary" data-act="save" ${n ? '' : 'disabled'}>경험 카드 ${n}장 만들기</button>`;
  }
  function statusHTML(run) {
    if (!run.res) return runHTML(run);
    const r = run.res;
    if (r.errors.length) return `<div class="banner banner-danger pg-error" role="alert">${App.icon('warning')}<span>${r.errors.map(esc).join('<br>')}</span>${again}</div>`;
    return `<p class="pg-said" role="status">${esc(App.repoFlow.readText(r))}</p>`;
  }
  function bodyHTML(p) {
    const run = runOf(p.id); const drafts = S.leftDrafts(p.id); const made = madeOf(p.id);
    const empty = run && run.res && !drafts.length ? `<div class="empty"><div class="empty-title">${S.drafts(p.id).length ? '찾은 작업은 모두 경험 카드로 있어요' : '새로 만들 경험이 없어요'}</div>${chatBtn(p.id, true)}</div>` : '';
    return `${run ? statusHTML(run) : ''}
      ${drafts.length ? `<div data-pg-drafts>${App.repoFlow.draftsHTML(drafts, run.picked, { run: run.res && run.res.run })}</div>` : empty}
      ${madeHTML(made)}
      <p class="field-hint pg-more">같은 코드에서 더 찾고 싶으면 AI 채팅에서 「배포 관련 작업도 찾아 줘」처럼 말해 주세요.</p>
      ${drafts.length ? `<div class="pg-bar" data-pg-bar>${barHTML(drafts, run)}</div>` : ''}`;
  }

  /* ---------- 화면 ---------- */
  function headHTML(p) {
    const r = (runOf(p.id) || {}).res;
    return `<header class="page-head pj-head pg-head"><div><h1>GitHub로 경험 카드 만들기</h1>
      <div class="meta pj-meta">${App.ui.projChip(p.id, { link: true })}${r && r.sample ? '<span class="tag">예시</span>' : ''}</div></div></header>`;
  }
  const pageHTML = (p) => `<div class="page page-narrow">${headHTML(p)}<div>${bodyHTML(p)}</div></div>`;
  function paint() {
    const p = view && S.getProject(view.pid); if (!p || !view.root.isConnected) return;
    view.root.innerHTML = pageHTML(p);
  }
  // 들어올 때마다 새로 생긴 부분을 확인한다 (읽는 중이거나 같은 화면을 다시 그릴 때는 그대로 둔다)
  function ensure(p) {
    runs.forEach((run, k) => { if (run.who !== me()) runs.delete(k); });
    const run = runOf(p.id);
    if (!run || (run.res && run.left)) start(p);
  }

  App.screens.projectGithub = {
    title: 'GitHub로 경험 카드 만들기',
    crumb: () => [{ label: '경험 위키', href: '#/vault' }], // 프로젝트는 제목 아래 이름이 링크다
    render(params) {
      const p = S.getProject(params.id); ensure(p); return pageHTML(p);
    },
    mount(root, params) {
      const id = params.id;
      view = { key: keyOf(id), root, pid: id }; const mine = view;
      const back = () => App.navigate('#/vault/p/' + encodeURIComponent(id));
      const acts = {
        again() { start(S.getProject(id)); paint(); const h = root.querySelector('h1'); h.tabIndex = -1; h.focus(); window.scrollTo(0, 0); },
        save() {
          const run = runOf(id); if (!run) return;
          const made = S.makeCards(id, [...run.picked]); if (!made.length) return;
          made.forEach((e) => run.picked.delete(S.drafts(id).find((d) => d.cardId === e.id).key));
          back(); App.ui.toast(`경험 카드 ${made.length}장을 만들었어요`);
        },
      };
      root.onclick = (ev) => { const b = ev.target.closest('[data-act]'); if (b) acts[b.dataset.act](); };
      root.onchange = (ev) => {
        const run = runOf(id); if (!run) return; const t = ev.target; const drafts = S.leftDrafts(id);
        const set = (k, on) => { if (on) run.picked.add(k); else run.picked.delete(k); };
        if (t.matches('[data-pg-all]')) {
          drafts.forEach((d) => set(d.key, t.checked));
          root.querySelectorAll('[data-draft]').forEach((x) => { x.checked = t.checked; x.closest('.choice').classList.toggle('is-on', t.checked); });
        } else if (t.matches('[data-draft]')) { set(t.getAttribute('data-draft'), t.checked); t.closest('.choice').classList.toggle('is-on', t.checked); } else return;
        // 아래 줄은 통째로 다시 그리지 않는다 (포커스 유지)
        const n = drafts.filter((d) => run.picked.has(d.key)).length; const save = root.querySelector('[data-act=save]');
        root.querySelector('[data-pg-all]').checked = n === drafts.length; save.disabled = !n; save.textContent = `경험 카드 ${n}장 만들기`;
      };
      const here = location.hash;
      return () => { root.onclick = null; root.onchange = null; if (view === mine) view = null; const run = runOf(id); if (run && location.hash !== here) run.left = true; };
    },
  };
})(window.App);
