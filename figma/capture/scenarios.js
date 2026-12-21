/* 그릴 화면과 상황 전부. 한 줄이 Figma 의 화면 하나다. 쓰는 법은 figma/README.md
   s(번호, 이름, 주소, 설명, { as, prep, run, after, grow, clip, focus, motion, w, h })
     as: demo(예시 계정, 기본) | new(가입만 한 빈 계정) | fresh(시작하기 전 계정) | none(로그인 전)
     prep(S, App): 첫 그리기 전에 데이터를 바꾼다 · run(T): 눌러서 그 상황으로 간다 · after(T): 높이를 맞춘 뒤 한 번 더 (올렸을 때 설명 등)
     grow: 안쪽에서 스크롤되는 곳을 끝까지 펼친다 · clip: 화면 높이만큼만 · focus: 커서가 놓인 모습 그대로 */
(() => {
  let G = ''; const group = (name) => { G = name; };
  const s = (id, title, hash, note, o = {}) => CAP.add(Object.assign({ id, group: G, title, hash, note }, o));
  const M = { w: 390, h: 844 }; const CHAT = { grow: '[data-body], [data-card-scroll], [data-tree]' };
  const hang = () => new Promise(() => {});
  const LIMIT = () => CAP.res(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 1800) });
  const menuIn = (sel) => (T) => T.click(`${sel} [aria-haspopup]`);
  const steps = (T, ...fs) => fs.reduce((p, f) => p.then(() => f(T)), Promise.resolve());
  const gh = (S, App) => S.setGithub(App.github.sampleAccount());
  const mine = (S, o = {}) => S.createProject(Object.assign({ title: '교내 해커톤', category: '공모전 및 대회', period: { start: '2026-11-07', end: '' }, summary: '', details: {}, stack: '' }, o));
  const real = (p, S) => S.linkRepo(p.id, { owner: 'minseo-lee', name: 'todo-app', url: 'https://github.com/minseo-lee/todo-app', branch: 'main' });
  const firstId = (S) => S.state.projects[0].id;
  const toP = (tail = '') => (T, S) => T.go(`#/vault/p/${firstId(S)}${tail}`);
  const top = (T) => { T.$('[data-card-scroll]').scrollTop = 0; }; // 새 카드는 오른쪽 목록의 맨 위에 생긴다
  const say = async (T, text, w = 950) => { await T.type('[data-text]', text); T.$('[data-form]').requestSubmit(); await T.wait(w); };

  /* ============================================================ */
  group('로그인');
  s('A01', '로그인', '#/login', '로그인하지 않고 들어오면 가장 먼저 보이는 화면. 로그인은 카카오 하나뿐이고, 처음이면 가입된다.\n왼쪽: 편하게 말한 문장이 이력서 문장으로 바뀌는 소개가 한 번 재생되고 멈춘다.\n「예시 계정으로 둘러보기」는 개발하는 동안에만 보인다.\n로그인하면 원래 가려던 화면, 없으면 홈으로 간다.', { as: 'none' });
  s('A02', '로그인: 소개가 재생되는 중', '#/login', '말한 문장이 적히고, 취소선이 그어진 뒤 이력서 문장이 나타난다.\n움직임 줄이기를 켠 사람에게는 끝난 모습만 보인다.', { as: 'none', motion: true, run: (T) => T.wait(2600) });
  s('A16', '알림: 로그아웃했어요', '#/settings', '사이드바의 계정 메뉴나 설정에서 로그아웃하면 묻지 않고 로그인 화면으로 온다. 알림은 2.6초 뒤 사라진다.', { run: (T) => T.click('#screen [data-logout]') });
  const first = { as: 'none', prep: () => localStorage.removeItem('rewrite-kakao') }; // 가입한 적이 없는 브라우저
  s('A17', '카카오 로그인', '#/login', '프로토타입에서만 보이는 창. 실제 서비스에서는 카카오의 로그인 화면으로 간다.\n처음 한 번만 닉네임을 묻고, 가입한 뒤에는 바로 로그인된다.', Object.assign({ run: (T) => T.click('[data-kakao]') }, first));
  s('A18', '카카오 로그인: 닉네임을 적지 않음', '#/login', '', Object.assign({ run: (T) => steps(T, () => T.click('[data-kakao]'), () => T.ok()) }, first));
  s('A19', '처음 가입: 약관 동의', '#/login', '카카오에서 돌아오면 처음 한 번 묻는다. 필수 두 개에 동의해야 가입된다. 선택 항목은 미리 체크해 두지 않는다.', Object.assign({ run: (T) => steps(T, () => T.click('[data-kakao]'), () => T.type('#au-nick', '이민서'), () => T.ok()) }, first));
  s('A20', '약관 동의: 필수를 빠뜨림', '#/login', '', Object.assign({ run: (T) => steps(T, () => T.click('[data-kakao]'), () => T.type('#au-nick', '이민서'), () => T.ok(), () => T.click('[data-c=terms]'), () => T.ok()) }, first));
  s('A21', '약관 동의: 모두 동의', '#/login', '「모두 동의」는 항목을 모두 켜고 끈다. 항목을 하나라도 끄면 함께 꺼진다.', Object.assign({ run: (T) => steps(T, () => T.click('[data-kakao]'), () => T.type('#au-nick', '이민서'), () => T.ok(), () => T.click('[data-c=all]')) }, first));


  /* ============================================================ */
  group('시작하기');
  s('B01', '1단계: 목표 직무', '#/onboarding', '가입한 뒤 한 번만 보인다. 끝내기 전에는 다른 주소로 가도 여기로 돌아온다.\n목표 직무를 고르거나 적으면 「다음」이 켜진다. 「나중에 하기」는 비워 둔 채 2단계로 간다.', { as: 'fresh' });
  s('B02', '1단계: 직무를 적음', '#/onboarding', '목록에 없는 직무도 적을 수 있다 (30자까지). 적은 값은 설정에서 바꾼다.', { as: 'fresh', focus: true, run: (T) => T.type('#ob-job', '게임 서버 개발자') });
  s('B03', '2단계: GitHub에서 가져오기 (계정 연결 전)', '#/onboarding?step=project', '「GitHub 계정 연결하기」는 GitHub 연결 화면으로 간다. 연결하면 이 단계로 돌아온다.\n레포를 고르기 전에는 「다음」이 꺼져 있다. 「나중에 하기」는 프로젝트 없이 홈으로 간다.', { as: 'fresh', run: (T) => T.click('[data-mode=github]') });
  s('B04', '2단계: 레포 고르기', '#/onboarding?step=project', '연결한 계정의 내 레포와 소속 조직의 레포가 최근에 푸시한 순서로 보인다.', { as: 'fresh', prep: gh });
  s('B05', '2단계: 레포를 고름', '#/onboarding?step=project', '여러 개를 고를 수 있다. 하나라도 고르면 「다음」이 켜진다.', { as: 'fresh', prep: gh, run: (T) => T.click('.rf-repo input[value*="lost-found"]') });
  s('B06', '2단계: 레포로 프로젝트 정보 채우기', '#/onboarding?step=project', 'AI가 레포를 읽고 개요와 기술 스택을 채운다. 사용자가 이미 적은 칸은 건드리지 않는다.\n「프로젝트 만들기」를 누르면 그 레포를 분석하는 화면으로 간다.', { as: 'fresh', prep: gh, run: (T) => steps(T, () => T.click('.rf-repo input[value*="lost-found"]'), () => T.click('[data-act=next]'), () => T.until('[data-pf-ai]', '채웠어요')) });
  s('B07', '2단계: 직접 만들기', '#/onboarding?step=project', 'GitHub 계정이 없으면 「직접 만들기」가 선택된 채로 열린다. 만들면 그 프로젝트의 새 채팅으로 간다.', { as: 'fresh' });
  s('B08', '2단계: 빠뜨린 칸이 있음', '#/onboarding?step=project', '필수 칸(카테고리, 프로젝트명, 활동 기간)이 비면 모두 한꺼번에 알려 주고 첫 칸으로 커서를 옮긴다.', { as: 'fresh', run: (T) => T.click('[data-act=next]') });
  s('B09', '1단계: 직무를 고름', '#/onboarding', '하나만 고를 수 있다. 고른 직무가 아래 칸에도 들어가고, 다시 누르면 지워진다.', { as: 'fresh', run: (T) => T.click('[data-job]', '프론트엔드 개발자') });

  /* ============================================================ */
  group('홈');
  s('C01', '홈', '#/home', '최근에 고친 경험 카드 4장, 1년 기록(잔디), 내 역량, 마감이 가까운 지원 기업 3곳.\n기록은 AI 채팅에서 보낸 말, 오늘의 질문 답, 직접 만들거나 GitHub로 만든 카드를 센다.');
  s('C02', '홈: 빈 계정', '#/home', '프로젝트가 하나도 없을 때. 「새 프로젝트」는 새 프로젝트 창을 연다.', { as: 'new' });
  s('C03', '홈: 프로젝트만 있고 카드가 없음', '#/home', '최근 경험 카드와 내 역량은 카드가 생기면 나타난다.', { as: 'new', prep: (S) => mine(S) });
  s('C04', '홈: 오늘도 기록함', '#/home', '오늘 기록하면 연속 일수가 늘고 글이 바뀐다. 다른 프로젝트의 질문이 남아 있으면 단추는 그대로다.', { prep: (S, App) => { S.addDaily('p1', App.daily.questionOf('p1'), '검색 결과를 캐시에 담아 봤어요.'); } });
  s('C05', '홈: 오늘의 질문에 모두 답함', '#/home', '모든 프로젝트에 답하면 단추 대신 완료 표시가 보인다.', { prep: (S, App) => { S.state.projects.forEach((p) => S.addDaily(p.id, App.daily.questionOf(p.id), '오늘 한 일을 적었어요.')); } });
  s('C06', '홈: 오늘이 마감인 기업', '#/home', '마감이 7일 안이면 주황 표시, 오늘이면 「오늘 마감」. 지난 마감은 목록에서 빠진다.', { prep: (S) => { S.state.applications[0].deadline = '2026-11-28'; } });
  s('C07', '홈: 지원 기업이 없음', '#/home', '마감이 남은 지원 기업이 없으면 그 자리가 비고 내 역량이 넓게 놓인다.', { prep: (S) => { S.state.applications = []; } });
  s('C08', '홈: 잔디에 올렸을 때', '#/home', '칸에 올리면 날짜와 그날 기록 수가 보인다.', { after: (T) => T.hover([...document.querySelectorAll('.rc-cell[data-day].is-l2')].sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0]) });
  s('C09', '홈: 역량에 올렸을 때', '#/home', '역량 이름에 올리면 설명이 보이고 그림의 점이 짙어진다. 누르면 그 역량의 카드 목록으로 간다.', { after: (T) => T.hover('[data-sk="1"]') });
  s('C10', '계정 메뉴', '#/home', '사이드바 아래 계정을 누르면 위로 열린다. 바깥을 누르거나 Esc를 누르면 닫힌다.', { clip: true, run: (T) => T.click('.sidebar .account') });

  s('C11', '홈: 기록이 없는 날', '#/home', '', { after: (T) => T.hover([...document.querySelectorAll('.rc-cell[data-day]:not(.is-l1):not(.is-l2):not(.is-l3):not(.is-l4)')].sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0]) });
  s('C12', '홈: 잔디 맨 윗줄에 올렸을 때', '#/home', '위에 자리가 없으면 설명이 칸 아래에 보인다.', { after: (T) => T.hover([...document.querySelectorAll('.rc-cell[data-day].is-l2')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]) });

  /* ============================================================ */
  group('AI 채팅');
  const makeAll = (S) => S.makeCards('p1', S.leftDrafts('p1').map((d) => d.key)); // 찾은 작업을 모두 카드로
  const unread = (S) => { const p = S.getProject('p1'); p.drafts = []; p.repos.forEach((r) => { delete r.analyzedSha; delete r.analyzedAt; }); return p; }; // 레포를 아직 읽지 않은 프로젝트
  const oneNew = (S) => { const l = S.drafts('p1').filter((d) => !d.title.includes('GitHub Actions')); unread(S).drafts = l; }; // 작업 하나(배포 자동화)는 이번에 새로 찾는다
  s('D01', '대화방', '#/chat/c_e1', '왼쪽: 프로젝트마다 대화방 목록. 가운데: 대화. 오른쪽: 이 프로젝트의 경험 카드.\n말하면 AI가 알맞은 카드를 골라 채우고 빈칸을 묻는다. 양쪽 경계를 끌면 너비가 바뀌고, 두 번 누르면 처음 너비로 돌아간다.', CHAT);
  s('D02', 'AI 답변 종류 모아 보기', '#/chat/c_kinds', 'AI 답에 붙는 모든 모양이 한 방에 있다. 위에서부터 바뀐 카드 표시, GitHub로 이어 주기, 레포 분석(멈춤, 실패, 고르기, 새로 만들 것 없음, 만든 뒤), 바꾸기 전에 묻기(거절, 허용, 반영 실패, 카드 여러 장, 기다리는 중).', CHAT);
  s('D03', 'AI 답변 종류: 레포 연결 전', '#/chat/c_kinds_nogh', '레포가 없는 프로젝트에서는 찾기 대신 「레포 연결하기」가 보인다. GitHub 계정도 없으면 「GitHub 계정 연결하기」로 바뀐다.');
  s('D04', '답을 쓰는 중', '#/chat/c_e10', '보낸 뒤 AI가 답을 쓰는 동안. 오른쪽 위에는 「담는 중」. 그동안은 더 보낼 수 없다. 화면을 떠나도 답은 대화에 남는다.', { prep: (S, App) => { App.ai.think = hang; }, run: (T) => say(T, '로그아웃하면 토큰을 바로 지우게 했어요.', 200) });
  s('D05', '답이 카드에 담긴 직후', '#/chat/c_e10', '바뀐 카드가 펼쳐지고 덧붙은 글과 새 역량이 주황으로 강조된다.\n오른쪽 위 「되돌리기」는 마지막 답이 바꾼 것을 되돌린다.', { run: (T) => say(T, '로그인 토큰을 Redis에 저장하고 로그아웃하면 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.') });
  s('D06', '되돌린 뒤', '#/chat/c_e10', '카드가 담기 전 모습으로 돌아가고 대화에 되돌렸다는 말이 남는다.', { run: (T) => steps(T, () => say(T, '로그인 토큰을 Redis에 저장하고 로그아웃하면 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.'), () => T.click('[data-do=revert]')) });
  s('D07', '다른 이야기라 새 카드를 만듦', '#/chat/c_e10', '있던 카드와 맞지 않는 이야기면 새 카드를 만든다.', { after: top, run: (T) => say(T, '다른 이야기인데, 발표 자료를 혼자 만들다가 팀원들에게 장표를 나눠 맡기자고 제안했어요.') });
  s('D08', '새로 만든 카드를 되돌림', '#/chat/c_e10', '방금 만든 카드는 지워진다.', { after: top, run: (T) => steps(T, () => say(T, '다른 이야기인데, 발표 자료를 혼자 만들다가 팀원들에게 장표를 나눠 맡기자고 제안했어요.'), () => T.click('[data-do=revert]')) });
  s('D09', '바꾸기 전에 묻기: 허락을 기다림', '#/chat/c_e10', '입력칸 위의 「카드 바꾸기 전에 묻기」를 켜면 AI가 바꿀 내용을 먼저 보여 준다.\n「반영하기」 이번만, 「항상 허용」 앞으로 묻지 않음, 「거절」 그대로 둠.', { prep: (S) => S.setCardPerm('ask'), run: (T) => say(T, '로그아웃하면 토큰을 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.') });
  s('D10', '바꾸기 전에 묻기: 새 카드', '#/chat/c_e10', '', { prep: (S) => S.setCardPerm('ask'), run: (T) => say(T, '다른 이야기인데, 발표 자료를 혼자 만들다가 팀원들에게 장표를 나눠 맡기자고 제안했어요.') });
  s('D11', '바꾸기 전에 묻기: 허용함', '#/chat/c_e10', '', { prep: (S) => S.setCardPerm('ask'), run: (T) => steps(T, () => say(T, '로그아웃하면 토큰을 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.'), () => T.click('[data-do=cf-ok]')) });
  s('D12', '바꾸기 전에 묻기: 항상 허용', '#/chat/c_e10', '묻기 설정이 꺼지고 알림이 보인다. 입력칸 위에서 다시 켤 수 있다.', { prep: (S) => S.setCardPerm('ask'), run: (T) => steps(T, () => say(T, '로그아웃하면 토큰을 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.'), () => T.click('[data-do=cf-all]')) });
  s('D13', '바꾸기 전에 묻기: 거절함', '#/chat/c_e10', '', { prep: (S) => S.setCardPerm('ask'), run: (T) => steps(T, () => say(T, '로그아웃하면 토큰을 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.'), () => T.click('[data-do=cf-no]')) });
  s('D14', '말로 카드 삭제하기: 늘 묻는다', '#/chat/c_e10', '삭제는 되돌릴 수 없어서 묻기 설정과 상관없이 늘 묻는다.', { run: (T) => say(T, '이 카드 지워 줘') });
  s('D15', '말로 카드 삭제하기: 삭제함', '#/chat/c_e10', '', { run: (T) => steps(T, () => say(T, '이 카드 지워 줘'), () => T.click('[data-do=cf-ok]')) });
  s('D16', '말로 제목 고치기', '#/chat/c_e10', '「제목을 …로 바꿔 줘」, 「역량에 리더십 추가해 줘」, 「결과 지워 줘」처럼 말하면 펼쳐 둔 카드를 고친다.', { run: (T) => say(T, '제목을 로그인 토큰 설계로 바꿔 줘') });
  s('D17', '알림: 바꾸기 전에 묻기를 켬', '#/chat/c_e10', '', { run: (T) => T.click('[data-perm]') });
  s('D18', '알림: 바꾸기 전에 묻기를 끔', '#/chat/c_e10', '', { prep: (S) => S.setCardPerm('ask'), run: (T) => T.click('[data-perm]') });
  s('D19', '메시지를 쓰는 중', '#/chat/c_e1', '글을 적으면 보내기가 주황으로 켜진다. Enter 보내기, Shift+Enter 줄바꿈. 쓰던 글은 방마다 남는다.', { focus: true, run: (T) => { T.$('[data-text]').focus(); return T.type('[data-text]', '그다음에는 자주 찾는 지역만 먼저 캐시에 담았어요.\n그랬더니 저녁 시간에도 느려지지 않았어요.'); } });
  s('D20', '카드 목록 (모두 접힘)', '#/chat/c_e1', '오른쪽 카드를 누르면 그 자리에서 펼쳐지고, 머리를 다시 누르면 접힌다.', { run: (T) => T.click('.cc-detail-head') });
  s('D21', 'GitHub에서 찾는 중', '#/chat/c_e1', '입력칸 위 「GitHub에서 찾기」나 「깃허브에서 찾아줘」로 시작한다. 화면을 떠나도 이어진다.', { prep: (S, App) => { App.github.analyzeRepo = (r, o) => { o.onProgress({ step: 3, text: '코드 읽는 중 (12/24)', done: 12, total: 24 }); return hang(); }; }, run: (T) => T.click('[data-do=find-here]') });
  s('D22', 'GitHub에서 찾음: 카드로 만들 작업 고르기', '#/chat/c_e1', '새로 찾은 작업은 골라진 채로, 전에 찾아 두고 만들지 않은 작업은 골라지지 않은 채로 보인다. 「자세히 보기」를 펼치면 STAR와 커밋, PR, 코드 근거가 있다.', Object.assign({ prep: oneNew, run: (T) => steps(T, () => T.click('[data-do=find-here]'), () => T.until('[data-do=gh-make]'), () => T.click('.rf-draft summary')) }, CHAT));
  s('D23', 'GitHub에서 찾음: 하나도 고르지 않음', '#/chat/c_e1', '', { run: (T) => steps(T, () => T.click('[data-do=find-here]'), () => T.until('[data-do=gh-make]')) });
  s('D24', '찾은 작업으로 카드를 만듦', '#/chat/c_e1', '고른 만큼 카드가 생기고 오른쪽 목록 위에 나타난다.', { after: top, run: (T) => steps(T, () => T.click('[data-do=find-here]'), () => T.until('[data-do=gh-make]'), () => T.click('[data-do=gh-all]'), () => T.click('[data-do=gh-make]')) });
  s('D25', '알림: 만들 카드가 없어요', '#/chat/c_e1', '고른 작업이 그사이 다른 화면에서 카드로 만들어진 경우.', { run: (T, S) => steps(T, () => T.click('[data-do=find-here]'), () => T.until('[data-do=gh-make]'), () => T.click('[data-do=gh-all]'), () => { makeAll(S); }, () => T.click('[data-do=gh-make]')) });
  s('D26', '새 채팅: 프로젝트 고르기', '#/chat/new', '홈의 「AI 채팅 시작」이나 왼쪽 위 「새 채팅」에서 온다. 카드는 늘 프로젝트 안에 있어서 프로젝트부터 고른다.');
  s('D27', '새 채팅: 안내', '#/chat/new?project=p1', '첫 말을 보내면 대화방이 만들어진다. 이름은 첫 대화가 끝나면 AI가 짓는다.');
  s('D28', '새 채팅: 역량을 정하고 시작', `#/chat/new?project=p1&kw=${encodeURIComponent('리더십')}`, '자소서나 면접 준비에서 그 역량의 카드가 없을 때 「AI 채팅으로 만들기」로 온다.');
  s('D29', '새 채팅: 카드를 펼쳐 두고 시작', '#/chat/new?card=e12', '경험 카드의 「AI 채팅으로 채우기」에서 온다. 비어 있는 칸을 먼저 묻는다.');
  s('D30', '새 채팅: 빈칸이 없는 카드', '#/chat/new?card=e1', '네 칸이 모두 찬 카드면 묻는 말 없이 제목만 보인다.');
  s('D31', '새 채팅: GitHub 레포가 없음', '#/chat/new?project=p2&github=1', '');
  s('D32', '새 채팅: 레포도 카드도 없는 프로젝트', '#/chat/new', '', { as: 'new', prep: (S) => mine(S), run: (T) => T.click('[data-do=pick]') });
  s('D33', '프로젝트가 없음', '#/chat', '', { as: 'new' });
  s('D34', '새 채팅: 프로젝트가 없음', '#/chat/new', '', { as: 'new' });
  s('D35', '프로젝트는 있고 대화방이 없음', '#/chat', '', { as: 'new', prep: (S) => mine(S) });
  s('D37', '대화방 메뉴', '#/chat/c_e1', '대화방 머리와 왼쪽 목록의 줄마다 같은 메뉴가 있다.', { run: (T) => T.click('.chat-head [aria-haspopup]') });
  s('D38', '프로젝트 메뉴 (레포 연결됨)', '#/chat/c_e1', '왼쪽 목록의 프로젝트 줄에 올리면 「새 채팅」과 메뉴가 나타난다.', { run: menuIn('.chat-proj-row') });
  s('D39', '프로젝트 메뉴 (레포 없음)', '#/chat/c_kinds_nogh', '', { run: (T) => T.click('.chat-proj-row [aria-label*="슬랙봇"][aria-haspopup]') });
  s('D40', '프로젝트 접기와 더 보기', '#/chat/c_e1', '대화방은 프로젝트마다 5개까지 먼저 보인다. 접은 상태는 기기에 남는다.', { run: (T) => steps(T, () => T.click('[data-do=fold][data-id=p2]'), () => T.click('[data-do=fold][data-id=p3]')) });
  s('D41', '대화방 이름 바꾸기', '#/chat/c_e1', '60자까지. 비우면 저장되지 않는다.', { focus: true, run: (T) => steps(T, () => T.click('[data-do=rename][data-id=c_e1]')) });
  s('D42', '대화방 삭제 확인', '#/chat/c_e1', '대화만 지워지고 경험 카드는 남는다.', { run: (T) => T.click('[data-do=del-chat][data-id=c_e1]') });
  s('D43', '알림: 대화방을 삭제했어요', '#/chat/c_e1', '보던 방을 지우면 가장 최근 방이 열린다.', { run: (T) => steps(T, () => T.click('[data-do=del-chat][data-id=c_e1]'), () => T.ok()) });
  s('D44', '알림: 보관함에 있는 카드예요', '#/chat/c_kinds', '대화 속 카드 표시를 눌렀는데 카드가 보관함에 있는 경우.', { run: (T, S) => steps(T, () => { S.archiveCard('e10'); }, () => T.click('.chat-touch')) });
  s('D45', '알림: 지워진 카드예요', '#/chat/c_kinds', '', { run: (T) => T.click('.chat-touch[data-id=e_gone]') });
  s('D46', '새 답변 단추', '#/chat/c_kinds', '위쪽 대화를 보는 동안 새 답이 오면 화면을 옮기지 않고 단추로 알린다.', { clip: true, run: async (T) => { const b = T.$('[data-body]'); b.scrollTop = 0; T.$('[data-do=jump]').hidden = false; } });
  s('D47', '레포를 다 읽지 못함', '#/chat/new', '', { as: 'new', prep: (S, App) => { gh(S, App); real(mine(S, { title: '할 일 앱', category: '사이드 프로젝트' }), S); CAP.net = LIMIT; }, run: (T) => steps(T, () => T.click('[data-do=pick]'), () => T.click('[data-do=find-here]'), () => T.until('.banner-danger')) });

  const fold = (T) => T.click('.cc-detail-head'); const R = '#/chat/c_e10';
  s('D48', '말로 고치기: 카드를 펼치지 않음', R, '어느 카드인지 알 수 없으면 먼저 골라 달라고 한다.', { run: (T) => steps(T, fold, () => say(T, '결과 지워 줘')) });
  s('D49', '말로 고치기: 칸 비우기', R, '', { run: (T) => say(T, '결과 지워 줘') });
  s('D50', '말로 고치기: 어느 칸인지만 말함', R, '그 칸에 담을 내용을 묻는다.', { run: (T) => say(T, '결과를 고치고 싶어요') });
  s('D51', '말로 고치기: 무엇을 고칠지 모름', R, '말하는 법을 예로 알려 준다.', { run: (T) => say(T, '조금 어색해요') });
  s('D52', '말로 카드 삭제하기: 카드를 펼치지 않음', R, '', { run: (T) => steps(T, fold, () => say(T, '이 카드 지워 줘')) });
  s('D53', '말로 카드 삭제하기: 거절함', R, '', { run: (T) => steps(T, () => say(T, '이 카드 지워 줘'), () => T.click('[data-do=cf-no]')) });
  s('D54', '인사나 짧은 대답', R, '카드에 담지 않는다.', { run: (T) => say(T, '고마워요') });
  s('D55', '정리해 달라고 함', R, '', { run: (T) => say(T, '정리해 줘') });
  s('D56', '정리해 달라고 함: 담은 이야기가 없음', '#/chat/new', '', { as: 'new', prep: (S) => mine(S), run: (T) => steps(T, () => T.click('[data-do=pick]'), () => say(T, '정리해 줘')) });
  s('D57', '모르겠다고 함', R, '더 쉬운 질문으로 바꿔 묻는다.', { run: (T) => say(T, '잘 모르겠어요') });
  s('D58', '다른 이야기를 시작함', R, '펼친 카드를 접고 다음 말을 새 카드로 담는다.', { run: (T) => say(T, '다른 이야기 할게요') });
  s('D59', '말로 GitHub에서 찾기', R, '바로 시작하지 않고 단추를 보여 준다.', { run: (T) => say(T, '깃허브에서 찾아줘') });
  s('D60', '펼친 카드가 아닌 다른 카드에 담음', R, '말한 내용에 더 맞는 카드가 있으면 그 카드에 담고 알려 준다.', { run: (T) => say(T, '모임 검색 API가 느려서 쿼리 로그로 N+1을 찾고 fetch join과 인덱스로 응답 속도를 개선했어요.') });
  s('D61', '카드를 펼쳐 두고 시작한 채팅', '#/chat/new?card=e12', '첫 말을 보낸 뒤. 앞에 그 카드를 이어서 채운다는 말이 붙는다.', { run: (T) => say(T, '친구 네 명이 한 달 동안 매일 썼어요.') });
  s('D62', '바꾸기 전에 묻기: 그사이 카드가 지워짐', R, '허락했지만 반영할 카드가 없는 경우.', { prep: (S) => S.setCardPerm('ask'), run: (T, S) => steps(T, () => say(T, '로그아웃하면 토큰을 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.'), () => { S.archiveCard('e10'); }, () => T.click('[data-do=cf-ok]')) });
  s('D63', 'GitHub에서 찾기: 새로 만들 경험이 없음', '#/chat/c_e1', '', { prep: (S) => makeAll(S), run: (T) => steps(T, () => T.click('[data-do=find-here]'), () => T.until('.chat-t', '새로 생긴 커밋이 없어요')) });
  s('D64', '일부만 카드로 만듦', '#/chat/c_e1', '남은 작업이 있으면 더 만들 수 있다.', { run: (T) => steps(T, () => T.click('[data-do=find-here]'), () => T.until('[data-do=gh-make]'), () => T.click('.rf-draft input'), () => T.click('[data-do=gh-make]')) });
  s('D65', '남은 작업 고르기', '#/chat/c_e1', '', { run: (T) => steps(T, () => T.click('[data-do=find-here]'), () => T.until('[data-do=gh-make]'), () => T.click('.rf-draft input'), () => T.click('[data-do=gh-make]'), () => T.click('[data-do=gh-more]')) });
  s('D66', '바꾸기 전에 묻기: 기다리는 중에 이어서 말함', R, '앞의 물음을 닫고, 두 말을 합쳐 한 번만 다시 묻는다.', { prep: (S) => S.setCardPerm('ask'), run: (T) => steps(T, () => say(T, '다른 이야기인데, 발표 자료를 나눠 맡기자고 제안했어요.'), () => say(T, '그래서 팀원마다 장표를 세 장씩 맡았어요.')) });
  s('D67', '이야기가 아닌 말', R, '부탁, 질문, 짧은 대답은 카드에 담지 않고 어떻게 말하면 되는지 알려 준다.', { run: (T) => say(T, '뭐라고 써야 해요?') });
  s('D68', '말로 고치기: 이력서 한 줄 쓰기', R, '카드에 담긴 이야기로 이력서 한 줄을 쓴다.', { run: (T) => say(T, '이력서 한 줄 써 줘') });
  s('D69', 'GitHub에서 찾기: GitHub 계정 연결 전', '#/chat/new?project=p1', '레포가 있어도 계정이 없으면 계정부터 연결한다. 연결하면 돌아와서 바로 찾는다.', { prep: (S) => S.setGithub(null), run: (T) => say(T, '깃허브에서 찾아줘') });
  s('D70', '새 대화방: AI가 이름을 지음', '#/chat/new?project=p1', 'AI가 답하기 전에는 「새 채팅」. 첫 대화가 끝나면 한 번만 짓고, 그 뒤로는 사용자만 바꾼다.', { run: (T) => steps(T, () => say(T, '모임 사진을 올리면 너무 느려서 업로드 전에 브라우저에서 사진을 압축했어요.')) });
  s('D71', '새 대화방: GitHub에서 찾은 뒤 이름', '#/chat/new?project=p1&github=1', '레포를 다 읽으면 「레포 이름에서 찾은 경험 N개」로 짓는다. 읽지 못했으면 짓지 않는다.', { prep: (S) => unread(S), run: (T) => T.until('.chat-head h1', '찾은 경험', 15000) });
  const TWO = '로그아웃하면 토큰을 바로 지우게 해서 탈취 위험을 0건으로 줄였어요. 다른 이야기인데, 발표 자료를 혼자 만들다가 팀원들에게 장표를 나눠 맡기자고 제안했어요.'; const ASK = { prep: (S) => S.setCardPerm('ask') };
  s('D72', '한 말을 카드 여러 장에 나눠 담음', R, '답 하나가 카드 여러 장을 만들거나 고칠 수 있다. 바꾼 카드마다 칩이 붙고, 오른쪽에서 함께 바뀐 카드에 주황 테두리가 둘린다.', { run: (T) => say(T, TWO) });
  s('D73', '여러 장을 모두 되돌린 뒤', R, '마지막 답이 바꾼 것을 한 번에 되돌린다. 그사이 한 장이라도 고쳤으면 아무것도 되돌리지 않는다.', { run: (T) => steps(T, () => say(T, TWO), () => T.click('[data-do=revert]')) });
  s('D74', '바꾸기 전에 묻기: 카드 여러 장', R, '한 상자에 모두 보여 주고 한 번에 묻는다. 카드별로 고르지 않는다.', Object.assign({ run: (T) => say(T, TWO) }, ASK));
  s('D75', '바꾸기 전에 묻기: 여러 장 허용함', R, '', Object.assign({ run: (T) => steps(T, () => say(T, TWO), () => T.click('[data-do=cf-ok]')) }, ASK));
  s('D76', '바꾸기 전에 묻기: 삭제가 섞인 묶음', R, '삭제가 하나라도 있으면 늘 묻고, 「항상 허용」과 되돌리기가 없다.', { run: (T) => steps(T, () => say(T, '이 카드 지워 줘'), () => say(T, '다른 이야기인데, 발표 자료를 혼자 만들다가 팀원들에게 장표를 나눠 맡기자고 제안했어요.')) });
  s('D77', '바꾸기 전에 묻기: 그사이 한 장이 바뀜', R, '한 장이라도 바뀌었으면 아무것도 반영하지 않는다.', Object.assign({ run: (T, S) => steps(T, () => say(T, TWO), () => { S.edit('e10', { title: '로그인 토큰 설계' }); }, () => T.click('[data-do=cf-ok]')) }, ASK));
  s('D78', '되돌리지 않음: 그사이 카드가 바뀜', R, '', { run: (T, S) => steps(T, () => say(T, TWO), () => { S.edit('e10', { title: '로그인 토큰 설계' }); }, () => say(T, '되돌려 줘')) });

  /* ============================================================ */
  group('경험 위키');
  s('E01', '프로젝트', '#/vault', '진행 중인 프로젝트가 먼저, 끝난 것은 최근에 끝난 순서. 한 쪽에 12개.\n폴더를 누르면 프로젝트로 간다.');
  s('E02', '프로젝트: 카테고리로 거르기', `#/vault?cat=${encodeURIComponent('학업')}`, '카테고리는 13개. 칩이 넘치면 양쪽 화살표로 넘긴다.');
  s('E03', '프로젝트: 그 카테고리에 없음', `#/vault?cat=${encodeURIComponent('인턴')}`, '');
  s('E04', '프로젝트: 여러 쪽', '#/vault', '12개가 넘으면 아래에 쪽 번호가 생긴다.', { prep: (S) => ['사내 공모전', '봉사 동아리', '영어 스터디', '과외', '교환 학생', '학생회'].forEach((t, i) => mine(S, { title: t, category: ['공모전 및 대회', '봉사 활동', '스터디 및 교육', '아르바이트', '해외 경험', '대외활동'][i], status: 'done', period: { start: '2023-03-02', end: `2023-0${i + 4}-20` }, updatedAt: '2023-12-01' })) });
  s('E05', '프로젝트: 폴더 메뉴', '#/vault', '', { run: menuIn('.folder') });
  s('E07', '프로젝트가 없음', '#/vault', '', { as: 'new' });
  s('E08', '경험 카드', '#/vault?view=cards', '최근에 바뀐 순서. 한 쪽에 8장. 제목으로 찾고 역량으로 거른다.');
  s('E09', '경험 카드: 마지막 쪽', '#/vault?view=cards&page=3', '');
  s('E10', '경험 카드: 역량으로 거르기', `#/vault?view=cards&kw=${encodeURIComponent('협업능력')}`, '고른 역량이 카드에서 주황으로 보인다. 홈의 「내 역량」에서도 온다.');
  s('E11', '경험 카드: 제목으로 찾기', '#/vault?view=cards&q=API', '적는 대로 바로 걸러진다. 조건은 주소에 남아서 카드를 보고 돌아와도 그대로다.');
  s('E13', '경험 카드: 찾은 것이 없음', '#/vault?view=cards&q=%EB%A7%88%EC%BC%80%ED%8C%85', '');
  s('E14', '경험 카드: 그 역량의 카드가 없음', `#/vault?view=cards&kw=${encodeURIComponent('창의력')}`, '', { prep: (S) => S.state.experiences.forEach((e) => { e.keywords = e.keywords.filter((k) => k !== '창의력'); }) });
  s('E15', '경험 카드가 없음', '#/vault?view=cards', '', { as: 'new', prep: (S) => mine(S) });
  s('E16', '새 경험 카드', '#/vault?view=cards', '프로젝트와 만드는 방법을 고른다. 「AI 채팅으로」는 새 채팅, 「직접」은 제목을 적는 창으로 이어진다.', { run: (T) => T.click('[data-act=new-card]') });

  /* ============================================================ */
  group('새 프로젝트');
  const open = (T) => T.click('[data-act=new]'); const manual = (T) => steps(T, open, () => T.click('[data-mode=manual]'));
  const pickCat = (c) => (T) => steps(T, manual, () => T.type('#pf-category', c));
  s('F01', 'GitHub에서 가져오기: 레포 고르기', '#/vault', '홈, 경험 위키, AI 채팅에서 모두 같은 창이 열린다. GitHub 계정이 연결돼 있으면 「GitHub에서 가져오기」가 선택된 채로 열린다. 이미 연결한 레포는 고를 수 없고 어디에 연결됐는지 보인다.', { run: open });
  s('F02', '레포 고르기: 찾은 것이 없음', '#/vault', '목록에 보이는 이름(소유자/이름)으로 찾는다.', { run: (T) => steps(T, open, () => T.type('[data-rf-q]', 'kotlin')) });
  s('F03', '레포 고르기: 보관함의 프로젝트에 연결됨', '#/vault', '보관한 프로젝트에 연결된 레포도 고를 수 없다.', { prep: (S) => S.archiveProject('p3'), run: open });
  s('F04', '레포 고르기: 계정 연결 전', '#/vault', '「GitHub 계정 연결하기」는 GitHub 연결 화면으로 가고, 연결하면 이 창으로 돌아온다.', { prep: (S) => S.setGithub(null), run: (T) => steps(T, open, () => T.click('[data-mode=github]')) });
  s('F05', '레포 고르기: 레포가 없는 계정', '#/vault', '', { prep: (S) => { const g = S.github(); g.owners.forEach((o) => { o.repos = []; }); }, run: open });
  s('F06', '레포 고르기: 8개가 넘음', '#/vault', '8개까지 먼저 보이고 나머지는 더 보기로 펼친다.', { prep: (S) => { const o = S.github().owners[0]; ['react-todo', 'cs-notes', 'spring-practice', 'portfolio'].forEach((n, i) => o.repos.push(Object.assign({}, o.repos[0], { name: n, description: ['할 일 앱', '전공 정리', '스프링 연습', '포트폴리오'][i], url: `https://github.com/example/${n}`, pushedAt: `2025-0${i + 2}-11` }))); }, run: open });
  s('F07', '레포로 만들기: AI가 읽는 중', '#/vault', '읽는 동안에도 적을 수 있다. 다 읽기 전에 만들면 만든 뒤에 이어서 채운다.', { prep: (S, App) => { App.github.describeRepo = hang; }, run: (T) => steps(T, open, () => T.click('.rf-repo input[value*="budget-bot"]'), () => T.ok()) });
  s('F08', '레포로 만들기: AI가 채움', '#/vault', '프로젝트 이름은 레포의 소유자/이름으로, 개요와 기술 스택은 레포를 읽은 결과로 채운다.', { run: (T) => steps(T, open, () => T.click('.rf-repo input[value*="lost-found"]'), () => T.ok(), () => T.until('[data-pf-ai]', '채웠어요')) });
  s('F09', '레포로 만들기: 개요를 찾지 못함', '#/vault', '', { prep: (S, App) => { App.github.describeRepo = async () => ({ summary: '', stack: [] }); }, run: (T) => steps(T, open, () => T.click('.rf-repo input[value*="dotfiles"]'), () => T.ok(), () => T.wait(100)) });
  s('F10', '레포로 만들기: 읽지 못함', '#/vault', '목록을 불러온 뒤에 지워졌거나 비공개로 바뀐 레포. 오류가 나도 직접 적어서 만들 수 있다.', { prep: (S) => { const o = S.github().owners[0]; o.repos[0] = Object.assign({}, o.repos[0], { name: 'old-project', description: '예전 프로젝트' }); CAP.net = () => CAP.res(404); }, run: (T) => steps(T, open, () => T.click('.rf-repo input[value*="old-project"]'), () => T.ok(), () => T.until('[data-pf-retry]')) });
  s('F11', '직접 만들기', '#/vault', '필수: 카테고리, 프로젝트명, 활동 기간. 카테고리를 고르면 그에 맞는 칸이 아래에 생긴다.', { run: manual });
  [['직장', '회사명, 직무명'], ['인턴', '회사명, 직무명'], ['아르바이트', '근무처, 담당업무'], ['공모전 및 대회', '주최 기관, 개인/팀, 팀 인원, 수상명'], ['대외활동', '주최 기관, 개인/팀, 팀 인원'], ['동아리', '동아리명'], ['학업', '학교명, 전공'], ['스터디 및 교육', '교육 기관, 개인/팀, 팀 인원'], ['사이드 프로젝트', '개인/팀, 팀 인원, 결과물 링크'], ['봉사 활동', '봉사 기관, 봉사 시간'], ['해외 경험', '국가'], ['창업 및 프리랜서', '개인/팀, 팀 인원'], ['기타', '추가 항목 없음']]
    .forEach(([c, f], i) => s(`F${12 + i}`, `직접 만들기: ${c}`, '#/vault', `추가 항목: ${f}. 모두 선택.${/팀/.test(f) ? '\n팀을 고르면 팀 인원 칸이 나타난다.' : ''}`, { run: (T) => steps(T, pickCat(c), async () => { if (/팀 인원/.test(f)) await T.click('[data-team=team]'); }) }));
  s('F25', '직접 만들기: 진행 중', '#/vault', '「진행 중」을 고르면 종료일이 잠긴다. 풀면 적어 둔 날짜가 돌아온다.', { run: (T) => steps(T, pickCat('동아리'), () => T.type('#pf-title', '사진 동아리'), () => T.type('#pf-start', '2026-03-02'), () => T.click('#pf-ongoing')) });
  s('F26', '직접 만들기: 빠뜨린 칸이 있음', '#/vault', '', { run: (T) => steps(T, manual, () => T.ok()) });
  s('F27', '직접 만들기: 값이 잘못됨', '#/vault', '종료일이 시작일보다 빠름, 팀 인원이 2명보다 적음, 링크 주소가 아님.', { run: (T) => steps(T, pickCat('사이드 프로젝트'), () => T.type('#pf-title', '할 일 앱'), () => T.type('#pf-start', '2026-06-01'), () => T.type('#pf-end', '2026-03-01'), () => T.click('[data-team=team]'), () => T.type('#pf-teamSize', '1'), () => T.type('#pf-link', '링크'), () => T.ok()) });
  s('F28', '직접 만들기: 봉사 시간이 잘못됨', '#/vault', '', { run: (T) => steps(T, pickCat('봉사 활동'), () => T.type('#pf-title', '도서관 봉사'), () => T.type('#pf-start', '2026-06-01'), () => T.type('#pf-hours', '0'), () => T.ok()) });
  s('F29', '알림: 프로젝트를 만들었어요', '#/vault', '만든 프로젝트 화면으로 간다.', { run: (T) => steps(T, pickCat('동아리'), () => T.type('#pf-title', '사진 동아리'), () => T.type('#pf-start', '2026-03-02'), () => T.click('#pf-ongoing'), () => T.ok(), () => T.wait(150)) });
  s('F30', '쓰던 내용이 있을 때 바깥을 누름', '#/vault', '바깥을 누르거나 Esc를 눌러도 닫히지 않는다. 다른 입력 창도 같다.', { run: (T) => steps(T, manual, () => T.type('#pf-title', '모여봄 앱'), () => { document.querySelector('.modal-backdrop').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }) });
  s('F31', '레포로 만들기: 개요만 찾음', '#/vault', '코드가 아직 없는 레포. 찾은 칸만 채운다.', { prep: (S) => { const o = S.github().owners[0]; o.repos[0] = Object.assign({}, o.repos[0], { name: 'new-project', description: '새 프로젝트' }); CAP.net = (u) => CAP.res(200, /git\/trees/.test(u) ? { tree: [] } : { name: 'new-project', owner: { login: o.repos[0].owner }, description: '새 프로젝트', default_branch: 'main' }); }, run: (T) => steps(T, open, () => T.click('.rf-repo input[value*="new-project"]'), () => T.ok(), () => T.until('[data-pf-ai]', '채웠어요')) });
  s('F32', '레포로 만들기: 아무것도 찾지 못함', '#/vault', '설명도 코드도 없는 레포.', { prep: (S) => { const o = S.github().owners[0]; o.repos[0] = Object.assign({}, o.repos[0], { name: 'new-project', description: '' }); CAP.net = (u) => CAP.res(200, /git\/trees/.test(u) ? { tree: [] } : { name: 'new-project', owner: { login: o.repos[0].owner }, description: '', default_branch: 'main' }); }, run: (T) => steps(T, open, () => T.click('.rf-repo input[value*="new-project"]'), () => T.ok(), () => T.until('[data-pf-ai]', '찾지 못했어요')) });
  s('F33', '레포로 만들기: 레포 두 개', '#/vault', '이름은 먼저 고른 레포로, 개요는 처음 찾은 것으로, 기술 스택은 모두 합쳐서 채운다.', { run: (T) => steps(T, open, () => T.click('.rf-repo input[value*="lost-found"]'), () => T.click('.rf-repo input[value*="budget-bot"]'), () => T.ok(), () => T.until('[data-pf-ai]', '채웠어요')) });
  s('F34', '새 프로젝트: GitHub 계정 연결 전', '#/vault', 'GitHub 계정이 없으면 「직접 만들기」가 선택된 채로 열린다.', { prep: (S) => S.setGithub(null), run: open });
  s('F35', '직접 만들기: 시작일 달력', '#/vault', '날짜는 달력에서만 고른다. 시작일은 오늘까지만 고를 수 있다. 방향키로 옮기고 Enter로 고르고 Esc로 닫는다.', { run: (T) => steps(T, pickCat('동아리'), () => T.click('#pf-start')) });
  s('F36', '직접 만들기: 달 고르기', '#/vault', '달력 제목을 누르면 달을, 한 번 더 누르면 해를 고른다.', { run: (T) => steps(T, pickCat('동아리'), () => T.click('#pf-start'), () => T.click('.dp [data-dp=up]')) });
  s('F37', '직접 만들기: 해 고르기', '#/vault', '12년씩 넘긴다.', { run: (T) => steps(T, pickCat('동아리'), () => T.click('#pf-start'), () => T.click('.dp [data-dp=up]'), () => T.click('.dp [data-dp=up]')) });
  s('F38', '직접 만들기: 종료일 달력', '#/vault', '종료일은 시작일부터 고른다. 앞으로 끝낼 날도 고를 수 있다.', { run: (T) => steps(T, pickCat('동아리'), () => T.type('#pf-start', '2026-11-03'), () => T.click('#pf-end')) });

  /* ============================================================ */
  group('프로젝트');
  s('G01', '프로젝트 (진행 중, 레포 연결됨)', '#/vault/p/p1', '위에서부터 프로젝트 정보, GitHub, 오늘의 질문, 경험 카드.');
  s('G02', '프로젝트 (완료)', '#/vault/p/p3', '완료하면 「다시 진행하기」가 보이고, 오늘의 질문은 지난 일을 떠올리는 질문으로 바뀐다.');
  s('G03', '프로젝트 (레포 없음)', '#/vault/p/p2', 'GitHub 계정은 연결했고 이 프로젝트에 레포가 없을 때.');
  s('G04', '프로젝트 (막 만듦)', '#/home', '카드도 레포도 없는 모습.', { as: 'new', prep: (S) => mine(S), run: toP() });
  s('G05', '프로젝트 (레포는 있고 카드가 없음)', '#/home', '이때만 주황 단추가 「GitHub로 경험 카드 만들기」로 바뀐다. 한 화면에 주황 단추는 하나다.', { as: 'new', prep: (S, App) => { gh(S, App); real(mine(S, { title: '할 일 앱', category: '사이드 프로젝트' }), S); }, run: toP() });
  s('G06', '프로젝트 메뉴', '#/vault/p/p1', '', { run: menuIn('.page-head') });
  s('G07', '레포 메뉴', '#/vault/p/p1', '', { run: menuIn('.pj-repo') });
  s('G08', '오늘의 질문: 답을 쓰는 중', '#/vault/p/p1?daily=1', '날마다 질문이 하나씩 바뀐다. AI가 답하지 않고 카드도 바뀌지 않는다. Enter로 남긴다.', { focus: true, run: (T) => T.type('[data-dq-text]', '검색 결과를 지역별로 캐시에 담아 봤어요.') });
  s('G09', '오늘의 질문: 답함', '#/vault/p/p1', '하루에 답 하나. 오늘 안에는 고칠 수 있다.', { run: (T) => steps(T, () => T.type('[data-dq-text]', '검색 결과를 지역별로 캐시에 담아 봤어요.'), () => T.$('[data-dq-form]').requestSubmit(), () => T.wait()) });
  s('G10', '오늘의 질문: 답을 수정하는 중', '#/vault/p/p1', '저장하지 않고 떠나면 원래 답 그대로다. Esc로 취소한다.', { focus: true, run: (T) => steps(T, () => T.type('[data-dq-text]', '검색 결과를 지역별로 캐시에 담아 봤어요.'), () => T.$('[data-dq-form]').requestSubmit(), () => T.wait(), () => T.click('[data-dq=edit]')) });
  s('G11', '오늘의 질문: 지난 질문 펼침', '#/vault/p/p1', '답한 날만 최근 순서로 보인다.', { run: (T) => T.click('.dq-past summary') });
  s('G12', '프로젝트 수정', '#/vault/p/p1', '새 프로젝트와 같은 칸.', { run: (T) => T.click('.page-head [data-act=edit]') });
  s('G13', '알림: 저장했어요', '#/vault/p/p1', '', { run: (T) => steps(T, () => T.click('.page-head [data-act=edit]'), () => T.ok()) });
  s('G14', '경험 카드 직접 만들기', '#/vault/p/p1', '제목만 적으면 빈 카드가 생기고 카드 화면에서 나머지를 쓴다.', { run: (T) => T.click('[data-act=manual]') });
  s('G15', '경험 카드 직접 만들기: 제목이 빔', '#/vault/p/p1', '', { run: (T) => steps(T, () => T.click('[data-act=manual]'), () => T.ok()) });
  s('G16', '이 프로젝트에 레포 연결', '#/vault/p/p2', '한 번에 여러 개를 고를 수 있다. 연결하면 비어 있는 개요와 기술 스택을 AI가 채운다.', { run: (T) => T.click('[data-act=connect]') });
  s('G17', '레포 추가: 이미 연결한 레포', '#/vault/p/p1', '이 프로젝트에 연결된 것과 다른 프로젝트에 연결된 것을 나눠 알려 준다.', { run: (T) => T.click('[data-act=connect]') });
  s('G18', '프로젝트 (레포는 있고 GitHub 계정 연결 전)', '#/vault/p/p1', '레포를 연결한 뒤 계정 연결을 해제한 경우. 계정을 연결해야 카드를 만들고 레포를 추가할 수 있다.', { prep: (S) => S.setGithub(null) });
  s('G19', '알림: 레포를 연결했어요', '#/vault/p/p2', '', { run: (T) => steps(T, () => T.click('[data-act=connect]'), () => T.click('.rf-repo input[value*="budget-bot"]'), () => T.ok()) });
  s('G20', '알림: 연결을 해제했어요', '#/vault/p/p1', '경험 카드는 그대로 남는다.', { run: (T) => T.click('[data-act=unlink]') });
  s('G22', '알림: 다시 진행해요', '#/vault/p/p3', '종료일이 지워진다.', { run: (T) => T.click('[data-act=reopen]') });
  s('G23', '보관함으로 옮기기 확인', '#/vault/p/p1', '이력서나 지원 기업에 쓰인 카드가 있을 때만 묻는다.', { run: (T) => T.click('.page-head [data-act=archive]') });
  s('G24', '알림: 보관함으로 옮겼어요', '#/vault/p/p8', '끊길 연결이 없으면 묻지 않고 옮긴다.', { run: (T) => T.click('.page-head [data-act=archive]') });
  s('G25', '프로젝트 삭제 확인', '#/vault/p/p6', '함께 지워질 경험 카드, 보관한 카드, 대화방 수를 알려 준다.', { run: (T) => T.click('.page-head [data-act=remove]') });
  s('G26', '알림: 프로젝트를 삭제했어요', '#/vault/p/p6', '', { run: (T) => steps(T, () => T.click('.page-head [data-act=remove]'), () => T.ok(), () => T.wait(150)) });

  s('G30', '프로젝트 삭제 확인 (카드가 없음)', '#/home', '', { as: 'new', prep: (S) => mine(S), run: (T, S) => steps(T, () => toP()(T, S), () => T.click('.page-head [data-act=remove]')) });
  s('G31', '알림: 답을 삭제했어요', '#/vault/p/p1', '', { run: (T, S) => { S.addDaily('p1', App.daily.questionOf('p1'), '배포 순서를 문서로 정리했다.'); App.rerender(); return T.click('[data-dq=del]'); } });
  s('G32', '알림: 프로젝트를 완료했어요', '#/vault/p/p1', '종료일이 오늘로 적힌다. 되돌리기가 있는 알림은 6초 동안 보인다.', { run: (T) => T.click('[data-act=done]') });
  s('G33', '프로젝트 (GitHub 계정 연결 전)', '#/vault/p/p2', '「GitHub 계정 연결하기」는 GitHub 연결 화면으로 간다. 연결하면 돌아와서 레포를 고른다.', { prep: (S) => S.setGithub(null) });
  s('G34', '이 프로젝트에 레포 연결: 두 개를 고름', '#/vault/p/p2', '고른 개수가 버튼에 보인다.', { run: (T) => steps(T, () => T.click('[data-act=connect]'), () => T.click('.rf-repo input[value*="budget-bot"]'), () => T.click('.rf-repo input[value*="lost-found"]')) });

  /* ============================================================ */
  group('GitHub로 카드 만들기');
  const prog = (step, text) => (S, App) => { App.github.analyzeRepo = (r, o) => { o.onProgress({ step, text }); return hang(); }; };
  s('H01', '분석 중: 시작', '#/vault/p/p1/github', '들어오면 바로 분석을 시작한다. 다섯 단계를 차례로 보여 준다.', { prep: prog(0, '레포 정보 불러오는 중') });
  s('H02', '분석 중: 코드 읽기', '#/vault/p/p1/github', '화면을 떠났다 돌아와도 이어진다.', { prep: prog(3, '코드 읽는 중 (12/24)') });
  s('H03', '찾은 경험 고르기', '#/vault/p/p1/github', '새로 찾은 작업은 골라진 채로, 전에 찾아 두고 만들지 않은 작업은 골라지지 않은 채로 보인다. 이미 카드로 만든 작업은 아래에 따로 모인다.', { prep: oneNew, run: (T) => T.until('.pg-said') });
  s('H04', '찾은 경험 고르기: 자세히 보기', '#/vault/p/p1/github', 'STAR 초안과 근거(커밋, PR, 코드)를 펼친 모습. 이미 만든 경험도 펼쳤다.', { run: (T) => steps(T, () => T.until('.pg-said'), () => T.click('.rf-draft summary'), () => T.click('.pg-made summary')) });
  s('H05', '찾은 경험 고르기: 하나도 고르지 않음', '#/vault/p/p1/github', '', { run: (T) => steps(T, () => T.until('.pg-said')) });
  s('H06', '알림: 경험 카드를 만들었어요', '#/vault/p/p1/github', '프로젝트 화면으로 돌아간다.', { run: (T) => steps(T, () => T.until('.pg-said'), () => T.click('[data-pg-all]'), () => T.click('[data-act=save]'), () => T.wait(150)) });
  s('H07', '새로 만들 경험이 없음: 이미 다 만듦', '#/vault/p/p1/github', '이미 카드로 만든 경험은 아래에 접혀 있다.', { prep: (S) => makeAll(S), run: (T) => T.until('.empty') });
  s('H08', '새로 만들 경험이 없음: 찾은 경험이 없음', '#/vault/p/p1/github', '', { prep: (S, App) => { const p = unread(S); App.github.analyzeRepo = async () => ({ repo: Object.assign({}, p.repos[0]), drafts: [], read: { commits: 12, prs: 3, full: true, nothing: false }, source: 'sample' }); }, run: (T) => T.until('.empty') });
  const bad = (net) => ({ as: 'new', prep: (S, App) => { gh(S, App); real(mine(S, { title: '할 일 앱', category: '사이드 프로젝트' }), S); CAP.net = net; }, run: (T, S) => steps(T, () => toP('/github')(T, S), () => T.until('.banner-danger')) });
  s('H10', '오류: 호출 한도', '#/home', '다시 할 수 있는 시각을 알려 준다.', bad(LIMIT));
  s('H11', '오류: 레포를 읽지 못함', '#/home', '목록을 불러온 뒤에 지워졌거나 비공개로 바뀐 레포.', bad(() => CAP.res(404)));
  s('H12', '오류: 네트워크', '#/home', '', bad(null));
  s('H13', '오류: 빈 레포', '#/home', '', bad(() => CAP.res(409)));
  s('H14', '오류: GitHub가 답하지 않음', '#/home', '', bad(() => CAP.res(500)));

  s('H18', '오류: 알 수 없는 오류', '#/vault/p/p1/github', '', { prep: (S, App) => { App.repoFlow.analyze = () => Promise.reject(new Error('x')); }, run: (T) => T.until('.banner-danger') });

  /* ============================================================ */
  group('경험 카드');
  s('I01', '경험 카드', '#/card/e1', '제목과 역량, 이력서 한 줄, STAR, 메모, 쓰인 곳, 근거. 모두 여기서 직접 고칠 수 있다.');
  s('I02', '근거 펼침', '#/card/g1', 'GitHub에서 만든 카드에는 커밋, PR, 코드 근거가 있다. 예시 레포는 링크가 없다.', { run: (T) => T.click('.cd-ev summary') });
  s('I03', '막 만든 빈 카드', '#/vault/p/p1', '직접 만든 카드. 칸마다 무엇을 적을지 안내가 보인다.', { run: (T) => steps(T, () => T.click('[data-act=manual]'), () => T.type('#mc-title', '회의록 정리 방식 바꾸기'), () => T.ok(), () => T.wait(200)) });
  s('I04', '일부가 빈 카드', '#/card/e12', '');
  s('I05', '글을 고치는 중', '#/card/e1', '고치면 그 칸에 「취소」와 「저장」이 켜진다. 저장하지 않고 떠나도 쓴 글은 남는다.', { focus: true, run: (T) => { const t = T.$('#cd-result'); t.focus(); return T.type('#cd-result', `${t.value} 저녁 시간에도 0.5초를 넘지 않음.`); } });
  s('I06', '저장한 뒤', '#/card/e1', '', { run: (T) => steps(T, () => T.type('#cd-memo', '다음에는 처음부터 쿼리 로그를 켜 두고 시작해야겠다.'), () => T.$('#cd-memo').dispatchEvent(new CustomEvent('wr-save', { bubbles: true }))) });
  s('I07', '이력서 한 줄을 고친 카드', '#/card/e1', '마스터 이력서의 같은 문장도 함께 바뀐다. 직접 고친 뒤에는 AI가 덮어쓰지 않는다.', { prep: (S) => S.setResumeLine('e1', '쿼리 로그로 N+1을 찾아 모임 검색 응답을 1.8초에서 0.3초로 단축') });
  s('I09', '카드 메뉴', '#/card/e1', '', { run: menuIn('.cd-acts') });
  s('I10', '제목 바꾸기', '#/card/e1', '60자까지.', { run: (T) => T.click('[data-act=title]') });
  s('I11', '제목 바꾸기: 비움', '#/card/e1', '', { run: (T) => steps(T, () => T.click('[data-act=title]'), () => T.type('#rn-v', ''), () => T.ok()) });
  s('I12', '알림: 제목을 바꿨어요', '#/card/e1', '', { run: (T) => steps(T, () => T.click('[data-act=title]'), () => T.type('#rn-v', '모임 검색 API 빠르게 만들기'), () => T.ok()) });
  s('I13', '역량 고르기', '#/card/e1', '정해 둔 12개에서 고른다. 올리면 설명이 보인다.', { run: (T) => T.click('[data-act=keywords]') });
  s('I14', '알림: 역량을 저장했어요', '#/card/e1', '', { run: (T) => steps(T, () => T.click('[data-act=keywords]'), () => T.click('[data-kwpick-k]', '학습능력'), () => T.ok()) });
  s('I15', '역량이 없는 카드', '#/card/e1', '', { prep: (S) => { S.get('e1').keywords = []; } });
  s('I16', '보관함으로 옮기기 확인', '#/card/e1', '이력서나 지원 기업에 쓰인 카드일 때만 묻는다.', { run: (T) => T.click('.cd-acts [data-act=archive]') });
  s('I17', '알림: 카드를 보관함으로 옮겼어요', '#/card/e1', '', { run: (T) => steps(T, () => T.click('.cd-acts [data-act=archive]'), () => T.ok(), () => T.wait(150)) });
  s('I18', '카드 삭제 확인 (쓰인 곳이 있음)', '#/card/e1', '', { run: (T) => T.click('.cd-acts [data-act=remove]') });
  s('I19', '카드 삭제 확인 (쓰인 곳이 없음)', '#/card/e17', '', { run: (T) => T.click('.cd-acts [data-act=remove]') });
  s('I20', '알림: 카드를 삭제했어요', '#/card/e17', '', { run: (T) => steps(T, () => T.click('.cd-acts [data-act=remove]'), () => T.ok(), () => T.wait(150)) });
  s('I23', '알림: 지워졌거나 보관한 카드', '#/home', '지워졌거나 보관한 카드의 주소로 들어오면 경험 위키로 보내고 알린다.\n프로젝트와 대화방, 지원 기업은 각자의 목록으로, 없는 주소는 홈으로 보낸다.', { run: (T) => steps(T, () => T.go('#/card/none'), () => T.wait(150)) });
  s('I24', '알림: 이력서 한 줄을 비움', '#/card/e1', '마스터 이력서에 쓰던 카드일 때만 알린다.', { run: (T) => steps(T, () => T.type('#cd-line', ''), () => T.click('.cd-line [data-wr-save]')) });

  /* ============================================================ */
  group('경험 타임라인');
  s('J01', '경험 타임라인', '#/timeline', '가로줄이 시간. 시작한 자리에서 프로젝트 가지가 뻗고 경험 카드가 달린다. 주황은 프로젝트를 하던 때.\n처음 들어오면 왼쪽부터 자라 나온다. 「다시 보기」로 다시 재생한다.', { grow: '[data-stage]' });
  s('J02', '역량으로 거르기', '#/timeline', '그 역량의 카드만 파란 알약으로 도드라지고 나머지는 옅어진다.', { grow: '[data-stage]', run: (T) => T.type('[data-kw]', '문제 해결력') });
  s('J03', '모두 접음', '#/timeline', '프로젝트마다 접을 수 있고, 접은 상태는 남는다.', { grow: '[data-stage]', run: (T) => T.click('[data-fold-all]') });
  s('J04', '접고 역량으로 거르기', '#/timeline', '접힌 프로젝트에는 그 역량의 카드 수가 함께 적힌다.', { grow: '[data-stage]', run: (T) => steps(T, () => T.click('[data-fold-all]'), () => T.type('[data-kw]', '문제 해결력')) });
  s('J05', '카드에 올렸을 때', '#/timeline', '카드 제목, 역량, 프로젝트와 기간이 보인다. 누르면 카드로 간다.', { clip: true, after: (T) => T.hover('[data-tl=e1] .tl-dot') });
  s('J06', '경험 카드가 없음', '#/timeline', '', { as: 'new' });

  /* ============================================================ */
  group('이력서');
  const sec = (k) => (T) => T.click(`[data-act=sec][data-sec=${k}]`); const entry = (id) => (T) => T.click(`[data-act=entry][data-id=${id}]`);
  s('K01', '마스터 이력서', '#/resume', '왼쪽에서 고치면 오른쪽 종이가 바로 바뀐다. 프로젝트, 경력, 활동은 경험 위키에서 가져오고 문장은 경험 카드의 「이력서 한 줄」을 그대로 쓴다. 기술 스택은 프로젝트의 것이 그대로 보인다(고치려면 프로젝트에서).');
  s('K02', '기본 정보', '#/resume', '', { run: (T) => steps(T, sec('project'), sec('profile')) });
  s('K03', '프로젝트 항목 펼침', '#/resume', '체크한 카드만 이력서에 들어간다. 아직 담지 않은 카드도 목록에 보인다.', { run: entry('re1') });
  s('K04', '이력서 한 줄 고치는 중', '#/resume', '여기서 고치면 경험 카드의 이력서 한 줄도 함께 바뀐다. Enter 저장, Esc 취소.', { focus: true, run: (T) => steps(T, entry('re1'), () => T.click('.rs-line-text')) });
  s('K05', '이름과 기간 수정', '#/resume', '이력서에 보이는 이름만 바뀐다. 경험 위키의 프로젝트 이름은 그대로다.', { run: (T) => steps(T, entry('re1'), () => T.click('[data-act=form]')) });
  s('K06', '기간이 거꾸로 됨', '#/resume', '', { run: (T) => steps(T, entry('re2'), () => T.click('[data-act=form]'), () => T.type('[data-ef=end][data-id=re2]', '2025-01')) });
  s('K07', '항목 메뉴', '#/resume', '', { run: menuIn('[data-entry=re2] .rs-entry-head') });
  s('K08', '카드 줄 메뉴', '#/resume', '', { run: (T) => steps(T, entry('re1'), () => T.click('.rs-lines .rs-line:nth-child(2) [aria-haspopup]')) });
  s('K09', '경력, 활동, 학력, 수상', '#/resume', '학력·교육과 수상·자격만 직접 쓴다.', { run: (T) => steps(T, sec('project'), sec('career'), sec('activity'), sec('education'), sec('award')) });
  s('K10', '학력 항목 쓰기', '#/resume', '아무것도 적지 않고 떠나면 새 항목은 남지 않는다.', { run: (T) => steps(T, sec('project'), sec('education'), () => T.click('[data-act=entry-add][data-sec=education]')) });
  s('K11', '수상 항목 쓰기', '#/resume', '', { run: (T) => steps(T, sec('project'), sec('award'), () => T.click('[data-act=entry-add][data-sec=award]')) });
  s('K12', '경험 카드가 없는 프로젝트', '#/resume', '', { prep: (S) => { const p = mine(S, { title: '졸업 작품', category: '학업' }); S.addResumeEntry({ section: 'project', title: p.title, projectId: p.id, period: { start: '2026-11', end: '' }, order: -1 }); }, run: (T) => T.click('.rs-entry .rs-entry-t', '졸업 작품') });
  s('K13', '경험 위키에서 가져오기', '#/resume', '이미 이력서에 있는 프로젝트는 보이지 않는다. 여러 개를 고를 수 있다.', { run: (T) => T.click('[data-act=import]') });
  s('K14', '경험 위키에서 가져오기: 고름', '#/resume', '', { run: (T) => steps(T, () => T.click('[data-act=import]'), () => T.click('#modal-root .choice input')) });
  s('K15', '가져오기: 모두 이력서에 있음', '#/resume', '', { prep: (S) => S.projects().forEach((p) => { if (!S.resume().entries.some((e) => e.projectId === p.id)) S.addResumeEntry({ section: 'project', title: p.title, projectId: p.id, period: { start: '2025-01', end: '2025-02' } }); }), run: (T) => T.click('[data-act=import]') });
  s('K16', '가져오기: 프로젝트가 없음', '#/resume', '', { as: 'new', run: (T) => T.click('[data-act=import]') });
  const SUB = '#/resume/sr1';
  s('K17', '제출용 이력서 메뉴', '#/resume', '마스터와 제출용 이력서를 오간다.', { run: (T) => T.click('.topbar-actions [aria-haspopup]') });
  s('K18', '제출용 이력서 만들기', '#/resume', '지금 마스터를 복사한다. 이미 이력서가 있는 지원 기업은 고를 수 없다.', { run: (T) => T.click('[data-top=new]') });
  s('K19', '제출용 이력서 만들기: 기업을 고름', '#/resume', '이름을 적지 않았으면 기업과 직무로 채운다.', { run: (T) => steps(T, () => T.click('[data-top=new]'), () => T.type('#rs-s-app', 'a2')) });
  s('K20', '제출용 이력서 만들기: 이름이 빔', '#/resume', '', { run: (T) => steps(T, () => T.click('[data-top=new]'), () => T.ok()) });
  s('K21', '알림: 마스터를 복사해 만들었어요', '#/resume', '만들면 그 이력서로 간다.', { run: (T) => steps(T, () => T.click('[data-top=new]'), () => T.type('#rs-s-app', 'a2'), () => T.ok(), () => T.wait(150)) });
  s('K22', '제출용 이력서', SUB, '마스터와 같은 화면이다. 여기서 고쳐도 경험 카드와 마스터는 바뀌지 않고, 카드와 마스터를 고쳐도 여기는 그대로다.');
  s('K23', '제출용 이력서: 항목 펼침', SUB, '줄마다 넣고 빼고, 문장을 바로 고친다. 마스터에서 꺼 둔 줄도 꺼진 채로 들어 있다.', { run: entry('re1') });
  s('K24', '제출용 이력서: 더 보기 메뉴', SUB, '', { run: (T) => T.click('.topbar-actions [aria-label="더 보기"]') });
  s('K36', '제출용 이력서: 줄 메뉴', SUB, '', { run: (T) => steps(T, entry('re1'), () => T.click('.rs-own:nth-child(2) [aria-haspopup]')) });
  s('K25', '제출용 이력서: 이름과 지원 기업', SUB, '', { run: (T) => T.click('[data-top=edit]') });
  s('K26', '알림: 이력서를 복사했어요', '#/resume', '', { run: (T) => T.click('[data-top=copy]') });
  s('K27', '알림: 복사하지 못했어요', '#/resume', '', { run: (T) => { CAP.noCopy = true; return T.click('[data-top=copy]'); } });
  s('K28', '알림: 이력서에서 뺐어요', '#/resume', '', { run: (T) => T.click('[data-act=entry-del][data-id=re2]') });
  s('K29', '알림: 한 줄을 삭제했어요', '#/resume', '', { run: (T) => steps(T, sec('project'), sec('education'), entry('re6'), () => T.click('[data-act=line-del][data-e=re6]')) });
  s('K31', '보관하거나 지운 프로젝트의 항목', '#/resume', '다른 탭에서 프로젝트를 지운 경우처럼 연결이 끊긴 항목. 이력서에는 나오지 않는다.', { prep: (S) => { S.resume().entries.forEach((e) => { if (e.id === 're2') e.projectId = 'pa1'; if (e.id === 're3') e.projectId = 'gone'; }); } });
  s('K32', '빈 이력서', '#/resume', '채우지 않은 자리는 종이에 옅은 글로 보인다.', { as: 'new' });

  s('K33', '이력서 한 줄이 없는 카드', '#/resume', '문장을 쓰기 전에는 체크할 수 없다.', { prep: (S) => { S.get('e1').resumeLine = ''; }, run: entry('re1') });
  s('K34', '제출용 이력서: 삭제 확인', SUB, '카드와 마스터, 지원 기업은 그대로 남는다.', { run: (T) => T.click('[data-top=del]') });
  s('K35', '기간 달 고르기', '#/resume', '달은 달력에서만 고른다. 끝은 시작한 달부터. 「지우기」로 비우면 진행 중이다.', { run: (T) => steps(T, entry('re2'), () => T.click('[data-act=form]'), () => T.click('[data-ef=end][data-id=re2]')) });

  /* ============================================================ */
  group('지원 기업');
  s('L01', '지원 기업 보드', '#/apply', '상태 네 칸. 카드를 끌어 옮기거나 메뉴에서 상태를 바꾼다. 마감 3일 안이면 강조된다.');
  s('L02', '보드: 네 칸이 모두 참', '#/apply', '마감이 지난 기업은 「마감 지남」, 오늘이면 「오늘 마감」.', { prep: (S) => { [['누리마켓', '백엔드 개발자', 'preparing', '2026-11-28'], ['하루식품', '전산직', 'preparing', '2026-11-20'], ['오름소프트', '서버 개발자', 'passed', '2026-10-30'], ['별빛게임즈', '게임 서버 개발자', 'failed', '2026-10-12']].forEach(([company, job, status, deadline]) => S.createApp({ company, job, status, deadline })); } });
  s('L03', '카드 메뉴', '#/apply', '', { run: menuIn('.ap-card') });
  s('L04', '카드를 끌어 옮기는 중', '#/apply', '끌고 있는 카드는 떠 있고, 놓일 자리가 옅게 보인다. Esc로 취소한다. 터치와 키보드는 메뉴를 쓴다.', { clip: true, after: async (T) => { const c = T.$('.ap-card'); const r = c.getBoundingClientRect(); const to = document.querySelectorAll('.ap-col')[2].getBoundingClientRect(); const ev = (n, x, y, t) => t.dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'mouse' })); ev('pointerdown', r.left + 60, r.top + 120, c); ev('pointermove', r.left + 80, r.top + 130, window); ev('pointermove', to.left + 90, to.top + 190, window); await T.wait(80); } });
  s('L05', '지원 기업이 없음', '#/apply', '', { as: 'new' });
  s('L06', '지원 기업 추가', '#/apply', '', { run: (T) => T.click('[data-act=add]') });
  s('L07', '지원 기업 추가: 빠뜨린 칸이 있음', '#/apply', '', { run: (T) => steps(T, () => T.click('[data-act=add]'), () => T.type('#ap-f-url', '주소 아님'), () => T.ok()) });
  s('L08', '알림: 지원 기업을 추가했어요', '#/apply', '추가하면 그 기업의 공고 탭이 열린다.', { run: (T) => steps(T, () => T.click('[data-act=add]'), () => T.type('#ap-f-company', '누리마켓'), () => T.type('#ap-f-job', '백엔드 개발자'), () => T.ok(), () => T.wait(150)) });
  s('L09', '알림: 상태를 바꿨어요', '#/apply', '', { run: (T) => T.click('.ap-card [data-move=applied]') });
  s('L10', '알림: 합격을 축하해요', '#/apply', '', { run: (T) => T.click('.ap-card [data-move=passed]') });
  s('L11', '지원 기업 삭제 확인', '#/apply', '', { run: (T) => T.click('.ap-card [data-act=remove]') });
  s('L12', '알림: 지원 기업을 삭제했어요', '#/apply', '', { run: (T) => steps(T, () => T.click('.ap-card [data-act=remove]'), () => T.ok(), () => T.wait(100)) });
  s('L13', '공고 탭', '#/apply/a1', '채용공고 링크, 공고 내용, 할 일, 메모. 사이드바에는 결과가 나지 않은 기업이 하나씩 보인다.');
  s('L14', '공고 탭: 링크가 없음', '#/apply/a3', '');
  s('L15', '공고 탭: 링크 주소가 틀림', '#/apply/a3', '', { run: (T) => steps(T, () => T.type('[name=url]', '채용 공고'), () => T.click('[data-ap-urlform] .btn')) });
  s('L16', '알림: 링크를 저장했어요', '#/apply/a3', '', { run: (T) => steps(T, () => T.type('[name=url]', 'example.com/fitplan'), () => T.click('[data-ap-urlform] .btn')) });
  s('L17', '링크 수정', '#/apply/a1', '', { run: (T) => T.click('[data-act=url-add]') });
  s('L18', '알림: 링크를 지웠어요', '#/apply/a1', '빈칸으로 저장하면 링크가 지워진다.', { run: (T) => steps(T, () => T.click('[data-act=url-add]'), () => T.type('[name=url]', ''), () => T.click('[data-ap-urlform] .btn')) });
  s('L19', '공고 내용 수정', '#/apply/a1', '글머리표가 있는 줄은 목록으로 보인다.', { run: (T) => T.click('[data-ov=jd-edit]') });
  s('L20', '알림: 공고 내용을 저장했어요', '#/apply/a1', '', { run: (T) => steps(T, () => T.click('[data-ov=jd-edit]'), () => T.click('[data-ov=jd-save]')) });
  s('L21', '공고 내용이 없음', '#/apply/a1', '', { prep: (S) => { S.getApp('a1').jdText = ''; } });
  s('L22', '지원 기업 수정', '#/apply/a1', '', { run: (T) => T.click('[data-act=edit]') });
  s('L23', '기업 메뉴', '#/apply/a1', '', { run: menuIn('.ap-head') });
  s('L25', '알림: 공고 내용을 지웠어요', '#/apply/a1', '비운 채 저장하면 지워진다. 되돌릴 수 있다.', { run: (T) => steps(T, () => T.click('[data-ov=jd-edit]'), () => T.type('#ap-jd', ''), () => T.click('[data-ov=jd-save]')) });
  s('L26', '지원 기업 추가: 마감일 달력', '#/apply', '', { run: (T) => steps(T, () => T.click('[data-act=add]'), () => T.click('#ap-f-deadline')) });
  s('L27', '지원 기업 수정: 마감일 달력', '#/apply/a1', '고른 날을 「지우기」로 비울 수 있다.', { run: (T) => steps(T, () => T.click('[data-act=edit]'), () => T.click('#ap-f-deadline')) });

  /* ============================================================ */
  group('자소서');
  const q = (id) => (T) => T.click(`[data-ae-sel=${id}]`); const E = '#/apply/a1/essay';
  const write = (T) => steps(T, q('aq2'), () => T.click('[data-ae=write]'), () => T.until('#ae-text'));
  s('M01', '문항과 카드 고르기', E, '왼쪽에서 문항을 고른다. 문항의 역량과 맞는 카드가 먼저 보이고 맞는 역량은 주황이다. 카드는 3장까지.', { run: q('aq2') });
  s('M02', '역량을 묻지 않는 문항', E, '지원 동기처럼 정해진 역량이 없으면 모든 카드에서 찾는다.');
  s('M03', '카드를 고르기 전', E, '하나 이상 골라야 「AI로 자소서 생성」이 켜진다.', { run: q('aq3') });
  s('M04', '다른 카드 보기', E, '맞는 역량이 없는 카드도 프로젝트끼리 모아 볼 수 있다.', { run: (T) => steps(T, q('aq2'), () => T.click('[data-ae=others]')) });
  s('M05', '다른 카드 보기: 찾은 것이 없음', E, '', { run: (T) => T.type('[data-ae-find]', '마케팅') });
  s('M06', '맞는 카드가 없는 역량', E, '', { prep: (S) => { S.state.experiences.forEach((e) => { e.keywords = e.keywords.filter((k) => k !== '창의력'); }); S.addAppItem('a1', 'essays', { id: 'aqx', text: '새로운 방식으로 문제를 푼 경험을 작성해 주세요.', limit: 600, keywords: ['창의력'], expIds: [], answer: '', memo: '' }); }, run: async (T, S) => { const l = S.getApp('a1').essays; await q(l[l.length - 1].id)(T); } });
  s('M07', '경험 카드가 하나도 없음', '#/home', '', { as: 'new', prep: (S) => S.createApp({ id: 'n1', company: '누리마켓', job: '백엔드 개발자', deadline: '2026-12-10', essays: [{ id: 'nq1', text: '문제를 해결한 경험을 작성해 주세요.', limit: 700, keywords: ['문제 해결력'], expIds: [], answer: '', memo: '' }] }), run: (T) => T.go('#/apply/n1/essay') });
  s('M08', '알림: 카드는 3장까지', E, '', { prep: (S) => S.updateAppItem('a1', 'essays', 'aq2', { expIds: ['e1', 'e10', 'e11'] }), run: (T) => steps(T, q('aq2'), () => T.click('[data-ae-card]:not(:checked)')) });
  s('M09', 'AI가 쓰는 중', E, '고른 카드와 초안 자리만 남기고 목록을 접는다. 다른 문항으로 옮겨도 이어진다.', { prep: (S, App) => { App.ai.think = hang; }, run: (T) => steps(T, q('aq2'), () => T.click('[data-ae=write]')) });
  s('M10', 'AI가 쓴 초안', E, '카드에 적힌 사실만 쓴다. 모르는 것은 [ ]로 남기고 몇 군데인지 알려 준다.', { run: write });
  s('M11', '지원 동기 초안', E, '', { run: (T) => steps(T, () => T.click('[data-ae-card]'), () => T.click('[data-ae=write]'), () => T.until('#ae-text')) });
  s('M12', '다 채운 글', E, '[ ]가 남지 않고 글자 수를 넘지 않으면 「작성됨」이 된다.', { prep: (S) => S.updateAppItem('a1', 'essays', 'aq2', { answer: '부트캠프 최종 프로젝트에서 모임 검색이 느리다는 말을 들었습니다. 쿼리 로그를 켜 보니 모임 하나마다 쿼리가 따로 나가고 있었습니다.\n\nfetch join으로 한 번에 가져오게 바꾸고 자주 찾는 조건에 인덱스를 걸었습니다. 평균 응답 시간이 1.8초에서 0.3초로 줄었습니다.' }), run: q('aq2') });
  s('M13', '글자 수를 넘음', E, '', { run: (T) => steps(T, write, () => T.type('#ae-text', '쿼리 로그를 켜고 원인부터 확인했습니다. '.repeat(48))) });
  s('M14', '직접 쓰기', E, '카드 없이 바로 쓸 수 있다.', { run: (T) => steps(T, q('aq3'), () => T.click('[data-ae=manual]')) });
  s('M15', '카드를 바꾼 뒤', E, '글을 쓴 뒤 카드를 바꾸면 「다시 생성」이 주황으로 켜진다.', { run: (T) => steps(T, write, () => T.click('[data-ae=pick]'), () => T.click('[data-ae-card]:not(:checked)')) });
  s('M16', '다시 생성할까요?', E, '직접 고친 글이 있을 때만 묻는다.', { run: (T) => steps(T, write, () => T.type('#ae-text', '직접 고친 글입니다.'), () => T.click('[data-ae=write]')) });
  s('M17', '다시 생성한 뒤', E, '이전 글로 되돌릴 수 있다.', { run: (T) => steps(T, write, () => T.type('#ae-text', '직접 고친 글입니다.'), () => T.click('[data-ae=write]'), () => T.ok(), () => T.until('[data-ae=undo]')) });
  s('M19', '알림: 카드가 같아서 글도 같아요', E, '', { run: (T) => steps(T, write, () => T.click('[data-ae=write]'), () => T.until('.toast')) });
  s('M20', '알림: 글을 만들지 못했어요', E, '', { prep: (S, App) => { App.essay.writeEssay = () => ''; }, run: (T) => steps(T, q('aq2'), () => T.click('[data-ae=write]'), () => T.until('.toast')) });
  s('M21', '알림: 복사했어요 (빈 곳이 남음)', E, '', { run: (T) => steps(T, () => T.click('[data-ae-card]'), () => T.click('[data-ae=write]'), () => T.until('#ae-text'), () => T.click('[data-ae=copy]')) });
  s('M22', '알림: 복사했어요', E, '', { prep: (S) => S.updateAppItem('a1', 'essays', 'aq2', { answer: '쿼리 로그로 원인을 찾아 평균 응답 시간을 1.8초에서 0.3초로 줄였습니다.' }), run: (T) => steps(T, q('aq2'), () => T.click('[data-ae=copy]')) });
  s('M23', '문항 메뉴', E, '', { run: menuIn('.ae-q') });
  s('M24', '문항 추가', E, '예시 문항에서 고를 수 있다.', { run: (T) => T.click('[data-ae=add]') });
  s('M25', '문항 추가: 역량을 찾아 줌', E, '문항을 적으면 어떤 역량을 묻는지 골라 준다. 직접 바꿀 수 있다.', { run: (T) => steps(T, () => T.click('[data-ae=add]'), () => T.type('#ae-f-text', '팀 프로젝트에서 갈등을 해결한 경험을 구체적으로 서술해 주세요.')) });
  s('M26', '문항 추가: 문항이 빔', E, '', { run: (T) => steps(T, () => T.click('[data-ae=add]'), () => T.ok()) });
  s('M27', '알림: 역량은 3개까지', E, '', { run: (T) => steps(T, () => T.click('[data-ae=add]'), async () => { for (const k of ['문제 해결력', '리더십', '추진력', '학습능력']) await T.click('[data-kwpick-k]', k); }) });
  s('M28', '문항 수정', E, '', { run: (T) => steps(T, q('aq2'), () => T.click('[data-ae=edit]')) });
  s('M29', '알림: 문항을 삭제했어요', E, '', { run: (T) => T.click('[data-ae=del]') });
  s('M30', '문항이 없음', '#/apply/a3/essay', '');

  s('M31', '맞는 카드가 없는 역량이 둘', E, '', { prep: (S) => { S.state.experiences.forEach((e) => { e.keywords = e.keywords.filter((k) => k !== '창의력' && k !== '리더십'); }); S.addAppItem('a1', 'essays', { id: 'aqx', text: '새로운 방식으로 팀을 이끈 경험을 작성해 주세요.', limit: 600, keywords: ['창의력', '리더십'], expIds: [], answer: '', memo: '' }); }, run: async (T, S) => { const l = S.getApp('a1').essays; await q(l[l.length - 1].id)(T); } });
  s('M32', '문항 삭제 확인', E, '쓴 글이나 메모가 있을 때만 묻는다.', { run: (T) => steps(T, q('aq2'), () => T.click('[data-ae=del]')) });

  /* ============================================================ */
  group('면접 준비');
  const V = '#/apply/a2/interview';
  s('N01', '질문 목록', V, '준비한 질문을 체크한다. 답변에 쓸 카드를 고르면 옆에 보인다.');
  s('N02', '질문 펼침', V, '답변에 쓸 경험 카드, 그 카드의 요점, 답변 메모.', { run: (T) => T.click('[data-iv-item=bi3] .iv-main') });
  s('N03', '질문 펼침: 카드를 고르지 않음', V, '', { run: (T) => T.click('[data-iv-item=bi2] .iv-main') });
  s('N04', '질문이 없음', '#/apply/a3/interview', '');
  s('N05', '예상 질문을 찾는 중', V, '', { prep: (S, App) => { App.ai.think = hang; }, run: (T) => T.click('[data-iv=suggest]') });
  s('N06', '예상 질문 고르기', V, '공고, 자소서에 쓴 카드, 자주 나오는 질문에서 만든다. 이미 있는 질문은 빠진다.', { run: (T) => steps(T, () => T.click('[data-iv=suggest]'), () => T.until('.iv-sugg')) });
  s('N07', '알림: 추가할 질문을 골라 주세요', V, '', { run: (T) => steps(T, () => T.click('[data-iv=suggest]'), () => T.until('.iv-sugg'), async () => { for (const i of document.querySelectorAll('.iv-sugg input')) i.checked = false; }, () => T.ok()) });
  s('N08', '알림: 질문을 추가했어요', V, '', { run: (T) => steps(T, () => T.click('[data-iv=suggest]'), () => T.until('.iv-sugg'), () => T.ok()) });
  s('N09', '알림: 더 추천할 질문이 없어요', V, '', { run: (T) => steps(T, () => T.click('[data-iv=suggest]'), () => T.until('.iv-sugg'), () => T.ok(), () => { document.getElementById('toast-root').innerHTML = ''; }, () => T.click('[data-iv=suggest]'), () => T.until('.toast')) });
  s('N10', '질문 직접 추가', V, '', { run: (T) => T.click('[data-iv=add]') });
  s('N11', '질문 추가: 빔', V, '', { run: (T) => steps(T, () => T.click('[data-iv=add]'), () => T.ok()) });
  s('N12', '질문 추가: 이미 있음', V, '', { run: (T) => steps(T, () => T.click('[data-iv=add]'), () => T.type('#iv-f', '1분 자기소개를 해 주세요.'), () => T.ok()) });
  s('N13', '질문 수정', V, '', { run: (T) => steps(T, () => T.click('[data-iv-item=bi3] .iv-main'), () => T.click('[data-iv=edit]')) });
  s('N14', '알림: 질문을 삭제했어요', V, '', { prep: (S) => { S.getApp('a2').interview.find((q) => q.id === 'bi3').memo = ''; }, run: (T) => steps(T, () => T.click('[data-iv-item=bi3] .iv-main'), () => T.click('[data-iv=del]')) });
  s('N15', '경험 카드가 하나도 없음', '#/home', '', { as: 'new', prep: (S) => S.createApp({ id: 'n1', company: '누리마켓', job: '백엔드 개발자', interview: [{ id: 'nv1', text: '문제를 해결한 경험을 말씀해 주세요.', keywords: ['문제 해결력'], source: 'user', expId: null, memo: '', checked: false }] }), run: (T) => steps(T, () => T.go('#/apply/n1/interview'), () => T.click('.iv-main')) });
  s('N16', '질문 삭제 확인', V, '답변 메모가 있을 때만 묻는다.', { prep: (S) => { S.getApp('a2').interview.find((q) => q.id === 'bi3').memo = '처음 맡은 일부터 말하기'; }, run: (T) => steps(T, () => T.click('[data-iv-item=bi3] .iv-main'), () => T.click('[data-iv=del]')) });

  /* ============================================================ */
  group('보관함');
  s('O01', '보관함', '#/archive', '지금 쓰지 않는 프로젝트와 경험 카드를 치워 두는 곳. 보관한 것은 다른 화면에 보이지 않는다.');
  s('O02', '프로젝트 펼침', '#/archive', '안에 든 카드가 보인다.', { run: (T) => T.click('[data-act=toggle]') });
  s('O03', '카드 내용 보기', '#/archive', '읽기만 한다. 고치려면 꺼낸다.', { run: (T) => T.click('[data-card] [data-act=view]') });
  s('O04', '알림: 프로젝트를 꺼냈어요', '#/archive', '안의 대화방과 카드도 함께 돌아온다.', { run: (T) => T.click('[data-act=out]') });
  s('O05', '알림: 경험 카드를 꺼냈어요', '#/archive', '원래 프로젝트로 돌아간다.', { run: (T) => T.click('[data-card] [data-act=out]') });
  s('O06', '프로젝트도 함께 꺼낼까요?', '#/archive', '카드가 들어 있던 프로젝트도 보관 중일 때.', { prep: (S) => S.archiveProject('p6'), run: (T) => T.click('[data-card=es1] [data-act=out]') });
  s('O07', '프로젝트 삭제 확인', '#/archive', '', { run: (T) => T.click('[data-act=remove]') });
  s('O08', '알림: 프로젝트를 삭제했어요', '#/archive', '', { run: (T) => steps(T, () => T.click('[data-act=remove]'), () => T.ok(), () => T.wait()) });
  s('O09', '카드 삭제 확인', '#/archive', '', { run: (T) => T.click('[data-card] [data-act=remove]') });
  s('O10', '알림: 카드를 삭제했어요', '#/archive', '', { run: (T) => steps(T, () => T.click('[data-card] [data-act=remove]'), () => T.ok(), () => T.wait()) });
  s('O11', '보관함이 비어 있음', '#/archive', '', { as: 'new' });

  s('O12', '프로젝트 삭제 확인 (카드가 없음)', '#/archive', '', { as: 'new', prep: (S) => S.archiveProject(mine(S).id), run: (T) => T.click('[data-act=remove]') });

  /* ============================================================ */
  group('GitHub 연결');
  const auth = (T) => T.click('[data-act=auth]'); const login = (v) => (T) => steps(T, auth, () => T.type('#gl-id', v), () => T.ok(), () => T.wait(250));
  const off = { prep: (S) => S.setGithub(null) };
  s('P01', '연결 전', '#/github', 'GitHub 계정을 연결하는 곳은 여기 하나다. 다른 화면에서는 여기로 보내고, 연결하면 하던 일로 돌아간다.', off);
  s('P02', '연결됨', '#/github', '불러온 레포를 최근에 푸시한 것부터 보여 준다. 실제 계정이면 주소를 눌러 GitHub에서 연다.');
  s('P04', '연결됨: 일부를 가져오지 못함', '#/github', '', { prep: (S) => { S.github().warnings = ['조직은 10개까지만 가져왔어요.', 'campus-hack: 레포를 가져오지 못했어요.']; } });
  s('P05', '연결됨: 레포가 없음', '#/github', '', { prep: (S) => S.github().owners.forEach((o) => { o.repos = []; }) });
  s('P06', '시작하기 중에 연결', '#/github', '시작하기 전 계정에는 메뉴 없이 보인다. 나갈 길이 없으므로 이때만 「돌아가기」가 있다.', { as: 'fresh' });
  s('P07', 'GitHub 인증', '#/github', '프로토타입에서만 보이는 창. 실제 서비스에서는 GitHub의 로그인과 허용 화면으로 간다.', Object.assign({ run: auth }, off));
  s('P08', 'GitHub 인증: 아이디가 빔', '#/github', '', Object.assign({ run: (T) => steps(T, auth, () => T.ok()) }, off));
  s('P09', 'GitHub 인증: 확인하는 중', '#/github', '계정 확인, 조직 찾기, 레포 불러오기, 기여한 레포 찾기 차례로 글이 바뀐다.', Object.assign({ run: (T) => { CAP.net = hang; return login('minseo-lee')(T); } }, off));
  s('P10', 'GitHub 인증: 없는 계정', '#/github', '', Object.assign({ run: (T) => { CAP.net = () => CAP.res(404); return login('minseo-lee')(T); } }, off));
  s('P11', 'GitHub 인증: 아이디 모양이 틀림', '#/github', '', Object.assign({ run: login('이민서') }, off));
  s('P12', 'GitHub 인증: 조직 아이디', '#/github', '', Object.assign({ run: (T) => { CAP.net = (u) => (/\/users\/vita-team$/.test(u) ? CAP.res(200, { login: 'vita-team', type: 'Organization', public_repos: 2 }) : CAP.res(200, [])); return login('vita-team')(T); } }, off));
  s('P13', 'GitHub 인증: 호출 한도', '#/github', '', Object.assign({ run: (T) => { CAP.net = LIMIT; return login('minseo-lee')(T); } }, off));
  s('P14', '알림: 계정을 연결했어요', '#/github', '', Object.assign({ run: (T) => steps(T, auth, () => T.click('[data-sample]'), () => T.until('.toast')) }, off));
  s('P17', '알림: 연결을 해제했어요', '#/github', '', { run: (T) => T.click('[data-act=off]') });

  s('P18', '연결하면 하던 일로 돌아감', '#/vault', '새 프로젝트 창에서 연결하러 왔으면, 연결하자마자 그 창이 다시 열린다.', { prep: off.prep, run: (T) => steps(T, () => T.click('[data-act=new]'), () => T.click('[data-mode=github]'), () => T.click('[data-rf=link]'), () => T.wait(150), auth, () => T.click('[data-sample]'), () => T.until('.toast')) });
  const many = (S) => { const g = S.github(); const o = g.owners[0]; g.source = 'github'; for (let i = 1; i <= 12; i++) o.repos.push(Object.assign({}, o.repos[0], { name: `study-${String(i).padStart(2, '0')}`, pushedAt: '2025-01-01' })); };
  s('P19', '연결됨: 레포가 많음', '#/github', '10개까지 먼저 보이고, 「더 보기」를 누르면 모두 보인다.', { prep: many });
  s('P20', '연결됨: 레포 모두 보기', '#/github', '', { prep: many, run: (T) => T.click('[data-act=more]') });
  s('P21', '알림: GitHub에서 레포 추가하기', '#/github', '실제 서비스에서는 GitHub의 vita 설치 설정으로 이동해 레포를 더 고르고, 돌아오면 목록을 자동으로 새로 불러온다.', { run: (T) => T.click('[data-act=add]') });

  /* ============================================================ */
  group('설정');
  s('Q01', '설정', '#/settings', '프로필은 칸마다 저장한다.');
  s('Q02', '설정: GitHub 연결 전', '#/settings', '', { prep: (S) => S.setGithub(null) });
  s('Q03', '설정: 이름을 고치는 중', '#/settings', 'Enter로도 저장한다.', { focus: true, run: (T) => { T.$('#set-name').focus(); return T.type('#set-name', '김준호2'); } });
  s('Q04', '설정: 저장함', '#/settings', '사이드바의 이름도 바로 바뀐다.', { run: (T) => steps(T, () => T.type('#set-job', '서버 개발자'), () => T.$('#set-job').dispatchEvent(new CustomEvent('wr-save', { bubbles: true }))) });
  s('Q14', '알림: 마케팅 수신 동의', '#/settings', '켜고 끌 때마다 동의 이력이 남고, 바꾼 날을 알려 준다. 앱 푸시로만, 08–21시에만 보낸다.', { run: (T) => T.click('#set-marketing') });
  s('Q15', '설정: 다른 기기에서 로그아웃', '#/settings', '로그인한 기기는 이 기기 먼저, 그다음 최근에 쓴 순서. 다른 기기는 하나씩 끊을 수 있다. 기기는 이름으로만 알아보고 IP는 남기지 않는다.', { run: (T) => T.click('[data-act=end][data-id=d_windows]') });
  s('Q16', '모든 기기에서 로그아웃', '#/settings', '이 기기까지 모두 로그아웃하고 로그인 화면으로 간다.', { run: (T) => T.click('[data-act=logout-all]') });
  s('Q05', '설정: 이름이 빔', '#/settings', '', { run: (T) => steps(T, () => T.type('#set-name', ''), () => T.$('#set-name').dispatchEvent(new CustomEvent('wr-save', { bubbles: true }))) });
  s('Q06', '회원 탈퇴', '#/settings', '실제 서비스에서는 카카오로 한 번 더 로그인해 본인을 확인한다.', { as: 'new', run: (T) => T.click('[data-act=leave]') });
  s('Q09', '알림: 탈퇴했어요', '#/settings', '', { as: 'new', run: (T) => steps(T, () => T.click('[data-act=leave]'), () => T.ok(), () => T.wait(250)) });
  s('Q10', '예시 데이터 처음으로 되돌리기', '#/settings', '', { run: (T) => T.click('[data-act=leave]') });
  s('Q11', '알림: 예시 데이터를 되돌렸어요', '#/settings', '', { run: (T) => steps(T, () => T.click('[data-act=leave]'), () => T.ok(), () => T.wait(250)) });
  s('Q12', '알림: 이름이 비어 있음', '#/settings', '이름을 비우고 다른 화면으로 가면 저장하지 않는다.', { run: (T) => steps(T, () => T.type('#set-name', ''), () => T.go('#/home')) });
  s('Q13', '알림: 저장했어요', '#/settings', '저장을 누르지 않고 다른 화면으로 가도 쓴 글은 저장된다. 경험 카드, 지원 기업, 마스터 이력서도 같다.', { run: (T) => steps(T, () => T.type('#set-job', '서버 개발자'), () => T.go('#/home')) });

  /* ============================================================ */
  group('중간 너비 (1100)');
  const N = { w: 1100, h: 820 };
  s('R01', 'AI 채팅', '#/chat/c_e1', '1240보다 좁으면 경험 카드가 숨고, 머리의 「경험 카드」로 연다.', N);
  s('R02', 'AI 채팅: 경험 카드 열림', '#/chat/c_e1', '대화 위로 겹쳐 열린다. X나 Esc로 닫는다.', Object.assign({ run: (T) => T.click('.chat-head-card') }, N));
  s('R03', '마스터 이력서: 편집', '#/resume', '1100부터는 편집과 미리보기를 번갈아 본다.', N);
  s('R04', '마스터 이력서: 미리보기', '#/resume', '', Object.assign({ run: (T) => T.click('[data-v=preview]') }, N));
  s('R05', '지원 기업 보드', '#/apply', '', N);
  s('R06', '자소서', '#/apply/a1/essay', '', Object.assign({ run: (T) => T.click('[data-ae-sel=aq2]') }, N));

  group('모바일 (390)');
  const m = (id, title, hash, note = '', o = {}) => s(id, title, hash, note, Object.assign({}, M, o));
  m('S01', '로그인', '#/login', '소개는 보이지 않고 로고와 캐릭터만 남는다.', { as: 'none' });
  m('S03', '시작하기 1단계', '#/onboarding', '', { as: 'fresh' });
  m('S04', '시작하기 2단계', '#/onboarding?step=project', '', { as: 'fresh' });
  m('S05', '홈', '#/home', '아래 메뉴 5개: 홈, AI 채팅, 위키, 이력서, 지원. 타임라인과 보관함은 위쪽 계정 메뉴에 있다.');
  m('S06', '홈: 빈 계정', '#/home', '', { as: 'new' });
  m('S07', '계정 메뉴', '#/home', '', { clip: true, run: (T) => T.click('.topbar .account') });
  m('S08', 'AI 채팅: 목록', '#/chat', '목록과 대화를 따로 본다.');
  m('S09', 'AI 채팅: 대화', '#/chat/c_e1', '아래 메뉴가 숨고 화면을 모두 쓴다. 왼쪽 위 화살표로 목록에 돌아간다.');
  m('S10', 'AI 채팅: 경험 카드', '#/chat/c_e1', '화면 전체를 덮는다.', { run: (T) => T.click('.chat-head-card') });
  m('S11', 'AI 채팅: 새 채팅', '#/chat/new?project=p1', '');
  m('S12', 'AI 채팅: 허락을 기다림', '#/chat/c_e10', '', { prep: (S) => S.setCardPerm('ask'), run: (T) => say(T, '로그아웃하면 토큰을 바로 지우게 해서 탈취 위험을 0건으로 줄였어요.') });
  m('S13', '경험 위키: 프로젝트', '#/vault', '');
  m('S14', '경험 위키: 경험 카드', '#/vault?view=cards', '');
  m('S15', '새 프로젝트', '#/vault', '창은 아래에서 올라온다.', { run: (T) => T.click('[data-act=new]') });
  m('S16', '프로젝트', '#/vault/p/p1', '');
  m('S17', '삭제 확인', '#/vault/p/p6', '', { run: (T) => T.click('.page-head [data-act=remove]') });
  m('S18', 'GitHub로 카드 만들기', '#/vault/p/p1/github', '', { prep: oneNew, run: (T) => T.until('.pg-said') });
  m('S19', '경험 카드', '#/card/e1', '');
  m('S20', '경험 타임라인', '#/timeline', '옆으로 넘겨 본다.');
  m('S21', '마스터 이력서: 편집', '#/resume', '');
  m('S22', '마스터 이력서: 미리보기', '#/resume', '', { run: (T) => T.click('[data-v=preview]') });
  m('S23', '지원 기업', '#/apply', '');
  m('S41', '제출용 이력서: 편집', '#/resume/sr1', '', { run: (T) => steps(T, () => T.click('[data-act=entry][data-id=re1]')) });
  m('S42', '제출용 이력서: 메뉴', '#/resume/sr1', '', { run: (T) => T.click('.topbar-actions [aria-haspopup]') });
  m('S24', '지원 기업: 공고', '#/apply/a1', '');
  m('S25', '자소서: 문항 목록', '#/apply/a1/essay', '문항 목록과 글을 따로 본다.');
  m('S26', '자소서: 문항', '#/apply/a1/essay', '', { run: (T) => T.click('[data-ae-sel=aq2]') });
  m('S27', '면접 준비', '#/apply/a2/interview', '', { run: (T) => T.click('[data-iv-item=bi3] .iv-main') });
  m('S28', '보관함', '#/archive', '');
  m('S29', 'GitHub 연결', '#/github', '');
  m('S30', '설정', '#/settings', '');
  m('S31', '알림', '#/vault/p/p1', '화면 위쪽에 너비를 채워 보인다.', { run: (T) => T.click('[data-act=unlink]') });

  CAP.boot();
})();
