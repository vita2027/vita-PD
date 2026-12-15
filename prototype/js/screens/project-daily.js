/* 오늘의 질문 — 프로젝트 화면의 경험 카드 위. 날마다 정해 둔 질문 하나를 보여 주고, 답은 적은 그대로 남긴다.
   AI를 쓰지 않는다: 답해도 응답이 없고 경험 카드도 바뀌지 않는다. 질문과 답은 프로젝트마다 하나인 숨은 대화방(chat.daily)에 쌓인다 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;
  const drafts = new Map(); const keyOf = (c) => `${(App.auth.current() || {}).id}:${c.id}`; // 계정:대화방 → 쓰다 만 글

  /* ---------- 질문: 정해 둔 목록에서 날짜로 고른다. 같은 날에는 같은 질문. 완료한 프로젝트에는 지난 일을 떠올리게 하는 질문만 ---------- */
  const PROMPTS = [
    '오늘 이 프로젝트에서 한 일 중 가장 기억에 남는 건 뭐였나요?',
    '최근에 가장 오래 고민한 문제는 뭐였나요? 어떻게 풀었는지도 들려주세요.',
    '최근에 팀원에게 설명하거나 설득한 일이 있었나요?',
    '처음 계획과 다르게 바뀐 게 있었다면 무엇이었고, 왜 바뀌었나요?',
    '숫자로 말할 수 있는 변화가 있었나요? 시간, 횟수, 비율 같은 것도 좋아요.',
    '새로 배워서 바로 써먹은 게 있나요?',
    '실수했던 일과, 그다음에 어떻게 했는지 들려주세요.',
    '누군가에게 도움을 받거나 준 일이 있었나요?',
  ];
  const PAST = [
    '이 프로젝트에서 가장 기억에 남는 순간은 언제였나요? 무엇을 했는지도 들려주세요.',
    '이 프로젝트에서 가장 오래 고민한 문제는 뭐였나요? 어떻게 풀었나요?',
    '이 프로젝트를 다시 한다면 무엇을 다르게 해 보고 싶나요? 그렇게 생각한 계기가 된 일이 있었나요?',
    '함께한 사람들과 의견이 달랐던 적이 있었나요? 어떻게 맞춰 갔나요?',
    '이 프로젝트가 끝난 뒤 달라진 게 있었나요? 숫자로 말할 수 있으면 더 좋아요.',
    '이 프로젝트에서 맡지 않아도 됐지만 스스로 나서서 한 일이 있었나요?',
  ];
  const seedOf = (t) => [...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  function questionOf(projectId, day) { const list = (S.getProject(projectId) || {}).status === 'done' ? PAST : PROMPTS; return list[seedOf(day + projectId) % list.length]; }
  // 오늘 질문이 아직 없으면 남긴다
  function askToday(chat) {
    const day = S.localDay(); if (!chat || !chat.daily) return; const text = questionOf(chat.projectId, day);
    const q = chat.msgs.find((m) => m.daily === day); if (!q) { S.addMsg(chat.id, { who: 'ai', daily: day, text }); return; }
    if (q.card && !answeredToday(chat)) S.updateMsg(chat.id, q.id, { text, card: null, stage: null }); // 예전에 남긴 「카드의 빈칸」 질문은 바꾼다
  }
  // 오늘의 질문에 답했는가 (오늘 그 방에 말을 남겼는가)
  const answeredToday = (chat) => !!chat && chat.msgs.some((m) => m.who === 'me' && String(m.at || '').startsWith(S.localDay()));

  /* ---------- 그리기 ---------- */
  const room = (pid) => { S.ensureDaily(); const c = S.dailyOf(pid); askToday(c); return c; };
  // 날마다 나눈 묶음 [{ day, q, answers }] (오래된 날부터). 예전에 저장된 AI 답은 보이지 않는다
  function daysOf(c) {
    const out = []; c.msgs.forEach((m) => { if (m.daily) out.push({ day: m.daily, q: m, answers: [] }); else if (out.length && m.who === 'me') out[out.length - 1].answers.push(m); }); return out;
  }
  const dayLabel = (day) => { const d = S.parseDay(day); const y = d.getFullYear(); return `${y === new Date().getFullYear() ? '' : `${y}년 `}${d.getMonth() + 1}월 ${d.getDate()}일`; };
  const answersHTML = (d) => d.answers.map((m) => `<p class="dq-a">${esc(m.text)}</p>`).join('');
  function pastHTML(days) {
    const list = days.filter((d) => d.answers.length).reverse(); if (!list.length) return '';
    return `<details class="dq-past"><summary>${I('chevron-right', 16)}지난 질문 <span class="count">${list.length}</span></summary>
      <div class="dq-past-list" tabindex="0" aria-label="지난 질문과 답">${list.map((d) => `<article><h3><time>${dayLabel(d.day)}</time>${esc(d.q.text)}</h3>${answersHTML(d)}</article>`).join('')}</div></details>`;
  }
  function innerHTML(p) {
    const days = daysOf(room(p.id)); const now = days[days.length - 1];
    return `<div class="dq-card"><p class="dq-q" id="dq-q">${esc(now.q.text)}</p>
        ${now.answers.length ? `<div class="dq-answers">${answersHTML(now)}</div>` : ''}
        <form class="dq-form" data-dq-form><textarea class="textarea" rows="1" data-dq-text aria-label="오늘의 질문에 답하기" aria-describedby="dq-q" placeholder="${now.answers.length ? '더 적을 내용이 있으면 이어서 적어 주세요' : '한 줄이어도 괜찮아요'}"></textarea><button type="submit" class="icon-btn chat-send" aria-label="답 남기기">${I('send', 20)}</button></form></div>
      ${pastHTML(days.slice(0, -1))}`;
  }
  const headHTML = (p) => `<h2 class="section-title">오늘의 질문<span role="status">${answeredToday(S.dailyOf(p.id)) ? `<span class="dq-done">${I('check', 15)}오늘 답했어요</span>` : ''}</span></h2>`;

  App.daily = {
    askToday, answeredToday,
    html(p) { const inner = innerHTML(p); return `<section class="section dq" data-dq><div data-dq-head>${headHTML(p)}</div><div data-dq-body>${inner}</div></section>`; },
    // focus: 들어오자마자 답하는 칸으로
    mount(root, p, { focus }) {
      const box = root.querySelector('[data-dq]'); const pid = p.id; const $ = (s) => box.querySelector(s); const chat = () => S.dailyOf(pid);
      const grow = () => { const t = $('[data-dq-text]'); t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight + 2) + 'px'; t.style.overflowY = t.scrollHeight > 200 ? 'auto' : 'hidden'; $('.chat-send').disabled = !t.value.trim(); };
      const fill = () => { $('[data-dq-text]').value = drafts.get(keyOf(chat())) || ''; grow(); };
      function submit() {
        const c = chat(); const text = $('[data-dq-text]').value.trim(); if (!text) return;
        askToday(c); drafts.delete(keyOf(c)); S.addMsg(c.id, { who: 'me', text }); // 자정을 넘겼으면 새 질문에 답한 것으로
        const past = $('.dq-past'); const open = past && past.open; const y = open ? $('.dq-past-list').scrollTop : 0; const pr = S.getProject(pid);
        $('[data-dq-body]').innerHTML = innerHTML(pr); $('[data-dq-head]').innerHTML = headHTML(pr); fill();
        if (open) { $('.dq-past').open = true; $('.dq-past-list').scrollTop = y; }
        $('[data-dq-text]').focus({ preventScroll: true });
      }
      box.addEventListener('submit', (ev) => { ev.preventDefault(); submit(); });
      box.addEventListener('keydown', (ev) => { if (ev.target.matches('[data-dq-text]') && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); submit(); } });
      box.addEventListener('input', (ev) => { if (ev.target.matches('[data-dq-text]')) { drafts.set(keyOf(chat()), ev.target.value); grow(); } });
      fill();
      if (focus) { box.scrollIntoView({ block: 'center' }); $('[data-dq-text]').focus({ preventScroll: true }); }
    },
  };
})(window.App);
