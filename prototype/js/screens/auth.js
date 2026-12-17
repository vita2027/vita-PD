/* 로그인 — #/login. 카카오 하나뿐이고, 처음 로그인하면 가입된다 (App.auth) */
(function (App) {
  const esc = (s) => App.ui.esc(s);

  /* ---------- 왼쪽: 경험 카드처럼 꾸민 소개 아래에서, 말한 문장이 이력서 문장으로 바뀌며 한 장이 채워진다 (한 번만) ---------- */
  const SCENES = [
    { p: '모여봄', when: '2026.09 ~', say: '검색 API가 느려서 고쳤어요', line: 'N+1 쿼리를 찾아 평균 응답 시간을 [1.8초에서 0.3초로] 단축' },
    { p: '알고리즘 스터디', when: '2025.03 ~ 2025.12', say: '자꾸 그만두는 사람이 생겼어요', line: '난이도를 3단계로 나눠 10개월간 [평균 참여율 85%] 유지' },
    { p: '카페 아르바이트', when: '2024.03 ~ 2025.02', say: '주문이 밀리면 정신이 없었어요', line: '메뉴별 주문 수를 집계해 대기 시간을 [절반 가까이] 단축' },
  ];
  // 낱말마다 감싸서 차례로 나타나게 한다. [ ] 안은 강조할 핵심 구절
  function lineHTML(text) {
    let i = 0; const words = (t) => t.split(/(\s+)/).map((w) => (w.trim() ? `<span class="au-w" style="--i:${i++}">${esc(w)}</span>` : w)).join('');
    return text.split(/[[\]]/).map((t, k) => (k % 2 ? `<mark class="au-mark">${words(t)}</mark>` : words(t))).join('');
  }
  function paperHTML() {
    const bars = (...w) => w.map((x) => `<i style="width:${x}%"></i>`).join('');
    return `<div class="au-paper" data-paper role="img" aria-label="편하게 말한 문장이 이력서 문장으로 바뀌는 예시">
      <div aria-hidden="true"><div class="au-p-head"><div><strong>김준호</strong><span>백엔드 개발자</span></div><div class="au-bars">${bars(100, 72)}</div></div>
        <div class="au-p-title">프로젝트</div>
        <ul class="au-slots">${SCENES.map((x) => `<li class="au-slot"><div class="au-slot-head"><b>${esc(x.p)}</b><span>${esc(x.when)}</span></div>
          <div class="au-say"><div><p><span class="au-said" data-say="${esc(x.say)}">${esc(x.say)}</span></p></div></div><p class="au-line">${lineHTML(x.line)}</p></li>`).join('')}</ul>
        <div class="au-p-title">기술</div><div class="au-bars">${bars(64, 48)}</div>
        <div class="au-p-title">학력</div><div class="au-bars">${bars(56, 80, 40)}</div></div></div>`;
  }
  function play(root) {
    const paper = root.querySelector('[data-paper]'); const slots = [...paper.querySelectorAll('.au-slot')]; let timer = 0; let on = true;
    const wait = (ms) => new Promise((ok) => { timer = setTimeout(ok, ms); }); const live = () => on && paper.isConnected;
    async function start() {
      slots.forEach((li) => { li.querySelector('[data-say]').textContent = ''; });
      await wait(700);
      for (const li of slots) {
        if (!live()) return;
        const t = li.querySelector('[data-say]'); const step = async (c, ms) => { li.classList.add(c); await wait(ms); return live(); };
        if (!await step('is-in', 350)) return;
        li.classList.add('is-typing');
        for (let n = 1; n <= t.dataset.say.length; n++) { t.textContent = t.dataset.say.slice(0, n); await wait(48); if (!live()) return; }
        await wait(450); if (!live()) return; li.classList.remove('is-typing');
        if (!await step('is-struck', 620)) return;
        if (!await step('is-line', 900)) return;
        if (!await step('is-marked', 1000)) return;
        if (!await step('is-done', 500)) return;
      }
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) slots.forEach((li) => { li.className = 'au-slot is-in is-struck is-line is-marked is-done'; }); else start();
    return () => { on = false; clearTimeout(timer); };
  }

  /* ---------- 카카오 로그인 (모의) ---------- */
  function kakaoModal() {
    App.ui.modal({
      title: '카카오 로그인', confirmText: '시작하기',
      body: `<div class="banner au-mock">${App.icon('kakao')}<span>프로토타입이라 카카오 로그인 화면 대신 보여 드려요. 실제 서비스에서는 카카오로 이동해서 로그인해요.</span></div>
        <div class="field"><label class="label" for="au-nick">카카오 닉네임</label><input class="input" id="au-nick" maxlength="20" autocomplete="nickname" aria-describedby="au-nick-e" /><p class="field-error" id="au-nick-e" role="alert" hidden></p></div>`,
      onOpen(m) { const i = m.querySelector('#au-nick'); i.oninput = () => { if (i.hasAttribute('aria-invalid')) { i.removeAttribute('aria-invalid'); m.querySelector('#au-nick-e').hidden = true; } }; i.focus(); },
      onConfirm(m) {
        const i = m.querySelector('#au-nick'); const v = i.value.trim(); if (!v) { App.ui.fieldError(i, '카카오 닉네임을 적어 주세요.'); return false; }
        setTimeout(() => consentModal(v), 0); return true;
      },
    });
  }
  /* ---------- 처음 가입: 약관 동의. 동의해야 가입된다 ---------- */
  const TERMS = [['terms', '이용약관', true], ['privacy', '개인정보 수집·이용', true], ['marketing', '마케팅 정보 수신', false]];
  function consentModal(nickname) {
    const item = ([k, label, need]) => `<label class="choice"><input type="checkbox" data-c="${k}" /><span class="choice-main"><span class="choice-title">${label} <span class="subtle">${need ? '(필수)' : '(선택)'}</span></span>${k === 'marketing' ? '<span class="choice-sub">새 기능과 혜택을 앱 푸시로 알려 드려요. 설정에서 언제든 끌 수 있어요.</span>' : ''}</span></label>`;
    App.ui.modal({
      title: '약관 동의', confirmText: '동의하고 시작하기',
      body: `<label class="choice au-all"><input type="checkbox" data-c="all" /><span class="choice-main"><span class="choice-title">모두 동의</span></span></label>
        <div class="au-terms" role="group" aria-label="약관" aria-describedby="au-terms-e">${TERMS.map(item).join('')}</div><p class="field-error" id="au-terms-e" role="alert" hidden></p>`,
      onOpen(m) {
        const box = (k) => m.querySelector(`[data-c="${k}"]`); const err = m.querySelector('#au-terms-e');
        m.addEventListener('change', (ev) => {
          const k = ev.target.dataset.c; if (!k) return;
          if (k === 'all') TERMS.forEach(([x]) => { box(x).checked = ev.target.checked; });
          box('all').checked = TERMS.every(([x]) => box(x).checked);
          if (TERMS.every(([x, , need]) => !need || box(x).checked)) err.hidden = true;
        });
      },
      onConfirm(m) {
        const on = (k) => m.querySelector(`[data-c="${k}"]`).checked;
        if (!TERMS.every(([k, , need]) => !need || on(k))) { const err = m.querySelector('#au-terms-e'); err.innerHTML = `${App.icon('warning', 15)}필수 항목에 동의해 주세요.`; err.hidden = false; return false; }
        const agreed = Object.fromEntries(TERMS.map(([k]) => [k, on(k)]));
        setTimeout(() => { App.auth.loginKakao(nickname); App.store.addConsents(agreed); App.afterLogin(); }, 0); return true;
      },
    });
  }

  App.screens.login = {
    title: '로그인', layout: 'full',
    render() {
      const brand = '<div class="brand"><img class="brand-logo" src="assets/vita-logo.svg" alt="vita" /></div>';
      return `<div class="auth"><section class="auth-brand">${brand}
          <div class="au-pitch"><div><h2>편하게 말한 경험이<br>이력서 한 줄이 돼요</h2>
            <p>AI와 이야기하거나 GitHub를 연결하면 경험 카드로 정리하고, 이력서와 자소서까지 이어 써요.</p></div>${App.ui.character([], 'au-char')}</div>
          ${paperHTML()}</section>
        <section class="auth-form">${brand}${App.ui.character([], 'au-char-sm')}<h1>로그인</h1>
          <p class="au-lead">처음이면 카카오 계정으로 바로 가입돼요.</p>
          <button type="button" class="btn btn-lg btn-block au-kakao" data-kakao>${App.icon('kakao', 20)}카카오 로그인</button>
          ${App.auth.DEV_LOGIN ? '<button type="button" class="btn btn-lg btn-block au-demo" data-demo>예시 계정으로 둘러보기</button>' : ''}
          <p class="field-hint au-note">프로토타입이라 계정과 데이터는 이 브라우저에만 저장돼요.</p>
        </section></div>`;
    },
    mount(root) {
      root.querySelector('[data-kakao]').onclick = () => { if (App.auth.joined()) { App.auth.loginKakao(); App.afterLogin(); } else kakaoModal(); };
      const demo = root.querySelector('[data-demo]'); if (demo) demo.onclick = () => { App.auth.loginDemo(); App.afterLogin(); };
      return play(root);
    },
  };
})(window.App);
