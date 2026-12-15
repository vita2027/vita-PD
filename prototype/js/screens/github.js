/* GitHub 연결 — #/github. GitHub 계정을 인증하고 연결하는 유일한 곳. 연결하면 내 레포를 불러오고, 다른 화면에서는 그 목록에서 레포를 고르기만 한다.
   계정이 없을 때 레포가 필요한 화면은 App.githubLink.go(...) 로 여기에 보내고, 연결하면 하던 곳으로 돌아가 이어서 한다.
   프로토타입은 서버가 없어 GitHub OAuth 를 쓸 수 없다: 인증 화면 대신 아이디를 받는 모의 창을 띄우고 공개 레포만 불러온다 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;
  const meId = () => (App.auth.current() || {}).id;
  let pending = null; // 연결한 뒤 돌아갈 곳 { who, hash, resume }

  App.githubLink = {
    // back: 돌아올 주소(기본은 지금 주소) · resume: 돌아온 뒤 이어서 할 일
    go(resume, back) { pending = { who: meId(), hash: back || location.hash, resume }; App.ui.closeModal(); App.navigate('#/github'); },
    // 계정이 연결돼 있으면 true. 아니면 연결하러 갈지 묻고 false
    need(resume) {
      if (S.github()) return true;
      App.ui.modal({
        title: 'GitHub 계정을 먼저 연결해 주세요', confirmText: '연결하러 가기',
        body: '',
        onConfirm() { setTimeout(() => App.githubLink.go(resume), 0); return true; },
      });
      return false;
    },
  };
  const waiting = () => (pending && pending.who === meId() ? pending : S.state.user.onboarded ? null : { hash: '#/onboarding?step=project' });
  function goBack(p, done) {
    pending = null; if (done && p.resume) window.addEventListener('hashchange', () => setTimeout(p.resume, 0), { once: true });
    App.navigate(p.hash);
  }

  /* ---------- 인증 (모의) ---------- */
  function authModal(done) {
    const me = meId(); const old = S.github();
    App.ui.modal({
      title: 'GitHub 인증', confirmText: '인증하고 연결하기',
      body: `<div class="banner gl-mock">${I('github')}<span>프로토타입이라 GitHub 로그인 화면 대신 보여 드려요. 실제 서비스에서는 GitHub로 이동해서 로그인하고 허용해요.</span></div>
        <div class="field"><label class="label" for="gl-id">GitHub 아이디</label><input class="input" id="gl-id" placeholder="octocat" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="100" aria-describedby="gl-e" /><p class="field-error" id="gl-e" role="alert" hidden></p></div>
        <p class="gl-busy" role="status" data-busy></p><button type="button" class="btn btn-ghost btn-sm gl-sample" data-sample>예시 계정으로 인증하기</button>`,
      onOpen(m) { const i = m.querySelector('#gl-id'); i.oninput = () => fail(m, ''); m.querySelector('[data-sample]').onclick = () => { i.value = App.github.sampleAccount().login; m.querySelector('[data-m=ok]').click(); }; i.focus(); },
      async onConfirm(m) {
        const i = m.querySelector('#gl-id'); const v = i.value.trim(); if (!v) { fail(m, 'GitHub 아이디를 적어 주세요.'); i.focus(); return false; }
        const busy = m.querySelector('[data-busy]'); const sample = m.querySelector('[data-sample]');
        const show = (t) => { busy.innerHTML = t ? `<span class="spinner"></span><span>${esc(t)}</span>` : ''; };
        fail(m, ''); i.disabled = sample.disabled = true;
        try {
          const a = await App.github.fetchAccount(v, { onProgress: (p) => show(p.text || '') });
          if (!i.isConnected || meId() !== me) return false; // 닫았거나 다른 계정으로 바뀌었다
          if (a.type === 'org') throw new Error('조직으로는 인증할 수 없어요. 내 GitHub 아이디를 적어 주세요.');
          S.setGithub(a); setTimeout(() => done(a, old), 0); return true;
        } catch (e) { if (i.isConnected) { i.disabled = sample.disabled = false; show(''); fail(m, e.message); i.focus(); } return false; }
      },
    });
  }
  function fail(m, msg) { const e = m.querySelector('#gl-e'); e.hidden = !msg; e.innerHTML = msg ? `${I('warning', 15)}<span>${esc(msg)}</span>` : ''; m.querySelector('#gl-id').toggleAttribute('aria-invalid', !!msg); }

  /* ---------- 화면 ---------- */
  // 불러온 레포 (같은 레포는 한 번만, 최근에 푸시한 것부터)
  const reposOf = (g) => { const seen = new Set(); return (g.owners || []).flatMap((o) => o.repos).filter((r) => { const k = App.github.keyOf(r.owner, r.name); return !seen.has(k) && seen.add(k); }).sort((a, b) => String(b.pushedAt || '').localeCompare(String(a.pushedAt || ''))); };
  const SHOW = 10; let all = false; // 레포가 많으면 10개까지만 먼저 보인다
  function reposHTML(g) {
    const list = reposOf(g); const shown = all ? list : list.slice(0, SHOW);
    const row = (r) => { const name = `${esc(r.owner)}/${esc(r.name)}`; return `<li><img src="assets/figma/github-fill.svg" width="20" height="20" alt="" />${g.source === 'sample' ? `<span>${name}</span>` : `<a href="https://github.com/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.name)}" target="_blank" rel="noopener">${name}</a>`}</li>`; };
    return `<div class="card gl-repos">${list.length ? `<ul>${shown.map(row).join('')}</ul>` : '<p class="subtle">공개 레포가 없어요</p>'}${list.length > shown.length ? `<button type="button" class="btn btn-ghost btn-sm" data-act="more">${list.length - shown.length}개 더 보기</button>` : ''}</div>`;
  }
  function offHTML() {
    return `<section class="card gl-off">${I('github', 40)}<h2>GitHub 계정을 연결해 주세요</h2>
      <button type="button" class="btn btn-primary btn-lg" data-act="auth">${I('github', 18)}GitHub로 인증하기</button>
      <p class="subtle">레포를 읽기만 해요. 로그인에는 쓰지 않아요.</p></section>`;
  }
  function onHTML(g) {
    return `${(g.warnings || []).map((w) => `<p class="banner banner-warn gl-warn">${I('warning')}<span>${esc(w)}</span></p>`).join('')}
      <section class="card gl-on"><div class="gl-who">${I('github', 28)}<div><b>${esc(g.login)}</b>${g.source === 'sample' ? '<span class="tag">예시</span>' : ''}<p class="subtle">레포 ${reposOf(g).length}개를 불러왔어요${g.fetchedAt ? ` (${esc(App.ui.date(g.fetchedAt))})` : ''}</p></div></div>
        <div class="gl-acts"><button type="button" class="btn btn-sm" data-act="reload">${I('refresh', 15)}레포 다시 불러오기</button><button type="button" class="btn btn-sm btn-ghost" data-act="auth">다른 계정으로 인증</button><button type="button" class="btn btn-sm btn-ghost btn-danger" data-act="off">연결 해제</button></div></section>
      <section class="section"><h2 class="section-title">불러온 레포</h2>${reposHTML(g)}
        ${S.state.user.onboarded ? `<button type="button" class="btn btn-primary gl-new" data-act="new">${I('plus', 16)}레포로 새 프로젝트 만들기</button>` : ''}</section>`;
  }
  function bodyHTML() {
    const g = S.github(); const p = waiting();
    return `<header class="page-head"><div><h1>GitHub 연결</h1></div>${p ? `<div class="page-head-actions"><button type="button" class="btn ${g ? 'btn-primary' : 'btn-ghost'}" data-act="back">${g ? '하던 일 이어서 하기' : '돌아가기'}</button></div>` : ''}</header>${g ? onHTML(g) : offHTML()}`;
  }

  App.screens.github = {
    title: 'GitHub 연결',
    get layout() { return S.state.user.onboarded ? undefined : 'full'; }, // 온보딩 중에는 메뉴 없이
    crumb: () => [{ label: '설정', href: '#/settings' }],
    render: () => `<div class="page page-narrow gl">${bodyHTML()}</div>`,
    mount(root) {
      const box = root.querySelector('.gl'); const draw = () => { if (box.isConnected) box.innerHTML = bodyHTML(); }; const me = meId();
      const acts = {
        auth: () => authModal((a) => { const p = waiting(); App.ui.toast(`「${a.login}」 계정을 연결했어요`); if (p) goBack(p, true); else draw(); }),
        more() { all = true; draw(); const next = box.querySelectorAll('.gl-repos li')[SHOW]; const f = next && (next.querySelector('a') || next); if (f) { if (f === next) f.tabIndex = -1; f.focus(); } },
        back: () => goBack(waiting(), !!S.github()),
        async reload(b) {
          const g = S.github(); b.disabled = true; b.innerHTML = '<span class="spinner"></span>불러오는 중';
          try { const a = await App.github.fetchAccount(g.login); if (meId() !== me || !S.github() || S.github().login !== g.login) return; S.setGithub(a); App.ui.toast('레포를 다시 불러왔어요'); } catch (e) { App.ui.toast(e.message); }
          draw();
        },
        off() {
          const old = S.github(); S.setGithub(null); draw();
          App.ui.toast('GitHub 연결을 해제했어요. 프로젝트와 경험 카드는 그대로 있어요', { action: '되돌리기', onAction: () => { if (meId() !== me || S.github()) return; S.setGithub(old); draw(); App.ui.toast('되돌렸어요'); } });
        },
        new: () => App.repoFlow.openNewProject((p) => App.navigate('#/vault/p/' + encodeURIComponent(p.id))),
      };
      root.onclick = (ev) => { const b = ev.target.closest('[data-act]'); if (b && box.contains(b)) acts[b.dataset.act](b); };
      return () => { root.onclick = null; pending = null; all = false; };
    },
  };
})(window.App);
