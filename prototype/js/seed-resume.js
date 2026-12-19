/* 시드: 마스터 이력서 (window.SEED.resume)와 제출용 이력서(window.SEED.submissions)
   지금까지 김준호가 조금씩 다듬어 온 이력서 한 벌. included=true 인 것만 현재 이력서에 들어간다.
   프로젝트·경력·활동의 문장은 모두 경험 카드의 「이력서 한 줄」 그대로다 (seed-lines.js 가 먼저 실행된다).
   source: { type:'card', expId, projectId } = 경험 카드 · { type:'manual' } = 직접 씀 (학력·교육, 수상·자격만) */
(function (SEED) {
  const clone = (o) => JSON.parse(JSON.stringify(o));

  const profile = {
    name: '김준호',
    headline: '데이터로 병목을 찾는 백엔드 개발자',
    email: 'junho@example.com',
    phone: '010-0000-0000',
    github: 'github.com/example',
    blog: '',
    intro: '감으로 고치기보다 쿼리 로그와 지표로 원인부터 확인하는 신입 백엔드 개발자예요. Spring Boot와 JPA 기반 팀 프로젝트 2건에서 검색 API 응답 시간을 1.8초에서 0.3초로 줄이고, 동시 예약 충돌을 0건으로 막았어요.',
  };

  const skills = [
    { id: 'rs1', name: 'Java', group: '언어', included: true, source: { type: 'manual' } },
    { id: 'rs2', name: 'Python', group: '언어', included: false, source: { type: 'manual' } },
    { id: 'rs3', name: 'Spring Boot', group: '프레임워크·라이브러리', included: true, source: { type: 'card', expId: 'e10' } },
    { id: 'rs4', name: 'JPA', group: '프레임워크·라이브러리', included: true, source: { type: 'card', expId: 'e1' } },
    { id: 'rs5', name: 'MySQL', group: 'DB·인프라', included: true, source: { type: 'manual' } },
    { id: 'rs6', name: 'Redis', group: 'DB·인프라', included: true, source: { type: 'card', expId: 'g1' } },
    { id: 'rs7', name: 'Docker', group: 'DB·인프라', included: true, source: { type: 'manual' } },
    { id: 'rs8', name: 'GitHub Actions', group: 'DB·인프라', included: false, source: { type: 'manual' } },
    { id: 'rs9', name: 'PostgreSQL', group: 'DB·인프라', included: false, source: { type: 'manual' } },
    { id: 'rs10', name: 'Git', group: '도구·협업', included: true, source: { type: 'manual' } },
    { id: 'rs11', name: 'Swagger', group: '도구·협업', included: true, source: { type: 'card', expId: 'e8' } },
    { id: 'rs12', name: 'JUnit5', group: '도구·협업', included: false, source: { type: 'manual' } },
    { id: 'rs13', name: 'Notion', group: '도구·협업', included: false, source: { type: 'manual' } },
  ];

  // 경험 카드에서 가져온 줄 / 직접 쓴 줄
  const card = (id, expId, included = true, addedAt = '2026-11-05') => {
    const e = SEED.experiences.find((x) => x.id === expId);
    return { id, included, addedAt, source: { type: 'card', expId, projectId: e.projectId } };
  };
  const own = (id, text, addedAt = '2026-10-02') => ({ id, text, included: true, addedAt, source: { type: 'manual' } });

  const entries = [
    {
      id: 're1', section: 'project', title: '모여봄: 동네 모임 매칭 서비스', org: '부트캠프 최종 프로젝트 (4인 팀)',
      period: { start: '2026-09', end: '' }, role: '백엔드, 인증과 검색 API', projectId: 'p1', included: true, order: 0,
      bullets: [card('rb1', 'e1', true, '2026-11-18'), card('rb2', 'g1', true, '2026-11-18'), card('rb3', 'e8'), card('rb4', 'e10'), card('rb5', 'e11', false, '2026-11-12')],
    },
    {
      id: 're2', section: 'project', title: '빈강의실: 강의실 예약 웹앱', org: '학과 캡스톤 디자인 (3인 팀)',
      period: { start: '2025-03', end: '2025-06' }, role: '팀장, 백엔드', projectId: 'p3', included: true, order: 1,
      bullets: [card('rb6', 'e9', true, '2026-10-02'), card('rb7', 'e13', true, '2026-10-02'), card('rb8', 'e14', true, '2026-10-02'), card('rb9', 'e15', false, '2026-10-02')],
    },
    {
      id: 're3', section: 'project', title: '가계부 슬랙봇', org: '개인 프로젝트',
      period: { start: '2026-10', end: '' }, role: '1인 개발 (Node.js, PostgreSQL)', projectId: 'p2', included: false, order: 2,
      bullets: [card('rb10', 'e16', true, '2026-11-12'), card('rb11', 'e12', true, '2026-11-12')],
    },
    {
      id: 're4', section: 'career', title: '카페 바리스타 (아르바이트)', org: '○○커피 ○○점',
      period: { start: '2024-03', end: '2025-02' }, role: '주말 오픈조', projectId: 'p4', included: false, order: 3,
      bullets: [card('rb12', 'e2')],
    },
    {
      id: 're5', section: 'activity', title: '알고리즘 스터디', org: '○○대학교 컴퓨터공학과',
      period: { start: '2025-03', end: '2025-12' }, role: '스터디장, 6명', projectId: 'p6', included: true, order: 4,
      bullets: [card('rb13', 'e3', true, '2026-10-22')],
    },
    {
      id: 're6', section: 'education', title: '○○ 부트캠프 백엔드 과정', org: '수강 중',
      period: { start: '2026-07', end: '2026-12' }, role: '', projectId: null, included: true, order: 5,
      bullets: [own('rb14', 'Java와 Spring 기반 웹 백엔드 600시간 과정')],
    },
    {
      id: 're7', section: 'education', title: '○○대학교 컴퓨터공학과', org: '학사 졸업 예정',
      period: { start: '2020-03', end: '2027-02' }, role: '학점 3.8 / 4.5', projectId: null, included: true, order: 6,
      bullets: [own('rb15', '주요 과목: 자료구조, 운영체제, 데이터베이스, 컴퓨터네트워크')],
    },
    {
      id: 're8', section: 'award', title: '교내 해커톤 장려상', org: '○○대학교 SW중심대학사업단',
      period: { start: '2025-05', end: '2025-05' }, role: '', projectId: null, included: true, order: 7,
      bullets: [own('rb16', '24시간 안에 분실물 찾기 서비스 MVP 완성 (백엔드·발표 담당)')],
    },
    {
      id: 're9', section: 'award', title: 'SQLD (SQL 개발자)', org: '한국데이터산업진흥원',
      period: { start: '2025-09', end: '2025-09' }, role: '', projectId: null, included: true, order: 8, bullets: [],
    },
    {
      id: 're10', section: 'award', title: '정보처리기사 필기 합격', org: '한국산업인력공단',
      period: { start: '2026-05', end: '2026-05' }, role: '', projectId: null, included: false, order: 9, bullets: [],
    },
  ];

  /* ---- 제출용 이력서: 마스터를 복사해 모아페이에 맞게 고친 것. 문장을 글자로 갖고 카드·프로젝트를 가리키지 않는다 ---- */
  const content = clone({ profile, skills, entries });
  content.skills.forEach((s) => { delete s.source; });
  content.entries.forEach((e) => {
    e.projectId = null;
    e.bullets = e.bullets.map((b) => ({ id: b.id, text: b.source.type === 'card' ? SEED.experiences.find((x) => x.id === b.source.expId).resumeLine : b.text, included: b.included })).filter((b) => b.text);
  });
  content.profile.headline = '느린 API의 원인을 지표로 찾는 백엔드 개발자';
  content.skills.find((s) => s.name === 'GitHub Actions').included = true;
  content.entries.find((e) => e.id === 're5').included = false;

  SEED.resume = { profile, skills, entries };
  SEED.submissions = [{ id: 'sr1', name: '모아페이 백엔드', appId: 'a1', content, createdAt: '2026-11-18 21:10', updatedAt: '2026-11-18 21:40:00' }];
})(window.SEED);
