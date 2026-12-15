/* 설정: 프로필 · GitHub 계정 · 계정. 프로필은 저장 버튼으로 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;
  const JOBS = ['백엔드 개발자', '프론트엔드 개발자', '서비스 기획자', 'PM/PO', '데이터 분석가', 'UX/UI 디자이너', '마케터'];
  const meId = () => (App.auth.current() || {}).id;
  const row = (label, body, forId) => `<div class="set-row">${forId ? `<label class="set-label" for="${forId}">${label}</label>` : `<div class="set-label">${label}</div>`}<div class="set-ctrl">${body}</div></div>`;

  // 계정 인증과 연결은 GitHub 연결 화면(#/github)에서만 한다. 여기서는 상태만 보여 준다
  function githubHTML() {
    const gh = S.github();
    return row('GitHub 계정', gh ? `<span class="set-value">${esc(gh.login)}${gh.source === 'sample' ? ' <span class="tag">예시</span>' : ''}</span><a class="btn btn-sm" href="#/github">연결 관리</a>`
      : '<span class="set-value subtle">연결하지 않았어요</span><a class="btn btn-sm" href="#/github">GitHub 연결하기</a>');
  }
  function view() {
    const u = S.state.user; const me = App.auth.current() || {};
    return `<div class="page page-narrow set"><header class="page-head"><h1>설정</h1></header>
      <section class="section"><h2 class="section-title">프로필</h2><div class="set-rows">
        ${row('이름', `<div class="set-field" data-field="name" data-wr><input class="input" id="set-name" data-user="name" maxlength="20" autocomplete="name" value="${esc(u.name)}" />${App.ui.wrFoot()}</div>`, 'set-name')}
        ${row('목표 직무', `<div class="set-field" data-wr><input class="input" id="set-job" data-user="targetJob" list="set-jobs" maxlength="30" placeholder="예: 백엔드 개발자" value="${esc(u.targetJob)}" /><datalist id="set-jobs">${JOBS.map((j) => `<option value="${esc(j)}"></option>`).join('')}</datalist>${App.ui.wrFoot()}</div>`, 'set-job')}
      </div></section>
      <section class="section"><h2 class="section-title">GitHub 연결</h2><div class="set-rows">${githubHTML()}</div></section>
      <section class="section"><h2 class="section-title">계정</h2><div class="set-rows">
        ${row('이메일', `<span class="set-value">${esc(me.email)}</span>`)}
        ${row('로그아웃', '<span class="set-value"></span><button type="button" class="btn btn-sm" data-logout>로그아웃</button>')}
        ${row(me.demo ? '예시 데이터' : '회원 탈퇴', `<span class="set-value"></span><button type="button" class="btn btn-sm btn-ghost btn-danger" data-act="leave">${me.demo ? '처음으로 되돌리기' : '탈퇴하기'}</button>`)}
      </div></section></div>`;
  }

  App.screens.settings = {
    title: '설정',
    render: view,
    mount(root) {
      const mine = meId();
      // 모달 안의 입력칸 아래 오류. msg 가 비면 지운다
      function fieldError(field, msg) {
        const i = field.querySelector('input'); const old = field.querySelector('.field-error'); if (old) old.remove();
        if (!msg) { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); return; }
        field.insertAdjacentHTML('beforeend', `<p class="field-error" id="${i.id}-e" role="alert">${I('warning', 15)}${esc(msg)}</p>`);
        i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', `${i.id}-e`);
      }

      function leave() {
        const me = App.auth.current(); if (!me) return;
        App.ui.modal({
          title: me.demo ? '예시 데이터를 처음으로 되돌릴까요?' : '회원 탈퇴', confirmText: me.demo ? '되돌리기' : '탈퇴하기', danger: true,
          body: me.demo ? '<p>지금까지 바꾼 내용이 모두 사라져요.</p>'
            : '<p class="set-leave">프로젝트, AI 채팅, 경험 카드, 지원 기업, 이력서가 모두 삭제되고 되돌릴 수 없어요.</p><div class="field"><label class="label" for="set-pw">비밀번호 확인</label><input class="input" id="set-pw" type="password" autocomplete="current-password" /></div>',
          onOpen(m) { const i = m.querySelector('#set-pw'); if (i) i.oninput = () => fieldError(i.closest('.field'), ''); },
          async onConfirm(m) {
            const i = m.querySelector('#set-pw');
            if (i && !i.value) { fieldError(i.closest('.field'), '비밀번호를 적어 주세요.'); i.focus(); return false; }
            try { await App.auth.remove(i ? i.value : ''); } catch (e) {
              if (i && i.isConnected) { fieldError(i.closest('.field'), e.field ? e.message : '문제가 생겼어요. 다시 시도해 주세요.'); i.select(); }
              return false;
            }
            App.ui.closeModal(); root.querySelectorAll('[data-user]').forEach((x) => { x.value = x.defaultValue; }); if (me.demo) await App.auth.loginDemo();
            App.navigate(me.demo ? '#/home' : '#/login'); App.ui.toast(me.demo ? '예시 데이터를 처음으로 되돌렸어요' : '탈퇴했어요');
            return true;
          },
        });
      }

      function onClick(ev) {
        const b = ev.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act;
        if (act === 'leave') leave();
      }
      function saveUser(i) {
        const key = i.getAttribute('data-user'); const v = i.value.trim(); const field = i.parentElement;
        if (!v && key === 'name') { fieldError(field, '이름을 적어 주세요.'); return; }
        fieldError(field, ''); i.value = v; if (v === (S.state.user[key] || '')) { App.ui.wrSync(i); return; }
        S.updateUser({ [key]: v });
        if (key === 'name') { document.querySelectorAll('.account-name').forEach((x) => { x.textContent = v; }); document.querySelectorAll('.account .avatar').forEach((x) => { x.textContent = v.slice(0, 1); }); }
        App.ui.wrSaved(i);
      }
      const onSave = (ev) => saveUser(ev.target);
      const onInput = (ev) => { if (ev.target.matches('[data-user][aria-invalid]')) fieldError(ev.target.parentElement, ''); };

      root.addEventListener('click', onClick); root.addEventListener('wr-save', onSave); root.addEventListener('input', onInput);
      return () => { root.removeEventListener('click', onClick); root.removeEventListener('wr-save', onSave); root.removeEventListener('input', onInput); if (meId() !== mine) return; if (!root.querySelector('#set-name').value.trim()) App.ui.toast('이름이 비어 있어서 저장하지 않았어요'); root.querySelectorAll('[data-user]').forEach((i) => { const v = i.value.trim(); if (v !== i.defaultValue && (v || i.dataset.user !== 'name')) S.updateUser({ [i.dataset.user]: v }); }); };
    },
  };
})(window.App);
