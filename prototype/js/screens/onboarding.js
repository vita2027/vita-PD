/* 온보딩: ① 목표 직무 ② 첫 프로젝트 (GitHub에서 가져오기 | 직접 만들기). 나중에 하면 홈으로 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;

  function profileHTML(d) {
    return `${App.ui.character([], 'ob-char')}<h1 tabindex="-1">어떤 일을 준비하고 있나요?</h1>
      <div class="field"><label class="label" for="ob-job">목표 직무 <span class="subtle">(선택)</span></label>
        ${App.ui.jobPicker('ob-job', d.targetJob, 'data-ob="targetJob" aria-describedby="ob-job-h"')}
        <p class="field-hint" id="ob-job-h">아직 정하지 않았다면 나중에 해도 돼요. 설정에서 언제든 적을 수 있어요.</p></div>`;
  }
  const projectHTML = () => '<h1 tabindex="-1">첫 프로젝트를 만들어요</h1><div data-create></div>';

  App.screens.onboarding = {
    title: '시작하기', layout: 'full',
    render() { return '<div class="ob" data-ob-root></div>'; },
    mount(root, params) {
      const box = root.querySelector('[data-ob-root]'); const u = S.state.user;
      const d = { step: params.step === 'project' ? 1 : 0, targetJob: u.targetJob || '' }; let create = null;
      const okBtn = () => box.querySelector('[data-act=next]');

      // 목표 직무가 있어야 「다음」이 켜진다
      const syncJob = () => { okBtn().disabled = !d.targetJob.trim(); };

      function paint(focus) {
        const last = d.step === 1; create = null; history.replaceState(history.state, '', last ? '#/onboarding?step=project' : '#/onboarding');
        box.innerHTML = `<header class="ob-head"><span class="brand"><img class="brand-logo" src="assets/vita-logo.svg" alt="vita" /></span><button type="button" class="btn btn-ghost btn-sm" data-logout>로그아웃</button></header>
          <main class="ob-body"><div class="progress" role="progressbar" aria-label="시작하기 진행" aria-valuemin="0" aria-valuemax="2" aria-valuenow="${d.step + 1}"><span style="width:${(d.step + 1) * 50}%"></span></div>
            ${last ? projectHTML() : profileHTML(d)}
            <div class="ob-foot">${last ? '<button type="button" class="btn btn-ghost" data-act="prev">이전</button>' : ''}<button type="button" class="btn btn-ghost" data-act="later">나중에 하기</button>
              <button type="button" class="btn btn-primary" data-act="next">${last ? '프로젝트 만들기' : '다음'}</button></div></main>`;
        if (last) create = App.repoFlow.mountCreate(box.querySelector('[data-create]'), { onLink: () => App.githubLink.go(null, '#/onboarding?step=project'), onState: (x) => { const b = okBtn(); b.disabled = !x.ready; b.textContent = x.label; } });
        else syncJob();
        const f = focus && box.querySelector(focus); if (f) f.focus();
      }
      const saveUser = (more) => S.updateUser(Object.assign({ targetJob: d.targetJob.trim() }, more));

      const toProject = () => { saveUser(); d.step = 1; paint('h1'); window.scrollTo(0, 0); };

      function next() {
        if (okBtn().disabled) return;
        if (d.step === 0) {
          toProject(); return;
        }
        const p = create.next(); if (!p) return;
        saveUser({ onboarded: true });
        if ((p.repos || []).length) App.navigate(`#/vault/p/${encodeURIComponent(p.id)}/github`); else App.startChat({ projectId: p.id });
      }

      box.addEventListener('click', (ev) => {
        const b = ev.target.closest('[data-act]'); if (!b) return;
        if (b.dataset.act === 'next') next();
        else if (b.dataset.act === 'prev') { d.step = 0; paint('h1'); window.scrollTo(0, 0); }
        else if (b.dataset.act === 'later' && d.step === 0) { d.targetJob = ''; toProject(); }
        else if (b.dataset.act === 'later') { saveUser({ onboarded: true }); App.navigate('#/home'); }
      });
      box.addEventListener('input', (ev) => {
        const k = ev.target.getAttribute('data-ob'); if (!k) return;
        d[k] = ev.target.value; syncJob();
      });
      box.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing && ev.target.matches('[data-ob], .pf input:not([type=checkbox])')) { ev.preventDefault(); next(); } });
      paint('h1');
      return null;
    },
  };
})(window.App);
