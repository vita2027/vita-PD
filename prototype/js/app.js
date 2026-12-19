/* App shell: 로그인 확인 → 사이드바 + 상단바 + 화면. */
(function (App) {
  const esc = (s) => App.ui.esc(s);
  const NAV = [
    { href: '#/home', name: 'home', icon: 'home', label: '홈' },
    { href: '#/chat', name: 'chat', icon: 'chat', label: 'AI 채팅' },
    { href: '#/vault', name: 'vault', icon: 'wiki', label: '경험 위키' },
    { href: '#/timeline', name: 'timeline', icon: 'timeline', label: '경험 타임라인' },
    { href: '#/resume', name: 'resume', icon: 'resume', label: '이력서' },
    { href: '#/apply', name: 'apply', icon: 'building', label: '지원 기업', apps: true },
  ];
  const MOBILE = [['home', '홈'], ['chat', 'AI 채팅'], ['vault', '위키'], ['resume', '이력서'], ['apply', '지원']];
  const PUBLIC = new Set(['login']); // 로그인하지 않아도 볼 수 있는 화면
  // 메뉴에 없는 화면 → 어느 메뉴에 속하는지 (사이드바 강조)
  const NAV_PARENT = { card: 'vault', projects: 'vault', projectGithub: 'vault' };

  let cleanup = null;
  let returnTo = null; // 로그인하면 돌아갈 곳 { hash, who: 그때 쓰던 계정 }. 다른 계정으로 들어오면 쓰지 않는다
  let lastWho = '';

  // 지원 기업 하위 메뉴 (진행 중인 기업마다 하나씩)
  function appSubnav(currentId) {
    const apps = App.store.activeApps(); if (!apps.length) return '';
    return `<div class="nav-sub">${apps.map((a) => `<a class="nav-sub-item ${currentId === a.id ? 'active' : ''}" href="#/apply/${a.id}" ${currentId === a.id ? 'aria-current="page"' : ''} title="${esc(a.company)} ${esc(a.job)}"><span class="nav-sub-name">${esc(a.company)}</span></a>`).join('')}</div>`;
  }
  // 계정 메뉴 (사이드바 아래 · 모바일 상단바)
  function accountMenu(compact) {
    const u = App.store.state.user; const me = App.auth.current();
    return `<div class="menu ${compact ? '' : 'menu-up'}">
      <button type="button" class="account" aria-haspopup="menu" aria-expanded="false" aria-label="계정 메뉴"><span class="avatar">${esc((u.name || '나').slice(0, 1))}</span><span class="account-text"><span class="account-name">${esc(u.name)}</span><span class="account-email">${esc(me ? me.email || '카카오 로그인' : '')}</span></span>${App.icon('more', 18)}</button>
      <div class="menu-list"><a href="#/settings">${App.icon('settings', 16)}설정</a>${compact ? `<a href="#/timeline">${App.icon('timeline', 16)}경험 타임라인</a><a href="#/archive">${App.icon('archive', 16)}보관함</a>` : ''}<button type="button" data-logout>${App.icon('logout', 16)}로그아웃</button></div>
    </div>`;
  }
  function sidebar(active, params) {
    const n = App.store.archive().length + App.store.shelf().length;
    return `<aside class="sidebar">
      <a class="brand" href="#/home"><img class="brand-logo" src="assets/vita-logo.svg" alt="vita" /></a>
      <nav aria-label="메뉴">${NAV.map((x) => `<a class="nav-item ${active === x.name && !(x.apps && params.id) ? 'active' : ''}" href="${x.href}" ${active === x.name && !(x.apps && params.id) ? 'aria-current="page"' : ''}><span class="ico">${App.icon(x.icon, 20)}</span><span class="nav-label">${x.label}</span></a>${x.apps ? appSubnav(active === 'apply' ? params.id : '') : ''}`).join('')}</nav>
      <div class="sidebar-foot">
        <a class="sidebar-link ${active === 'archive' ? 'active' : ''}" href="#/archive" ${active === 'archive' ? 'aria-current="page"' : ''}><span class="ico">${App.icon('archive', 20)}</span><span class="nav-label">보관함</span>${n ? `<span class="sidebar-count">${n}</span>` : ''}</a>
        ${accountMenu(false)}
      </div>
    </aside>`;
  }

  // 주소가 가리키는 것이 없으면(지워졌거나 보관했거나 잘못된 주소) 알리고 보낼 목록 [있는가, 목록, 알림]
  const has = (get) => (p) => !!App.store[get](p.id);
  const GONE = {
    card: [has('get'), '#/vault?view=cards', '지워졌거나 보관한 경험 카드예요'],
    projects: [has('getProject'), '#/vault', '지워졌거나 보관한 프로젝트예요'],
    projectGithub: [has('getProject'), '#/vault', '지워졌거나 보관한 프로젝트예요'],
    chat: [(p) => !p.room || p.room === 'new' || !!App.store.getChat(p.room), '#/chat', '지워졌거나 보관한 대화방이에요'],
    apply: [(p) => !p.id || !!App.store.getApp(p.id), '#/apply', '지워진 지원 기업이에요'],
    resume: [(p) => !p.id || !!App.store.getSubmission(p.id), '#/resume', '지워진 이력서예요'],
    notfound: [() => false, '#/home', '없는 화면이에요'],
  };

  // 로그인 여부에 따라 보여 줄 주소를 정한다. 다른 곳으로 보내야 하면 그 주소를 돌려준다
  function guard(name, params) {
    const me = App.auth.current();
    if (!me) { if (PUBLIC.has(name)) return ''; returnTo = location.hash && location.hash !== '#/home' ? { hash: location.hash, who: lastWho } : null; return '#/login'; }
    lastWho = me.id;
    const onboarded = App.store.state.user.onboarded;
    if (PUBLIC.has(name)) return onboarded ? '#/home' : '#/onboarding';
    if (!onboarded && name !== 'onboarding' && name !== 'github') return '#/onboarding';
    if (onboarded && name === 'onboarding') return '#/home';
    const gone = GONE[name]; if (gone && !gone[0](params)) { App.ui.toast(gone[2]); return gone[1]; }
    if (name === 'projectGithub' && !App.repoFlow.canRead(App.store.getProject(params.id))) return '#/vault/p/' + encodeURIComponent(params.id); // 연결은 프로젝트 화면에서 한다
    return '';
  }

  // move: 다른 화면으로 옮겨 왔는가. 새로 들어가면 맨 위부터, 뒤로·앞으로 가면 보던 자리부터 보인다
  const spots = {}; let spot = ''; let seq = Date.now();
  function render(move) {
    const key = App.ui.focusKey(document.activeElement);
    if (move === true) { spots[spot] = window.scrollY; spot = (history.state || {}).spot || ''; }
    const top = move !== true ? window.scrollY : spots[spot] || 0;
    if (!spot || !(history.state || {}).spot) { spot = String(++seq); history.replaceState({ spot }, ''); }
    if (cleanup) {
      const n = App.store.writes; const seen = document.querySelector('.toast');
      try { cleanup(); } catch (e) { console.error(e); } cleanup = null;
      // 저장을 누르지 않고 떠나서 대신 저장했으면 알린다. 화면이 따로 알렸거나 되돌리기 알림이 떠 있으면 덮지 않는다
      const t = document.querySelector('.toast'); if (move === true && App.store.writes !== n && t === seen && !(t && t.querySelector('button'))) App.ui.toast('저장했어요');
    }
    const moved = App.dailyHash(location.hash); if (moved) { location.replace(moved); return; }
    const { name, params } = App.matchRoute(location.hash);
    const go = guard(name, params); if (go) { location.replace(go); return; }
    const screen = App.screens[name];
    const root = document.getElementById('app');
    const body = screen.render(params);
    if (screen.layout === 'full') {
      root.innerHTML = `<div class="fullscreen">${body}</div>`;
      document.title = 'vita';
    } else {
      const title = typeof screen.title === 'function' ? screen.title(params) : (screen.title || '');
      const navName = NAV_PARENT[name] || name;
      // 제목은 화면 안의 h1 하나뿐이다. 상단바는 세 가지:
      //  crumb(params) → [{label, href}] 가 있으면 위로 가는 경로 / bar: true 면 제목(h1)과 actions(params) / 둘 다 없으면 넓은 화면에서는 숨긴다
      const crumbs = screen.crumb ? (screen.crumb(params) || []) : [];
      document.title = `${title} | vita`;
      root.innerHTML = `<div class="shell ${screen.bar ? 'has-bar' : crumbs.length ? 'has-crumb' : 'is-plain'}">${sidebar(navName, params)}<main class="main">
        <div class="topbar">${screen.bar ? `<h1 class="page-title topbar-h1">${esc(title)}</h1>` : crumbs.length ? `<nav class="topbar-path" aria-label="경로">${App.icon('chevron-left', 16)}${crumbs.map((c) => `<a class="topbar-crumb" href="${c.href}">${esc(c.label)}</a>`).join('<span class="topbar-sep" aria-hidden="true">/</span>')}</nav>` : '<a class="brand" href="#/home"><img class="brand-logo" src="assets/vita-logo.svg" alt="vita" /></a>'}
          <div class="topbar-actions">${screen.actions ? screen.actions(params) : ''}</div>${accountMenu(true)}</div>
        <div id="screen">${body}</div></main>
        <nav class="mobile-nav" aria-label="메뉴">${MOBILE.map(([n, l]) => { const x = NAV.find((i) => i.name === n); return `<a href="${x.href}" class="${navName === n ? 'active' : ''}" ${navName === n ? 'aria-current="page"' : ''}><span class="ico">${App.icon(x.icon, 22)}</span><span class="nav-label">${l}</span></a>`; }).join('')}</nav>
      </div>`;
    }
    const mountRoot = root.querySelector('#screen') || root.querySelector('.fullscreen');
    if (screen.mount) cleanup = screen.mount(mountRoot, params) || null;
    window.scrollTo(0, top);
    if (document.activeElement === document.body && key && !document.querySelector('#modal-root > *')) App.ui.refocus(move === true ? null : key);
  }

  // 로그인한 뒤: 새 계정은 온보딩, 아니면 원래 가려던 곳
  App.afterLogin = () => { const me = App.auth.current(); const to = returnTo && (!returnTo.who || returnTo.who === me.id) ? returnTo.hash : ''; returnTo = null; App.navigate(App.store.state.user.onboarded ? to || '#/home' : '#/onboarding'); };
  App.logout = (all) => { if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; } if (all) App.store.endAllSessions(); else App.store.endSession(); App.auth.logout(); returnTo = null; App.ui.closeModal(); App.navigate('#/login'); App.ui.toast(all ? '모든 기기에서 로그아웃했어요' : '로그아웃했어요'); };

  // [data-chat] 버튼: 새 채팅을 연다 (data-chat-project · data-chat-card · data-chat-kw · data-chat-github)
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-chat]'); if (!b) return;
    ev.preventDefault();
    App.startChat({ projectId: b.getAttribute('data-chat-project') || '', cardId: b.getAttribute('data-chat-card') || '', keyword: b.getAttribute('data-chat-kw') || '', github: b.hasAttribute('data-chat-github') });
  });
  // 카드 아이템 공통 클릭 위임: [data-href]
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-href]');
    if (el && !ev.target.closest('button, a, input, textarea, select, label, .menu')) App.navigate(el.getAttribute('data-href'));
  });
  // 역량 고르기 (App.ui.kwPicker)
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-kwpick-k]'); if (!b) return;
    const on = b.getAttribute('aria-pressed') === 'true';
    if (!on && b.parentElement.querySelectorAll('[aria-pressed="true"]').length >= App.ui.MAX_KW) { App.ui.toast(`역량은 ${App.ui.MAX_KW}개까지 고를 수 있어요`); return; }
    b.setAttribute('aria-pressed', String(!on)); b.dispatchEvent(new CustomEvent('kwpick', { bubbles: true }));
  });
  // 목표 직무 고르기 (App.ui.jobPicker): 누르면 칸에 들어가고, 다시 누르면 지워진다. 칸의 글과 같은 버튼이 켜진다
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-job]'); if (!b) return;
    const i = b.closest('[data-jobpick]').querySelector('input'); i.value = b.getAttribute('aria-pressed') === 'true' ? '' : b.dataset.job; i.dispatchEvent(new Event('input', { bubbles: true }));
  });
  document.addEventListener('input', (ev) => {
    const box = ev.target.closest('[data-jobpick]'); if (!box) return;
    box.querySelectorAll('[data-job]').forEach((x) => { const on = x.dataset.job === ev.target.value.trim(); x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
  });
  // 공통 메뉴: .menu > button[aria-haspopup] + .menu-list
  const closeMenus = (except, focusBack) => document.querySelectorAll('.menu.is-open').forEach((m) => { if (m !== except) { m.classList.remove('is-open'); const b = m.querySelector('[aria-haspopup]'); b.setAttribute('aria-expanded', 'false'); if (focusBack && m.contains(document.activeElement)) b.focus(); } });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('.menu > [aria-haspopup]'); const m = b && b.parentElement; closeMenus(m);
    if (m) { const open = m.classList.toggle('is-open'); b.setAttribute('aria-expanded', String(open)); }
    if (ev.target.closest('[data-logout]')) App.logout();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') closeMenus(null, true); });

  // 직접 쓰는 칸의 저장·취소 (App.ui.wrFoot)
  const wrField = (el) => { const box = el.closest('[data-wr]'); return box && box.querySelector('textarea, input'); };
  const wrSave = (t) => { if (t.value !== t.defaultValue) t.dispatchEvent(new CustomEvent('wr-save', { bubbles: true })); };
  document.addEventListener('input', (ev) => { if (ev.target === wrField(ev.target)) App.ui.wrSync(ev.target); });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-wr-save], [data-wr-cancel]'); if (!b) return; const t = wrField(b);
    if (b.hasAttribute('data-wr-save')) wrSave(t); else { t.value = t.defaultValue; t.dispatchEvent(new Event('input', { bubbles: true })); t.focus(); }
  });
  // 여러 줄은 Ctrl·Cmd+Enter, 한 줄(input · data-one)은 Enter 로도 저장
  document.addEventListener('keydown', (ev) => { const t = ev.target; if (ev.key !== 'Enter' || ev.isComposing || !t.closest || t !== wrField(t)) return; if (t.matches('input, [data-one]') || ev.metaKey || ev.ctrlKey) { ev.preventDefault(); wrSave(t); } });

  App.rerender = () => render();
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', () => { App.ui.closeModal(); render(true); });
  // 다른 탭에서 로그아웃·로그인하면 따라간다
  // 같은 계정으로 다른 탭에서 저장했으면 그 내용을 읽어 두고, 이 탭으로 돌아올 때 다시 그린다
  let stale = false;
  window.addEventListener('storage', (ev) => {
    const me = App.auth.current();
    if (ev.key === 'rewrite-session') { App.ui.closeModal(); App.store.switchAccount(); render(); }
    else if (me && ev.key === App.store.dataKey(me.id)) { App.store.reload(); stale = true; }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && stale) { stale = false; render(); } });
  window.addEventListener('pageshow', (ev) => { if (ev.persisted) { App.store.switchAccount(); render(); } });
  window.addEventListener('DOMContentLoaded', () => { if (!location.hash) location.replace('#/home'); render(); });
})(window.App);
