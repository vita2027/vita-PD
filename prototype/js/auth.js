/* 계정 (목업): App.auth — 로그인은 카카오 하나뿐이다. 서버가 없으므로 카카오에 실제로 요청하지 않고 이 브라우저에만 저장한다.
   처음 로그인하면 가입된다. 데이터는 계정마다 따로 저장한다 (App.store.dataKey) */
window.App = window.App || {};
(function (App) {
  const DEV_LOGIN = true; // 개발하는 동안만: 로그인 화면에 「예시 계정으로 둘러보기」를 보인다. 출시할 때 false
  const ACCOUNT = 'rewrite-kakao'; const SESSION = 'rewrite-session';
  const DEMO = { id: 'demo', email: 'junho@example.com', name: '김준호', demo: true };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } };
  const kakao = () => read(ACCOUNT, null); // 이 브라우저에서 가입한 카카오 계정 하나
  const hex = (buf) => [...buf].map((b) => b.toString(16).padStart(2, '0')).join('');
  const pub = (a) => (a ? { id: a.id, email: a.email || '', name: a.name, demo: !!a.demo } : null);
  function open(account) { write(SESSION, account.id); App.store.switchAccount(); return pub(account); }

  App.auth = {
    DEV_LOGIN,
    // 지금 로그인한 계정 { id, email(없을 수 있다), name, demo } | null
    current() {
      const id = read(SESSION, null); if (!id) return null;
      const a = id === DEMO.id ? DEMO : kakao(); return a && a.id === id ? pub(a) : null;
    },
    // 이 브라우저에서 카카오로 가입한 적이 있는가
    joined() { return !!kakao(); },
    // 가입한 적이 있으면 그 계정으로, 없으면 카카오 닉네임으로 새로 가입한다
    loginKakao(nickname) {
      const a = kakao(); if (a) return open(a);
      const n = { id: 'u' + hex(crypto.getRandomValues(new Uint8Array(6))), email: '', name: String(nickname || '').trim(), createdAt: App.store.localDay() };
      write(ACCOUNT, n);
      return open(n);
    },
    loginDemo() { return open(DEMO); },
    logout() { try { localStorage.removeItem(SESSION); } catch (e) { /* ignore */ } App.store.switchAccount(); },
    // 탈퇴: 계정과 그 계정의 데이터를 모두 지운다 (예시 계정은 데이터만 처음 상태로)
    remove() {
      const me = this.current(); if (!me) return;
      try { if (!me.demo) localStorage.removeItem(ACCOUNT); localStorage.removeItem(App.store.dataKey(me.id)); localStorage.removeItem(`rewrite-chat-fold:${me.id}`); } catch (e) { /* ignore */ }
      this.logout();
    },
    rename(name) { const me = this.current(); if (!me || me.demo) return; write(ACCOUNT, Object.assign(kakao(), { name })); },
  };
})(window.App);
