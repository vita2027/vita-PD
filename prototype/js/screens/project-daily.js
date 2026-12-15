/* 오늘의 질문 — 프로젝트 화면의 경험 카드 위. 날마다 정해 둔 질문 하나를 보여 주고, 답은 적은 그대로 남긴다. 하루에 답 하나, 남긴 답은 그날 안에 고칠 수 있다.
   AI를 쓰지 않는다: 답해도 응답이 없고 경험 카드도 바뀌지 않는다. 질문과 답은 프로젝트마다 하나인 숨은 대화방(chat.daily)에 쌓인다 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;
  const drafts = new Map(); const keyOf = (c) => `${(App.auth.current() || {}).id}:${c.id}`; // 계정:대화방 → 쓰다 만 글
  let editing = null; // 고치고 있는 답(메시지 id)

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
    if ((q.card || q.text !== text) && !answeredToday(chat)) S.updateMsg(chat.id, q.id, { text, card: null, stage: null }); // 프로젝트를 완료하거나 다시 진행하면 질문도 바뀐다
  }
  // 오늘의 질문에 답했는가 (오늘 그 방에 말을 남겼는가)
  const answeredToday = (chat) => !!chat && chat.msgs.some((m) => m.who === 'me' && String(m.at || '').startsWith(S.localDay()));

  /* ---------- 그리기 ---------- */
  const room = (pid) => { S.ensureDaily(); const c = S.dailyOf(pid); askToday(c); oneADay(c); return c; };
  // 예전에는 하루에 여러 번 적을 수 있었다. 같은 날의 답은 하나로 합친다
  function oneADay(c) {
    let first = null; const extra = c.msgs.filter((m) => { if (m.daily) first = null; else if (m.who === 'me') { if (first) { first.text += '\n' + m.text; return true; } first = m; } return false; });
    if (extra.length) { c.msgs = c.msgs.filter((m) => !extra.includes(m)); S.touch(); }
  }
  // 날마다 나눈 묶음 [{ day, q, answer }] (오래된 날부터). 예전에 저장된 AI 답은 보이지 않는다
  function daysOf(c) {
    const out = []; c.msgs.forEach((m) => { if (m.daily) out.push({ day: m.daily, q: m, answer: null }); else if (out.length && m.who === 'me') out[out.length - 1].answer = m; }); return out;
  }
  const answerHTML = (m) => `<p class="dq-a">${esc(m.text)}</p>`;
  function pastHTML(days) {
    const list = days.filter((d) => d.answer).reverse(); if (!list.length) return '';
    return `<details class="dq-past"><summary>${I('chevron-right', 16)}지난 질문 <span class="count">${list.length}</span></summary>
      <div class="dq-past-list" tabindex="0" aria-label="지난 질문과 답">${list.map((d) => `<article><h3><time>${App.ui.date(d.day)}</time> ${esc(d.q.text)}</h3>${answerHTML(d.answer)}</article>`).join('')}</div></details>`;
  }
  function innerHTML(p) {
    const days = daysOf(room(p.id)); const now = days[days.length - 1];
    const a = now.answer; const edit = a && editing === a.id;
    const form = `<form class="dq-form" data-dq-form><textarea class="textarea" rows="1" data-dq-text maxlength="1000" aria-label="${edit ? '답 수정' : '오늘의 질문에 답하기'}" aria-describedby="dq-q" placeholder="한 줄이어도 괜찮아요"></textarea>${edit ? '' : `<button type="submit" class="icon-btn chat-send" data-dq-save aria-label="답 남기기">${I('send', 20)}</button>`}
        ${edit ? '<div class="dq-acts"><button type="button" class="btn btn-sm btn-ghost" data-dq="cancel">취소</button><button type="submit" class="btn btn-sm btn-primary" data-dq-save>저장</button></div>' : ''}</form>`;
    return `<div class="dq-card"><p class="dq-q" id="dq-q">${esc(now.q.text)}</p>
        ${a && !edit ? `<div class="dq-mine">${answerHTML(a)}<button type="button" class="btn btn-sm btn-ghost" data-dq="edit" aria-label="답 수정">${I('edit', 15)}수정</button><button type="button" class="btn btn-sm btn-ghost" data-dq="del" aria-label="답 삭제">${I('trash', 15)}삭제</button></div>` : form}</div>
      ${pastHTML(days.slice(0, -1))}`;
  }
  const headHTML = (p) => `<h2 class="section-title">오늘의 질문<span role="status">${answeredToday(S.dailyOf(p.id)) ? `<span class="dq-done">${I('check', 15)}오늘 답했어요</span>` : ''}</span></h2>`;

  App.daily = {
    askToday, answeredToday,
    html(p) { const inner = innerHTML(p); return `<section class="section dq" data-dq><div data-dq-head>${headHTML(p)}</div><div data-dq-body>${inner}</div></section>`; },
    // focus: 들어오자마자 답하는 칸으로
    mount(root, p, { focus }) {
      const box = root.querySelector('[data-dq]'); const pid = p.id; const $ = (s) => box.querySelector(s); const chat = () => S.dailyOf(pid);
      const field = () => $('[data-dq-text]');
      const grow = () => { const t = field(); if (!t) return; t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight + 2) + 'px'; t.style.overflowY = t.scrollHeight > 200 ? 'auto' : 'hidden'; $('[data-dq-save]').disabled = !t.value.trim(); };
      const fill = () => { const t = field(); if (!t) return; const m = editing && chat().msgs.find((x) => x.id === editing); t.value = drafts.get(keyOf(chat())) || (m ? m.text : ''); grow(); };
      function draw() {
        const past = $('.dq-past'); const open = past && past.open; const y = open ? $('.dq-past-list').scrollTop : 0; const pr = S.getProject(pid);
        $('[data-dq-body]').innerHTML = innerHTML(pr); $('[data-dq-head]').innerHTML = headHTML(pr); fill();
        if (open) { $('.dq-past').open = true; $('.dq-past-list').scrollTop = y; }
        const t = field(); if (editing && t) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } else { const b = $('[data-dq=edit]') || t; b.focus({ preventScroll: true }); }
      }
      const close = () => { editing = null; drafts.delete(keyOf(chat())); draw(); };
      function submit() {
        const c = chat(); const text = field().value.trim(); if (!text) return;
        if (editing) S.updateMsg(c.id, editing, { text }); else { askToday(c); S.addMsg(c.id, { who: 'me', text }); } // 자정을 넘겼으면 새 질문에 답한 것으로
        close();
      }
      function del() {
        const c = chat(); const d = daysOf(c); const m = d[d.length - 1].answer; const who = (App.auth.current() || {}).id; const at = c.msgs.indexOf(m);
        c.msgs.splice(at, 1); S.touch(); draw();
        App.ui.toast('답을 삭제했어요', { action: '되돌리기', onAction: () => { const x = chat(); if ((App.auth.current() || {}).id !== who || !x || answeredToday(x)) return; x.msgs.splice(at, 0, m); S.touch(); if (box.isConnected) draw(); } });
      }
      box.addEventListener('submit', (ev) => { ev.preventDefault(); submit(); });
      box.addEventListener('click', (ev) => { const b = ev.target.closest('[data-dq]'); if (!b || b === box) return; if (b.dataset.dq === 'cancel') close(); else if (b.dataset.dq === 'del') del(); else { const d = daysOf(chat()); editing = d[d.length - 1].answer.id; draw(); } });
      box.addEventListener('keydown', (ev) => {
        if (!ev.target.matches('[data-dq-text]') || ev.isComposing || ev.keyCode === 229) return;
        if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); submit(); } else if (ev.key === 'Escape' && editing) close();
      });
      box.addEventListener('input', (ev) => { if (ev.target.matches('[data-dq-text]')) { drafts.set(keyOf(chat()), ev.target.value); grow(); } });
      fill();
      if (focus) { box.scrollIntoView({ block: 'center' }); (field() || $('[data-dq=edit]')).focus({ preventScroll: true }); }
      return () => { // 고치다 떠나도 쓴 글은 저장한다 (다른 화면과 같다)
        const c = chat(); const t = field(); const v = t && t.value.trim(); if (editing && c && v) S.updateMsg(c.id, editing, { text: v });
        if (editing) { drafts.delete(keyOf(c || { id: '' })); editing = null; }
      };
    },
  };
})(window.App);
