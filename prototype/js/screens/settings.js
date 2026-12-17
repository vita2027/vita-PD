/* 설정: 프로필 · GitHub 계정 · 알림 · 계정. 프로필은 저장 버튼으로 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;
  const meId = () => (App.auth.current() || {}).id;
  const row = (label, body, forId) => `<div class="set-row">${forId ? `<label class="set-label" for="${forId}">${label}</label>` : `<div class="set-label">${label}</div>`}<div class="set-ctrl">${body}</div></div>`;

  // 계정 인증과 연결은 GitHub 연결 화면(#/github)에서만 한다. 여기서는 상태만 보여 준다
  function githubHTML() {
    const gh = S.github();
    return row('GitHub 계정', gh ? `<span class="set-value">${esc(gh.login)}${gh.source === 'sample' ? ' <span class="tag">예시</span>' : ''}</span><a class="btn btn-sm" href="#/github">연결 관리</a>`
      : '<span class="set-value subtle">연결하지 않았어요</span><a class="btn btn-sm" href="#/github">GitHub 계정 연결하기</a>');
  }
  // 마케팅 수신: 켜고 끌 때마다 동의 이력이 남고, 바꾼 날을 알려 준다
  function marketingHTML() {
    const c = S.consentOf('marketing'); const on = !!(c && c.agreed);
    return row('마케팅 수신', `<span class="set-value subtle" data-mk-at>${c ? `${App.ui.date(c.at.slice(0, 10))} ${on ? '동의' : '거부'}` : ''}</span><label class="switch"><input type="checkbox" id="set-marketing" data-act="marketing" ${on ? 'checked' : ''} aria-label="마케팅 수신" /><span></span></label>`);
  }
  // 로그인한 기기: 이 기기 먼저. 다른 기기는 따로 로그아웃할 수 있다
  function devicesHTML() {
    const day = (at) => (at.slice(0, 10) === S.localDay() ? '오늘' : App.ui.date(at.slice(0, 10)));
    return `<ul class="set-devices">${S.sessions().map((d) => `<li><span class="set-device"><span class="set-device-name">${esc(d.device)}${d.here ? ' <span class="tag">이 기기</span>' : ''}</span><span class="set-device-sub">마지막 사용 ${day(d.lastUsedAt)}</span></span>${d.here ? '' : `<button type="button" class="btn btn-sm" data-act="end" data-id="${esc(d.id)}" aria-label="${esc(d.device)}에서 로그아웃">로그아웃</button>`}</li>`).join('')}</ul>`;
  }
  function view() {
    const u = S.state.user; const me = App.auth.current() || {};
    return `<div class="page page-narrow set"><header class="page-head"><h1>설정</h1></header>
      <section class="section"><h2 class="section-title">프로필</h2><div class="set-rows">
        ${row('이름', `<div class="set-field" data-field="name" data-wr><input class="input" id="set-name" data-user="name" maxlength="20" autocomplete="name" value="${esc(u.name)}" />${App.ui.wrFoot()}</div>`, 'set-name')}
        ${row('목표 직무', `<div class="set-field" data-wr>${App.ui.jobPicker('set-job', u.targetJob, 'data-user="targetJob"')}${App.ui.wrFoot()}</div>`, 'set-job')}
      </div></section>
      <section class="section"><h2 class="section-title">GitHub 연결</h2><div class="set-rows">${githubHTML()}</div></section>
      <section class="section"><h2 class="section-title">알림</h2><div class="set-rows">${marketingHTML()}</div></section>
      <section class="section"><h2 class="section-title">계정</h2><div class="set-rows">
        ${row('로그인 계정', `<span class="set-value">${me.demo ? '예시 계정' : `카카오${me.email ? ` (${esc(me.email)})` : ''}`}</span>`)}
        ${row('로그인한 기기', devicesHTML())}
        ${row('로그아웃', '<span class="set-value"></span><button type="button" class="btn btn-sm" data-logout>로그아웃</button>')}
        ${row('모든 기기에서 로그아웃', '<span class="set-value"></span><button type="button" class="btn btn-sm" data-act="logout-all">모두 로그아웃</button>')}
        ${row(me.demo ? '예시 데이터' : '회원 탈퇴', `<span class="set-value"></span><button type="button" class="btn btn-sm btn-ghost btn-danger" data-act="leave">${me.demo ? '처음으로 되돌리기' : '탈퇴하기'}</button>`)}
      </div></section></div>`;
  }

  App.screens.settings = {
    title: '설정',
    render: view,
    mount(root) {
      const mine = meId();
      // 입력칸 아래 오류. msg 가 비면 지운다
      function fieldError(field, msg) {
        const i = field.querySelector('input'); const old = field.querySelector('.field-error'); if (old) old.remove();
        if (!msg) { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); return; }
        field.insertAdjacentHTML('beforeend', `<p class="field-error" id="${i.id}-e" role="alert">${I('warning', 15)}${esc(msg)}</p>`);
        i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', `${i.id}-e`);
      }

      function leave() {
        const me = App.auth.current(); if (!me) return;
        App.ui.modal({
          title: me.demo ? '예시 데이터를 처음으로 되돌릴까요?' : '회원 탈퇴', confirmText: me.demo ? '되돌리기' : '카카오로 확인하고 탈퇴하기', danger: true,
          body: me.demo ? '<p>지금까지 바꾼 내용이 모두 사라져요.</p>'
            : `<p class="set-leave">프로젝트, AI 채팅, 경험 카드, 지원 기업, 이력서가 모두 삭제되고 되돌릴 수 없어요.</p><div class="banner">${I('kakao')}<span>프로토타입이라 카카오 확인은 건너뛰어요. 실제 서비스에서는 카카오로 한 번 더 로그인해야 탈퇴돼요.</span></div>`,
          onConfirm() {
            App.auth.remove();
            App.ui.closeModal(); root.querySelectorAll('[data-user]').forEach((x) => { x.value = x.defaultValue; }); if (me.demo) App.auth.loginDemo();
            App.navigate(me.demo ? '#/home' : '#/login'); App.ui.toast(me.demo ? '예시 데이터를 처음으로 되돌렸어요' : '탈퇴했어요');
            return true;
          },
        });
      }

      function onClick(ev) {
        const b = ev.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act;
        if (act === 'leave') leave();
        if (act === 'end') {
          const d = S.sessions().find((x) => x.id === b.dataset.id); if (!d) return;
          S.endSession(d.id); b.closest('li').remove(); App.ui.toast(`${d.device}에서 로그아웃했어요`);
        }
        if (act === 'logout-all') {
          const n = S.sessions().length;
          App.ui.modal({ title: '모든 기기에서 로그아웃할까요?', confirmText: '모두 로그아웃', body: `<p>이 기기를 포함해 로그인한 기기 ${n}대에서 모두 로그아웃돼요.</p>`, onConfirm() { setTimeout(() => App.logout(true), 0); return true; } });
        }
        if (act === 'marketing') {
          const on = b.checked; S.addConsents({ marketing: on }); const day = App.ui.date(S.consentOf('marketing').at.slice(0, 10));
          root.querySelector('[data-mk-at]').textContent = `${day} ${on ? '동의' : '거부'}`; App.ui.toast(`${day}에 마케팅 수신${on ? '에 동의' : '을 거부'}했어요`);
        }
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
