/* 오늘의 질문 — 프로젝트 화면의 경험 카드 위. 날마다 정해 둔 질문 하나를 보여 주고, 답은 적은 그대로 남긴다. 하루에 답 하나, 남긴 답은 그날 안에 고칠 수 있다.
   AI를 쓰지 않는다: 답해도 응답이 없고 경험 카드도 바뀌지 않는다. 답한 것만 남고(S.dailyOf) 질문은 날짜와 프로젝트로 고른다 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store; const I = App.icon;
  const drafts = new Map(); const keyOf = (pid) => `${(App.auth.current() || {}).id}:${pid}`; // 계정:프로젝트 → 쓰다 만 글
  let editing = null; // 고치고 있는 답의 id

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
  function questionOf(projectId) { const day = S.localDay(); const list = (S.getProject(projectId) || {}).status === 'done' ? PAST : PROMPTS; return list[seedOf(day + projectId) % list.length]; }

  /* ---------- 그리기 ---------- */
  const answerHTML = (d) => `<p class="dq-a">${esc(d.answer)}</p>`;
  function pastHTML(pid) {
    const list = S.dailyOf(pid).filter((d) => d.day < S.localDay()); if (!list.length) return '';
    return `<details class="dq-past"><summary>${I('chevron-right', 16)}지난 질문 <span class="count">${list.length}</span></summary>
      <div class="dq-past-list" tabindex="0" aria-label="지난 질문과 답">${list.map((d) => `<article><h3><time>${App.ui.date(d.day)}</time> ${esc(d.question)}</h3>${answerHTML(d)}</article>`).join('')}</div></details>`;
  }
  function innerHTML(p) {
    const a = S.dailyToday(p.id); const edit = a && editing === a.id;
    const form = `<form class="dq-form" data-dq-form><textarea class="textarea" rows="1" data-dq-text maxlength="1000" aria-label="${edit ? '답 수정' : '오늘의 질문에 답하기'}" aria-describedby="dq-q" placeholder="한 줄이어도 괜찮아요"></textarea>${edit ? '' : `<button type="submit" class="icon-btn chat-send" data-dq-save aria-label="답 남기기">${I('send', 20)}</button>`}
        ${edit ? '<div class="dq-acts"><button type="button" class="btn btn-sm btn-ghost" data-dq="cancel">취소</button><button type="submit" class="btn btn-sm btn-primary" data-dq-save>저장</button></div>' : ''}</form>`;
    return `<div class="dq-card"><p class="dq-q" id="dq-q">${esc(a ? a.question : questionOf(p.id))}</p>
        ${a && !edit ? `<div class="dq-mine">${answerHTML(a)}<button type="button" class="btn btn-sm btn-ghost" data-dq="edit" aria-label="답 수정">${I('edit', 15)}수정</button><button type="button" class="btn btn-sm btn-ghost" data-dq="del" aria-label="답 삭제">${I('trash', 15)}삭제</button></div>` : form}</div>
      ${pastHTML(p.id)}`;
  }
  const headHTML = (p) => `<h2 class="section-title">오늘의 질문<span role="status">${S.dailyToday(p.id) ? `<span class="dq-done">${I('check', 15)}오늘 답했어요</span>` : ''}</span></h2>`;

  App.daily = {
    questionOf,
    html(p) { const inner = innerHTML(p); return `<section class="section dq" data-dq><div data-dq-head>${headHTML(p)}</div><div data-dq-body>${inner}</div></section>`; },
    // focus: 들어오자마자 답하는 칸으로
    mount(root, p, { focus }) {
      const box = root.querySelector('[data-dq]'); const pid = p.id; const $ = (s) => box.querySelector(s);
      const field = () => $('[data-dq-text]');
      const grow = () => { const t = field(); if (!t) return; t.style.height = 'auto'; t.style.height = Math.min(200, t.scrollHeight + 2) + 'px'; t.style.overflowY = t.scrollHeight > 200 ? 'auto' : 'hidden'; $('[data-dq-save]').disabled = !t.value.trim(); };
      const fill = () => { const t = field(); if (!t) return; const d = editing && S.dailyToday(pid); t.value = drafts.get(keyOf(pid)) || (d ? d.answer : ''); grow(); };
      function draw() {
        const past = $('.dq-past'); const open = past && past.open; const y = open ? $('.dq-past-list').scrollTop : 0; const pr = S.getProject(pid);
        $('[data-dq-body]').innerHTML = innerHTML(pr); $('[data-dq-head]').innerHTML = headHTML(pr); fill();
        if (open) { $('.dq-past').open = true; $('.dq-past-list').scrollTop = y; }
        const t = field(); if (editing && t) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } else { const b = $('[data-dq=edit]') || t; b.focus({ preventScroll: true }); }
      }
      const close = () => { editing = null; drafts.delete(keyOf(pid)); draw(); };
      function submit() {
        const text = field().value.trim(); if (!text) return;
        if (editing) S.updateDaily(editing, text); else S.addDaily(pid, questionOf(pid), text); // 자정을 넘겼으면 새 질문에 답한 것으로
        close();
      }
      function del() {
        const d = S.dailyToday(pid); if (!d) { draw(); return; } const who = (App.auth.current() || {}).id;
        S.removeDaily(d.id); draw();
        App.ui.toast('답을 삭제했어요', { action: '되돌리기', onAction: () => { if ((App.auth.current() || {}).id !== who) return; S.restoreDaily(d); if (box.isConnected) draw(); } });
      }
      box.addEventListener('submit', (ev) => { ev.preventDefault(); submit(); });
      box.addEventListener('click', (ev) => { const b = ev.target.closest('[data-dq]'); if (!b || b === box) return; if (b.dataset.dq === 'cancel') close(); else if (b.dataset.dq === 'del') del(); else { const d = S.dailyToday(pid); if (!d) { draw(); return; } editing = d.id; draw(); } });
      box.addEventListener('keydown', (ev) => {
        if (!ev.target.matches('[data-dq-text]') || ev.isComposing || ev.keyCode === 229) return;
        if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); submit(); } else if (ev.key === 'Escape' && editing) close();
      });
      box.addEventListener('input', (ev) => { if (ev.target.matches('[data-dq-text]')) { drafts.set(keyOf(pid), ev.target.value); grow(); } });
      fill();
      if (focus) { box.scrollIntoView({ block: 'center' }); (field() || $('[data-dq=edit]')).focus({ preventScroll: true }); }
      return () => { // 고치다 떠나도 쓴 글은 저장한다 (다른 화면과 같다)
        const t = field(); const v = t && t.value.trim(); if (editing && v) S.updateDaily(editing, v);
        if (editing) { drafts.delete(keyOf(pid)); editing = null; }
      };
    },
  };
})(window.App);
