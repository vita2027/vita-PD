/* 예시 데이터: 보관함. 프로젝트 2개(안의 카드·대화방과 함께)와 따로 보관한 카드 2장 */
(function (SEED) {
  const card = (id, projectId, title, day, keywords, star, resumeLine, retrospect = '') => ({ id, projectId, title, star: { situation: star[0], task: star[1], action: star[2], result: star[3] || '' }, retrospect, keywords, resumeLine, evidence: null, createdAt: day, updatedAt: day });
  const chat = (id, projectId, title, focus, at, lines) => ({ id, projectId, title, focus, createdAt: at, updatedAt: at, msgs: lines.map(([who, text], i) => Object.assign({ id: `${id}_${i + 1}`, card: focus, who, text, at }, who === 'me' ? { done: true } : {})) });

  SEED.archive = [
    {
      project: { id: 'pa1', title: '학과 축제 부스', category: '동아리', period: { start: '2024-09-02', end: '2024-10-11' }, status: 'done', details: {}, stack: [], summary: '학과 축제에서 음료 부스를 열어 이틀 동안 운영했다.', repos: [], drafts: [], createdAt: '2026-10-22', updatedAt: '2026-10-22' },
      experiences: [
        card('ea1', 'pa1', '재료가 일찍 떨어진 부스 살리기', '2026-10-22', ['문제 해결력', '실행력'],
          ['축제 첫날 오후 3시에 준비한 컵과 얼음이 모두 떨어짐.', '저녁 시간 전에 판매를 다시 시작해야 했음.', '근처 마트 세 곳에 전화해 재고를 확인하고 두 명씩 나눠 사 옴. 둘째 날은 첫날 판매량을 시간대별로 적어 재료를 미리 나눠 둠.', '40분 만에 판매를 다시 시작했고, 둘째 날에는 재료가 떨어지지 않음.'],
          '축제 부스 재료 소진에 대응해 40분 만에 판매를 재개하고, 시간대별 판매량 기록으로 둘째 날 품절 방지'),
        card('ea2', 'pa1', '부스 근무표 다시 짜기', '2026-10-22', ['협업능력', '커뮤니케이션'],
          ['수업 시간이 겹쳐 근무표에 빈 시간이 많았음.', '12명이 이틀 동안 빠짐없이 자리를 지켜야 했음.', '각자 가능한 시간을 표로 받아 2시간 단위로 다시 나누고, 바꾸고 싶은 사람끼리 직접 바꿀 수 있게 함.'],
          '12명의 가능 시간을 모아 2시간 단위 근무표로 재편성'),
      ],
      daily: [], chats: [chat('c_a1', 'pa1', '재료가 일찍 떨어진 부스 살리기', 'ea1', '2026-10-22 20:10', [
        ['me', '축제 첫날 오후 3시에 컵이랑 얼음이 다 떨어졌어요.'], ['ai', '그때 어떻게 대처했나요?'],
        ['me', '근처 마트 세 곳에 전화해서 재고를 확인하고 둘씩 나눠서 사 왔어요. 40분 만에 다시 팔기 시작했어요.'], ['ai', '경험 카드에 담았어요.'],
      ])],
      archivedAt: '2026-11-20 21:15',
    },
    {
      project: { id: 'pa2', title: '개인 블로그', category: '사이드 프로젝트', period: { start: '2024-07-01', end: '2024-08-30' }, status: 'done', details: { team: 'solo' }, stack: ['React'], summary: '공부한 내용을 정리하려고 만든 개인 블로그.', repos: [], drafts: [], createdAt: '2026-10-25', updatedAt: '2026-10-25' },
      experiences: [
        card('ea3', 'pa2', '첫 화면 이미지 용량 줄이기', '2026-10-25', ['분석적 사고', '학습능력'],
          ['블로그 첫 화면이 휴대폰에서 늦게 떴음.', '원인을 찾아 첫 화면을 빠르게 띄워야 했음.', '개발자 도구로 확인해 큰 이미지가 원인인 것을 찾고, 크기를 줄여 WebP로 바꾸고 아래쪽 이미지는 나중에 불러오게 함.', '첫 화면에서 받는 용량이 4.2MB에서 0.9MB로 줄어듦.'],
          '이미지 변환과 지연 로딩으로 블로그 첫 화면 용량 4.2MB → 0.9MB 절감'),
      ],
      daily: [], chats: [], archivedAt: '2026-11-12 10:40',
    },
  ];
  SEED.shelf = [
    { card: card('es1', 'p6', '스터디 공지 채널 옮기기', '2026-11-02', ['실행력'],
      ['단체 채팅방에서 공지가 대화에 묻혀 못 보는 사람이 있었음.', '모두가 공지를 놓치지 않게 해야 했음.', '공지만 올리는 채널을 따로 만들고 매주 일정을 맨 위에 고정함.'], '스터디 공지 전용 채널을 만들어 일정 공유 방식 개선'), archivedAt: '2026-11-25 19:05' },
    { card: card('es2', 'p4', '새 메뉴 만드는 순서 정리하기', '2026-11-08', ['학습능력', '협업능력'],
      ['새 메뉴가 나올 때마다 만드는 방법을 서로 다르게 기억했음.', '누가 만들어도 같은 맛이 나야 했음.', '만드는 순서를 한 장으로 정리해 작업대 앞에 붙이고, 새로 온 사람에게 직접 보여 주며 알려 줌.', '제조 방법을 다시 묻는 일이 줄어듦.'], '신메뉴 제조 순서를 한 장으로 정리해 제조 방식 통일'), archivedAt: '2026-11-21 14:30' },
  ];

  /* 잔디: 지금까지의 예시 기록(보낸 말, 오늘의 질문 답, 레포 분석으로 만든 카드)을 날마다 센 것 */
  SEED.activity = {}; const add = (at) => { const day = String(at).slice(0, 10); SEED.activity[day] = (SEED.activity[day] || 0) + 1; };
  SEED.archive.reduce((l, a) => l.concat(a.chats), SEED.chats).forEach((c) => c.msgs.forEach((m) => { if (m.who === 'me') add(m.at); }));
  SEED.daily.forEach((d) => add(d.day)); SEED.experiences.filter((e) => /^g/.test(e.id)).forEach((e) => add(e.createdAt));
})(window.SEED);
