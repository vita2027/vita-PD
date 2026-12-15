/* 오늘의 질문 — 프로젝트 화면의 경험 카드 위. 날마다 질문 하나를 보여 주고 그 자리에서 답한다.
   질문과 답은 프로젝트마다 하나인 숨은 대화방(chat.daily)에 쌓이고, 답은 AI 채팅과 똑같이 경험 카드에 담긴다 (App.chat.respond) */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon; const C = App.chat;
  const who = () => (App.auth.current() || {}).id;
  const typing = new Map(); const drafts = new Map(); // 계정:대화방 → 답하는 중 / 쓰다 만 글
  const keyOf = (c) => `${who()}:${c.id}`;
  let view = null; // 지금 보이는 구역 { pid, draw }

  const room = (pid) => { S.ensureDaily(); const c = S.dailyOf(pid); C.askToday(c); return c; };
  // 날마다 나눈 묶음 [{ day, q, rest }] (오래된 날부터)
  function daysOf(c) {
    const out = []; c.msgs.forEach((m) => { if (m.daily) out.push({ day: m.daily, q: m, rest: [] }); else if (out.length) out[out.length - 1].rest.push(m); }); return out;
  }
  const dayLabel = (day) => { const d = S.parseDay(day); const y = d.getFullYear(); return `${y === new Date().getFullYear() ? '' : `${y}년 `}${d.getMonth() + 1}월 ${d.getDate()}일`; };

  // 이 답에서 바꾼 카드. 누르면 경험 카드 화면으로
  function touchHTML(t) {
    const e = S.get(t.card); const names = (t.fields || []).map((f) => C.LABEL[f] || (f === 'keywords' ? '역량' : '')).filter(Boolean).join(', ');
    const inner = `${I('card', 16)}<span class="chat-touch-title">${esc(e ? e.title : t.title || '경험 카드')}</span><span class="chat-touch-f">${e ? `${t.created ? '새 카드' : names}` : '지워진 카드'}</span>`;
    return e ? `<a class="chat-touch" href="#/card/${encodeURIComponent(e.id)}">${inner}</a>` : `<span class="chat-touch">${inner}</span>`;
  }
  const aiHTML = (inner) => `<div class="chat-m is-ai"><div class="chat-ai"><span class="sr-only">AI</span>${inner}</div></div>`;
  function msgHTML(m, p) {
    if (m.who === 'me') return `<div class="chat-m is-me"><div class="chat-b"><span class="sr-only">나</span>${esc(m.text)}</div></div>`;
    const gh = m.kind === 'link' ? `<div>${(p.repos || []).length ? `<a class="btn btn-sm" href="#/vault/p/${encodeURIComponent(p.id)}/github">${I('github', 16)}GitHub에서 찾기</a>` : `<button type="button" class="btn btn-sm" data-act="connect">${I('github', 16)}GitHub 연결</button>`}</div>` : '';
    return aiHTML(`${m.touch ? touchHTML(m.touch) : ''}<p class="chat-t">${esc(m.text)}</p>${m.kind === 'confirm' ? App.chatView.confirmHTML(m) : gh}`);
  }
  function pastHTML(days, p) {
    const list = days.filter((d) => d.rest.some((m) => m.who === 'me')).reverse(); if (!list.length) return '';
    return `<details class="dq-past"><summary>${I('chevron-right', 16)}지난 질문 <span class="count">${list.length}</span></summary>
      <div class="dq-past-list" tabindex="0" aria-label="지난 질문과 답">${list.map((d) => `<article><h3><time>${dayLabel(d.day)}</time>${esc(d.q.text)}</h3>${d.rest.map((m) => msgHTML(m, p)).join('')}</article>`).join('')}</div></details>`;
  }
  function innerHTML(p) {
    const c = room(p.id); const days = daysOf(c); const now = days[days.length - 1]; const done = C.answeredToday(c); const busy = typing.has(keyOf(c));
    return `<div class="dq-card"><p class="dq-q" id="dq-q">${esc(now.q.text)}</p>
        ${now.rest.length || busy ? `<div class="dq-talk">${now.rest.map((m) => msgHTML(m, p)).join('')}${busy ? aiHTML('<div class="chat-typing"><span class="sr-only">답을 쓰는 중</span><i></i><i></i><i></i></div>') : ''}</div>` : ''}
        <form class="dq-form" data-dq-form><textarea class="textarea" rows="1" data-dq-text aria-label="오늘의 질문에 답하기" aria-describedby="dq-q" placeholder="${done ? '이어서 적어 주세요' : '한 줄이어도 괜찮아요. AI가 경험 카드에 담아요'}"></textarea><button type="submit" class="icon-btn chat-send" aria-label="답하기">${I('send', 20)}</button></form>
        <p class="sr-only" role="status" data-dq-live></p></div>
      ${pastHTML(days.slice(0, -1), p)}`;
  }
  const headHTML = (p) => `<h2 class="section-title">오늘의 질문${C.answeredToday(S.dailyOf(p.id)) ? `<span class="dq-done">${I('check', 15)}오늘 답했어요</span>` : ''}</h2>`;

  // 화면을 떠나도 답은 남는다. 그사이 로그아웃하거나 프로젝트를 지우거나 보관하면 쓰지 않는다
  async function answer(pid) {
    const c = S.dailyOf(pid); const k = keyOf(c); const tok = {}; typing.set(k, tok); if (view && view.pid === pid) view.draw();
    await App.ai.think(650);
    if (typing.get(k) !== tok) return; typing.delete(k);
    const now = S.dailyOf(pid); const last = now && now.msgs[now.msgs.length - 1];
    if (now && keyOf(now) === k && last.who === 'me') S.addMsg(now.id, C.respond(now));
    if (view && view.pid === pid) view.draw({ changed: true, say: true });
  }

  App.daily = {
    html(p) { const inner = innerHTML(p); return `<section class="section dq" data-dq><div data-dq-head>${headHTML(p)}</div><div data-dq-body>${inner}</div></section>`; },
    // onChange: 카드가 바뀌었을 수 있을 때. focus: 들어오자마자 답하는 칸으로
    mount(root, p, { onChange, focus }) {
      const box = root.querySelector('[data-dq]'); const pid = p.id; const $ = (s) => box.querySelector(s); const chat = () => S.dailyOf(pid);
      const grow = () => { const t = $('[data-dq-text]'); t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight + 2) + 'px'; t.style.overflowY = t.scrollHeight > 200 ? 'auto' : 'hidden'; $('.chat-send').disabled = !t.value.trim() || typing.has(keyOf(chat())); };
      const fill = () => { $('[data-dq-text]').value = drafts.get(keyOf(chat())) || ''; grow(); };
      function draw({ changed, say } = {}) {
        const pr = S.getProject(pid); if (!pr || !box.isConnected) return;
        const past = $('.dq-past'); const open = past && past.open; const y = open ? $('.dq-past-list').scrollTop : 0; const had = box.contains(document.activeElement);
        $('[data-dq-body]').innerHTML = innerHTML(pr); $('[data-dq-head]').innerHTML = headHTML(pr); fill();
        if (open) { $('.dq-past').open = true; $('.dq-past-list').scrollTop = y; }
        if (had) $('[data-dq-text]').focus({ preventScroll: true });
        if (say) { const l = chat().msgs; $('[data-dq-live]').textContent = l[l.length - 1].text; }
        if (changed) onChange();
      }
      function submit() {
        const c = chat(); const text = $('[data-dq-text]').value.trim(); if (!text || typing.has(keyOf(c))) return;
        C.askToday(c); drafts.delete(keyOf(c)); S.addMsg(c.id, { who: 'me', text }); answer(pid); // 자정을 넘겼으면 새 질문에 답한 것으로
      }
      const on = {
        submit(ev) { if (ev.target.matches('[data-dq-form]')) { ev.preventDefault(); submit(); } },
        keydown(ev) { if (ev.target.matches('[data-dq-text]') && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); submit(); } },
        input(ev) { if (ev.target.matches('[data-dq-text]')) { drafts.set(keyOf(chat()), ev.target.value); grow(); } },
        // 「카드 바꾸기 전에 묻기」가 켜져 있을 때, 그리고 카드를 지우기 전
        click(ev) {
          const b = ev.target.closest('[data-do^="cf-"]'); if (!b) return; const all = b.dataset.do === 'cf-all';
          if (all) { S.setCardPerm('auto'); App.ui.toast('이제 묻지 않고 바로 카드에 반영할게요'); }
          const r = C.decide(chat().id, b.dataset.id, b.dataset.do !== 'cf-no'); if (r) S.addMsg(chat().id, r.msg); draw({ changed: true, say: true });
        },
      };
      Object.entries(on).forEach(([n, f]) => box.addEventListener(n, f));
      const me = view = { pid, draw }; fill();
      if (focus) { box.scrollIntoView({ block: 'center' }); $('[data-dq-text]').focus({ preventScroll: true }); }
      const l = chat().msgs; if (l[l.length - 1].who === 'me' && !typing.has(keyOf(chat()))) answer(pid); // 답을 쓰다 새로 고쳤으면 이어서
      return () => { if (view === me) view = null; };
    },
  };
})(window.App);
