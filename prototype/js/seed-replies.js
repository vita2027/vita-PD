/* 예시 데이터: 「AI 답변 종류 모아 보기」 대화방 (모여봄).
   AI 채팅의 일반 글이 아닌 답변을 모두 한 방에서 볼 수 있게 한다. 종류 정리는 docs/chat-replies.md
   - touch: 카드를 바꾼 답 위의 카드 칩. 카드마다 하나 (카드가 보관함에 있거나 지워졌으면 누를 때 알려 준다)
   - link: GitHub로 이어 주는 단추
   - github: 레포 분석 (멈춤, 실패, 고르기, 새로 생긴 커밋 없음, 주제로 찾기, 만든 뒤). 고르기·만든 뒤 모습은 프로젝트의 찾은 작업으로 정해진다. 연결 전 모습은 슬랙봇의 「AI 답변 종류: 레포 연결 전」 방
   - refs: GitHub 근거를 들어 묻거나 근거를 붙인 답 아래의 출처 칩
   - confirm: 바꾸기 전에 묻기 (만들기 거절, 고치기 허용, 고치기 실패, 여러 장 거절, 지우기 허용, 기다리는 중) */
(function (SEED) {
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const card = (id) => SEED.experiences.find((e) => e.id === id);
  const day = '2026-11-21'; const at = (hm) => `${day} ${hm}`;

  // 지운 카드 (지우기를 허락한 뒤의 모습)
  const gone = {
    id: 'e_gone', projectId: 'p1', title: '모임 공지 푸시 알림 붙이기',
    star: { situation: '모임 공지를 올려도 참여자가 늦게 확인함.', task: '', action: 'FCM으로 공지 푸시 알림을 붙임.', result: '' },
    resumeLine: 'FCM 공지 푸시 알림 도입', memo: '', keywords: ['실행력'], evidence: null, createdAt: '2026-10-30', updatedAt: '2026-10-30',
  };

  // 고치기 제안의 앞뒤 모습
  const e10 = card('e10'); const e1 = card('e1');
  const plus = (e, field, add) => { const x = clone(e); x.star[field] = `${x.star[field]} ${add}`.trim(); return x; };
  const ok = plus(e10, 'result', '로그아웃하면 Redis에서 토큰을 바로 지워 다른 기기의 세션도 끊김.');
  const fail = plus(e1, 'action', '느린 쿼리는 주마다 슬로우 쿼리 로그로 점검함.');
  const both = plus(e1, 'action', '자주 찾는 지역의 검색 결과만 캐시에 담음.');
  const wait = plus(e10, 'action', '재발급 요청이 몰릴 때를 대비해 사용자별로 1초에 한 번만 재발급하게 막음.');
  const nope = { id: 'e_nope', projectId: 'p1', title: '업로드 전에 모임 사진 압축하기', star: { situation: '', task: '', action: '모임 사진을 올리기 전에 브라우저에서 이미지를 압축함.', result: '' }, keywords: ['문제 해결력'], resumeLine: '업로드 전 이미지 압축으로 모임 사진 용량 절감', summary: '' };

  // 레포 분석 말풍선. run: 그 분석의 결과 (App.repoFlow.analyze)
  const p1 = SEED.projects.find((p) => p.id === 'p1');
  const run = (id, extra) => Object.assign({ run: id, found: 0, commits: 0, prs: 0, full: false, nothing: false, topic: '', errors: [], sample: true }, extra);
  const gh = (status, extra) => Object.assign({ status, topic: '', picked: [], madeIds: [], picking: false, error: '' }, extra);
  // 주제로 찾기: 처음 분석이 고르지 않은 테스트 작업을 「테스트 관련 작업도 찾아 줘」로 찾아 프로젝트에 더했다
  const test = SEED.repoSamples['moyeobom-team/moyeobom-backend'].drafts.find((d) => d.key.endsWith(':spring_test'));
  p1.drafts.push(Object.assign(clone(test), { run: 'run_kinds_topic', foundAt: at('20:08'), cardId: null }));
  // 출처 칩: 카드 근거의 대표 PR(없으면 커밋)
  const refOf = (e) => { const x = e.evidence; const pr = x.prs[0]; const c = x.commits[0]; return pr ? { type: 'pr', repo: x.repo, number: pr.number, title: pr.title, url: pr.url } : { type: 'commit', repo: x.repo, sha: c.sha, message: c.message, url: c.url }; };
  const e11 = card('e11'); const r1 = refOf(e1); const r11 = refOf(e11);
  const nameOf = (r) => (r.type === 'pr' ? `PR #${r.number} 「${r.title}」` : `「${r.message}」 커밋`);

  let n = 0; const id = () => `m_kinds_${++n}`;
  const me = (hm, text, extra) => Object.assign({ id: id(), who: 'me', text, at: at(hm) }, extra);
  const ai = (hm, text, extra) => Object.assign({ id: id(), who: 'ai', text, at: at(hm) }, extra);
  const change = (op, before, after, fields) => ({ op, cardId: (before || after).id, before: before && clone(before), after: after && clone(after), fields, links: [] });
  const pending = (changes, status, ids = [], next = null) => ({ changes, ids, cmds: [], next, status });

  const msgs = [
    ai('20:00', '이 대화방은 AI 채팅의 답변 종류를 한곳에서 볼 수 있게 모아 둔 예시예요. 위에서부터 차례로 내려가며 보세요.'),
    // 1. 카드 칩 (touch): 카드를 바꾼 답 위에 붙는다
    me('20:01', '로그인 쪽 이야기 더 할게요. Refresh Token은 재발급할 때마다 새 토큰으로 바꿔서 한 번만 쓰이게 했어요.', { done: true }),
    ai('20:01', '그 결과 무엇이 달라졌나요? 숫자로 말할 수 있는 게 있을까요?', { card: 'e10', stage: 'result', touch: [{ card: 'e10', created: false, fields: ['action'] }] }),
    me('20:01', '모임 검색 API는 인덱스를 추가하고 EXPLAIN으로 확인했어요. 배포 체크리스트는 팀 노션에 옮겨서 다 같이 쓰게 했어요.', { done: true }),
    ai('20:01', '카드 2장에 나눠 담았어요. 더 있었던 일이 있으면 이어서 적어 주세요.', { touch: [{ card: 'e1', title: e1.title, created: false, fields: ['action'] }, { card: 'e11', title: e11.title, created: false, fields: ['action'] }] }),
    ai('20:02', '나중에 지운 카드를 바꿨던 답이에요. 칩은 똑같이 보이고, 누르면 지워진 카드라고 알려 줘요.', { touch: [{ card: 'e_gone', title: gone.title, created: false, fields: ['action'] }] }),
    ai('20:02', '나중에 지운 카드를 만들었던 답이에요.', { touch: [{ card: 'e_purged', title: '모임 일정 투표 만들기', created: true, fields: ['situation'] }] }),
    // 2. GitHub로 이어 주기 (link)
    me('20:03', '깃허브에서 찾아줘', { command: true }),
    ai('20:03', 'GitHub에서 찾은 작업은 이 프로젝트의 경험 카드로 만들어져요.', { kind: 'link', link: 'github' }),
    // 3. 레포 분석 (github)
    ai('20:05', '연결한 GitHub 레포에서 새로 생긴 부분을 읽고 있어요.', { kind: 'github', gh: gh('running') }), // 새로 고침으로 끊긴 분석 → 「멈췄어요」
    ai('20:06', '레포를 다 읽지 못했어요.', { kind: 'github', gh: gh('error', { error: 'GitHub 요청 한도를 넘었어요. 1시간 뒤에 다시 시도해 주세요.' }) }),
    ai('20:07', '', { kind: 'github', gh: gh('done', { run: run('run_kinds_new', { commits: 3, prs: 1, found: 1 }), picked: [p1.drafts.find((d) => !d.cardId).key] }) }), // 새 부분을 읽고 더 찾음: 남은 작업 고르기
    ai('20:07', '', { kind: 'github', gh: gh('done', { run: run('run_kinds_none', { nothing: true }) }) }), // 새로 생긴 커밋이 없다: 읽지 않고 남은 작업만
    me('20:08', '깃허브에서 테스트 관련 작업도 찾아 줘', { command: true }),
    ai('20:08', '', { kind: 'github', gh: gh('done', { topic: '테스트', run: run('run_kinds_topic', { topic: '테스트', found: 1, commits: 2, prs: 0 }), picked: [test.key] }) }),
    ai('20:09', '', { kind: 'github', gh: gh('done', { run: run('run_kinds_made', { commits: 87, prs: 34, full: true, found: 7 }), madeIds: ['g1'] }) }), // 만든 뒤: 만든 카드와 「남은 작업 보기」
    // 3'. GitHub 근거로 묻기·근거 붙이기 (refs)
    ai('20:09', `${nameOf(r1)}에서 왜 그 방법을 골랐어요? 다른 방법도 생각해 봤나요?`, { card: 'e1', stage: 'action', refs: [r1] }),
    me('20:09', '모임 상세 화면은 참여자 목록을 한 번에 불러오게 바꿨어요.', { done: true }),
    ai('20:09', `${nameOf(r11)}에서 하신 일 같아 카드 근거로 붙였어요.\n그 뒤로 무엇이 달라졌어요? 재 본 숫자가 있으면 알려 주세요.`, { card: 'e11', stage: 'result', touch: [{ card: 'e11', created: false, fields: ['action', 'evidence'] }], refs: [r11] }),
    // 4. 바꾸기 전에 묻기 (confirm) — 「카드 바꾸기 전에 묻기」를 켰을 때
    me('20:10', '다른 이야기인데, 모임 사진을 올리기 전에 브라우저에서 이미지를 압축했어요.', { command: true }),
    ai('20:10', `새 경험 카드 「${nope.title}」를 만들까요?`, { kind: 'confirm', pending: pending([change('create', null, nope, ['action'])], 'no') }),
    ai('20:10', '카드는 그대로 두었어요. 다르게 담고 싶으면 다시 말씀해 주세요.'),
    me('20:11', '로그아웃하면 Redis에서 토큰을 바로 지워서 다른 기기의 세션도 끊겼어요.', { done: true }),
    ai('20:11', `「${e10.title}」 카드의 결과를 이렇게 바꿀까요?`, { kind: 'confirm', pending: pending([change('update', e10, ok, ['result'])], 'ok') }),
    ai('20:11', '더 있었던 일이 있으면 이어서 적어 주세요.', { touch: [{ card: 'e10', created: false, fields: ['result'] }] }),
    me('20:12', '검색 API는 그 뒤로 슬로우 쿼리 로그를 주마다 점검했어요.', { command: true }),
    ai('20:12', `「${e1.title}」 카드의 행동을 이렇게 바꿀까요?`, { kind: 'confirm', pending: pending([change('update', e1, fail, ['action'])], 'fail') }),
    ai('20:13', '그사이 카드가 바뀌어서 반영하지 않았어요. 다시 말씀해 주시면 지금 카드에 맞춰 담을게요.'),
    me('20:13', '검색 API는 자주 찾는 지역만 캐시에 담았어요. 다른 이야기인데, 모임 사진을 올리기 전에 브라우저에서 이미지를 압축했어요.', { command: true }),
    ai('20:13', '카드 2장을 이렇게 바꿀까요?', { kind: 'confirm', pending: pending([change('update', e1, both, ['action']), change('create', null, nope, ['action'])], 'no') }),
    ai('20:13', '카드는 그대로 두었어요. 다르게 담고 싶으면 다시 말씀해 주세요.'),
    me('20:14', '이 카드 지워 줘', { command: true }),
    ai('20:14', `「${gone.title}」 카드를 삭제할까요? 삭제하면 되돌릴 수 없어요.`, { kind: 'confirm', pending: pending([change('delete', gone, null, [])], 'ok') }),
    ai('20:14', `「${gone.title}」 카드를 삭제했어요. 대화방은 그대로 남아요.`),
    // 4'. 아직 답을 기다리는 제안: 「반영하기」「항상 허용」「거절」을 눌러 볼 수 있다
    me('20:15', '재발급 요청이 몰릴 때를 대비해서 사용자별로 1초에 한 번만 재발급하게 막았어요.', { hold: true }),
  ];
  const waitMe = msgs[msgs.length - 1].id;
  msgs.push(ai('20:15', `「${e10.title}」 카드의 행동을 이렇게 바꿀까요?`, { kind: 'confirm', pending: pending([change('update', e10, wait, ['action'])], 'wait', [waitMe], { text: '더 있었던 일이 있으면 이어서 적어 주세요.', touch: [{ card: 'e10', created: false, fields: ['action'] }] }) }));

  SEED.chats.push({ id: 'c_kinds', projectId: 'p1', title: 'AI 답변 종류 모아 보기', focus: 'e10', createdAt: at('20:00'), updatedAt: '2026-11-28 09:00', msgs });

  // 레포를 연결하지 않은 프로젝트(슬랙봇)에서만 보이는 모습: 연결 단추
  SEED.chats.push({ id: 'c_kinds_nogh', projectId: 'p2', title: 'AI 답변 종류: 레포 연결 전', focus: null, createdAt: at('20:20'), updatedAt: '2026-11-28 08:59', msgs: [
    { id: 'm_kn_1', who: 'me', text: '깃허브에서 찾아줘', at: at('20:20'), command: true },
    { id: 'm_kn_2', who: 'ai', text: 'GitHub에서 찾은 작업은 이 프로젝트의 경험 카드로 만들어져요.', at: at('20:20'), kind: 'link', link: 'github' },
    { id: 'm_kn_3', who: 'ai', text: '이 프로젝트에 연결한 GitHub 레포가 아직 없어요. 연결하면 바로 찾아볼게요.', at: at('20:21'), kind: 'github', gh: gh('connect') },
  ] });
})(window.SEED);
