# vita 디자인 가이드

**기준: Figma 「Vita」의 PROJECT00(경험 위키 프로젝트), EXPERIENCE00(경험 카드), Color.** 모든 화면은 이 두 화면과 같은 제품으로 보여야 한다. 구현된 기준은 `#/vault`와 `#/vault?view=cards`다.

**콘셉트: 누구나 편하게 쓰는 서비스.** 흰 바탕에 꽉 찬 주황 하나, 알약 모양 조작과 넉넉한 여백. 캐릭터, 그 빛깔이 번진 면(하늘, 보라), 파랑은 경험 카드의 상징이라 경험 카드에 관한 것에만 쓴다. 사내 업무 도구처럼 각지고 빽빽하게 만들지 않는다.

대표 장면은 로그인 왼쪽이다. 경험 카드를 크게 펼친 모습(하늘색 바탕, 캐릭터 빛깔의 면에 소개 글과 캐릭터) 아래에서 이력서(`.au-paper`)에 말한 문장이 적히고 이력서 문장으로 바뀐다. 한 번만 움직이고 멈춘다(건너뛰기·다시 보기 버튼은 두지 않는다).

저절로 움직이는 장면은 로그인과 경험 타임라인 두 곳뿐이다. 타임라인은 시간 순서를 보여 주는 화면이라 움직임에 뜻이 있다. 자세한 동작은 [requirements.md 6장](requirements.md#6-메뉴와-화면)에 있다.

그 밖의 움직임은 사용자의 행동에 대한 답일 때만 쓴다: AI 채팅 오른쪽에서 카드를 고르면 그 카드가 제자리에서 펼쳐지고(FLIP), AI가 카드를 바꾸면 그 카드가 펼쳐지며 바뀐 칸이 보인다(바뀐 직후 한 번만).

움직임 줄이기를 켜면 움직이지 않고 완성된 모습만 보인다.

## 1. 색 규칙 (가장 중요)
색은 Figma Color 프레임의 **Neutral · Primary · Red**와 경험 카드의 하늘색·파랑뿐이다. 메인 색은 Primary 600 `#FF8F3F`다. 굵은 값이 Figma에 있는 값이고, 나머지는 옅은 바탕과 작은 글자(대비 AA)에 쓰려고 이어 만든 값이다.

| 단계 | 50 | 100 | 200 | 300 | 400 | 500 | 550 | 600 | 700 | 800 | 900 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `--orange-*` | `#fff6ef` | `#ffeadb` | | **`#ffd5b7`** | **`#ffb37d`** | **`#ffa15e`** | | **`#ff8f3f`** | **`#ff7d22`** | `#bf4d06` | `#8a3704` |
| `--grey-*` | **`#fafafa`** | **`#f5f5f5`** | **`#eeeeee`** | **`#e1e1e1`** | **`#cacaca`** | **`#8e8e8e`** | `#707070` | **`#525252`** | **`#262626`** | | **`#000000`** |

빨강: **`--red-500` `#ff4b4b`**(테두리·점), `--red-700` `#d42f2f`(글자), `--red-50`(바탕). 경험 카드: **`--blue-50` `#e3ebf7`**, **`--blue-700` `#243ec2`**.

- 색 값(hex)은 `styles.css`의 단계 정의에만 쓴다.
- 화면은 아래 **쓰임 토큰**을 쓴다. 새 쓰임이 필요하면 새 색을 만들지 말고 단계 하나를 골라 토큰을 만든다.

| 쓰임 토큰 | 단계 | 쓰임 |
|---|---|---|
| `--primary` / `--primary-hover` | orange-600 / 700 | 채우기: 주 버튼, 고른 칩·메뉴·쪽 번호 (글자는 `--on-primary`) / 올렸을 때 |
| `--primary-strong` | orange-700 | 포커스, 선, 아이콘, 카드의 프로젝트 이름 |
| `--primary-ink`, `--primary-deep` | orange-800 | 작은 주황 글자 (흰 바탕 / 연한 주황 위) |
| `--primary-tint` / `--primary-soft` | orange-100 / 50 | AI가 더한 글자, 배너, 큰 선택 줄 |
| `--category` | orange-500 | 프로젝트 카테고리 태그(`.tag-cat`) |
| `--folder-back` | grey-300 | 프로젝트·지원 기업 폴더의 뒷면 |
| `--card-face`, `--on-card`, `--card-kw` | blue-100→300, blue-900, blue-700 | 경험 카드의 색 면, 그 위의 글자, 역량. 첫 역량이 「분석적 사고」면 `.is-violet`(`App.ui.cardTone`)이 같은 단계의 보라로 바꾼다 |
| `--card-chip` | 흰색 72% | 색 면 위의 역량 알약 |
| `--card-linear` | blue-50→white | 로그인 왼쪽 바탕, 카드가 없을 때의 안내 |
| `--ink` | grey-700 | 개수 상자, 계정 |
| `--danger` / `--danger-strong` | red-700 / 500 | 오류·삭제의 글자 / 테두리 |

- 흰 바탕의 작은 글자는 대비 때문에 주황 800, 회색 550 이상만 쓴다. 예외: Figma를 그대로 따른 고르지 않은 탭과 꽉 찬 주황 위의 흰 글자.
- 고른 것: 칩·메뉴는 꽉 찬 주황에 흰 글자, 탭은 글자와 개수 상자를 검게, 큰 선택 줄(`.choice`)은 주황 테두리. AI가 더한 것: `.mark`(`<mark>`), `.ai-dot`. 고치기 전후는 `<del>` `<ins>`.
- 상태는 주황의 진하기와 회색으로, 오류, 삭제, 사흘 안의 마감만 빨강으로 나눈다. 타임라인에서는 프로젝트가 주황, 경험 카드가 파랑이다. 색만으로 뜻을 전하지 말고 아이콘·글자·굵기를 함께 쓴다.

## 2. 토큰
| 쓰임 | 토큰 (단계) |
|---|---|
| 바탕 / 가라앉은 면 / 눌린 면 | `--bg`, `--surface` (white) / `--surface-2` (grey-50) / `--surface-3` (grey-100) |
| 선: 구분 / 또렷한 테두리 / 강조 입력 테두리 | `--border` (grey-200) / `--border-strong` (grey-400) / `--field-border` (grey-500, 알약 버튼·칩·검색칸) |
| 글자: 본문 / 보조 / 흐린 | `--text` (grey-700) / `--text-2` (grey-600) / `--text-3` (grey-550), 셋 다 AA. 제목은 `--heading` (grey-900), 고르지 않은 탭은 `--text-mute` (grey-500) |
| 상태 | `--success` `--warn` `--danger` 와 각 `-soft` |
| 모서리 | 개수 상자 `--radius-xs` 4, 입력·작은 면 `--radius-sm` 12, 카드·패널 `--radius` 16, 모달 `--radius-lg` 24, 버튼·칩·태그·메뉴 항목 `--radius-pill` |
| 그림자 | 카드는 옅게 `--shadow-sm`, 메뉴·종이 `--shadow`, 모달 `--shadow-lg` |

## 3. 글자
글꼴은 Pretendard 하나(`--font`). 근거 코드만 고정폭이다.
크기 다섯 개: `--fs-xs` 12(태그·하단 메뉴) · `--fs-sm` 14(보조·칩) · `--fs-md` 15(본문·버튼·글자 탭) · `--fs-lg` 18(섹션 제목) · `--fs-xl` 24(페이지 제목, 모바일 22). 경험 카드·폴더 안의 작은 글자만 11.
굵기: 400 본문, 500 조작·버튼·탭, 600 이름, 700 제목. 800은 로고와 `.ai-dot`만. 글 읽는 폭은 64ch 이하.

## 4. 간격과 배치
- 간격: 4 · 8 · 12 · 16 · 20 · 28 · 40. 섹션 사이 40(`.section`), 카드 사이 16(`.grid`), 카드 안 16~20.
- 페이지: `.page`(안쪽 최대 1197, `--page-w`). 읽고 쓰는 화면은 `.page.page-narrow`(안쪽 폭만 760). 왼쪽 시작선은 어느 화면이나 같다.
- 제목은 한 화면에 `h1` 하나, 한 번만. 상단바는 세 가지: 기본은 숨김(모바일은 로고), `crumb`이 있으면 위로 가는 경로(현재 이름은 넣지 않는다), `bar: true`면 제목과 `actions`(이력서·타임라인처럼 화면을 꽉 쓰는 곳). 화면에 붙는 요소는 `--topbar-h`를 기준으로 한다. 주 버튼은 한 화면에 하나.
- 면의 위계: ① 목록은 `.list` ② 묶음·보조는 `.panel` ③ 하나씩 꺼내 쓰는 물건(경험 카드)만 테두리 카드(`.exp-card`, `.card`). 카드 안에 카드 금지.
- 두 단: `.split > div + .split-side` (1100px 아래 한 단, 같은 너비는 `.split-even`). 중단점은 1100 / 900(사이드바 → 하단 메뉴, 조작 44px) / 600(모달이 아래에서 올라옴).

## 5. 컴포넌트
`I = App.icon`. 아이콘 크기는 버튼 안 16, 목록 18, 메뉴 20, 하단 메뉴 22.
```html
<!-- 버튼: btn-primary / btn-ghost / btn-danger, btn-sm / btn-lg / btn-block. 처리 중: 안에 .spinner + disabled -->
<button class="btn btn-primary">${I('plus',16)}새 프로젝트</button>
<button class="icon-btn" aria-label="더 보기">${I('more')}</button>

<!-- 페이지 머리 -->
<header class="page-head"><div><h1>모여봄</h1><div class="meta"><span>${I('calendar',15)}2026.03.02 ~</span><span>4인 팀</span></div></div>
  <div class="page-head-actions">…</div></header>
<h2 class="section-title">최근 채팅 <span class="count">3</span><a class="more" href="#">전체 보기</a></h2>

<!-- 경험 카드(260×387)와 프로젝트 폴더(240×164): 마크업을 직접 쓰지 않고 함수로 그린다.
     expCard 는 그 카드가 속한 프로젝트의 기간을 보여 주고, App.ui.expCard(e, { period:false }) 면 숨긴다(프로젝트 화면에서 쓴다) -->
<div class="exp-grid">${cards.map((e) => App.ui.expCard(e, { matched: ['문제 해결력'] })).join('')}</div>
<div class="folder-grid">${projects.map((p) => App.ui.projectFolder(p)).join('')}</div>
${App.ui.character(e.keywords, 'my-class')} <!-- 첫 역량이 「분석적 사고」면 보라, 아니면 파랑 -->

<!-- 칩 줄(넘치면 화살표)과 쪽 번호. mount 에서 off = App.ui.pillRowMount(root, (v) => …) 를 부르고 떠날 때 off() -->
${App.ui.pillRow([{ v: '', label: '전체' }, { v: '학업', label: '학업' }], cur, '카테고리')}  ${App.ui.pager(page, total)}

<!-- 목록 (.list-flush 는 위아래 선 없음) -->
<div class="list"><a class="list-row" href="#">${I('chat')}<span class="list-row-main"><span class="list-row-title">제목</span><span class="list-row-sub">설명</span></span><span class="list-row-actions">어제</span></a></div>

<!-- 메뉴: aria-expanded="true" 일 때 열린다. .menu-up 위로, .menu-left 왼쪽 맞춤. Esc·바깥 클릭으로 닫기 -->
<div class="menu"><button class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="더 보기">${I('more')}</button>
  <div class="menu-list"><button>${I('edit')}이름 바꾸기</button><hr><button class="is-danger">${I('trash')}삭제하기</button></div></div>

<div class="seg"><button class="seg-btn is-on" aria-pressed="true">프로젝트</button><button class="seg-btn" aria-pressed="false">전체 카드</button></div>
<div class="tabs" role="tablist"><a class="tab is-on" role="tab" aria-selected="true">역량<span class="tab-count">3</span></a><a class="tab" role="tab">자소서</a></div>

<!-- 고르기: input:checked 이면 저절로 켜진다 (.is-on 도 같음) -->
<label class="choice"><input type="checkbox"><span class="choice-main"><span class="choice-title">slack-bot</span><span class="choice-sub">커밋 40개</span></span></label>
<!-- 폼 -->
<div class="field"><label class="label" for="em">이메일</label><input id="em" class="input" aria-invalid="true" aria-describedby="em-e">
  <p class="field-error" id="em-e">${I('warning',15)}이메일 주소를 끝까지 입력해 주세요.</p></div>
<div class="input-icon">${I('search',16)}<input class="input" placeholder="카드 검색"></div>
<label class="switch"><input type="checkbox" aria-label="이력서에 포함"><span></span></label>
<!-- 날짜: 브라우저의 날짜 칸(type=date/month)은 쓰지 않는다. 누르면 아래에 달력이 펼쳐지고 고른 값은 버튼의 value('2026-09-07', month 면 '2026-09')
     min·max 밖은 흐리게, clear 면 「지우기」. 코드에서 값을 바꿀 때는 App.ui.dateSet(btn, v) -->
<label class="label" for="pf-start">시작일</label>${App.ui.dateField('pf-start', '2026-09-07', { max: App.store.localDay() })}

<span class="chip"><span>Spring Boot</span><button class="chip-x" aria-label="Spring Boot 지우기">${I('close',14)}</button></span>
<span class="tag tag-warn">확인 필요</span> <!-- tag-danger. 프로젝트의 진행 중·완료는 배지로 표시하지 않고 기간으로 안다: 「2026.09.07 ~」 / 「2026.09.07 ~ 2026.12.15」 --> <span class="dot" data-status="preparing"></span> <!-- applied passed failed -->
<div class="banner banner-warn" role="status">${I('warning')}<span>저장하지 않은 문장이 있어요.</span><button class="btn btn-sm">저장</button></div>
<ol class="steps"><li class="is-done">커밋 읽기</li><li class="is-now">STAR 초안 쓰기</li><li>역량 고르기</li></ol>
<div class="empty"><div class="empty-title">아직 경험 카드가 없어요</div><p>AI와 이야기하면 첫 카드가 만들어져요.</p><button class="btn btn-primary">대화 시작하기</button></div>

<!-- 로그인: 모바일에서는 auth-form 만 -->
<div class="auth"><div class="auth-brand"><a class="brand">…</a><div class="au-pitch"><h2>한 줄 약속</h2><p>설명</p></div>.au-paper</div>
  <section class="auth-form"><a class="brand">…</a><h1>로그인</h1><p class="au-lead">…</p><button class="btn btn-lg btn-block au-kakao">${I('kakao',20)}카카오 로그인</button></section></div>

<!-- 사이드바 / 하단 메뉴: 글자는 꼭 .nav-label 로 감싼다 -->
<a class="nav-item active" aria-current="page"><span class="ico">${I('wiki',20)}</span><span class="nav-label">경험 위키</span></a>
<a class="btn sidebar-link"><span class="ico">${I('archive',20)}</span><span class="nav-label">보관함</span><span class="sidebar-count">2</span></a>
<div class="menu menu-up"><button class="account" aria-haspopup="menu" aria-expanded="false"><span class="avatar">김</span><span class="account-text"><span class="account-name">김준호</span><span class="account-email">…</span></span>${I('more')}</button><div class="menu-list">…</div></div>
```
그 밖에: `.paper`(이력서, h1~h3·ul), `.modal-lg`, `.spinner`, `.skeleton`, `.progress`, `.link`, `.truncate`, `.divider`, `.sr-only`, `.hide-mobile`, `.row-wrap`, `.spacer`.

## 6. 한다 / 하지 않는다
- 날짜는 어디서나 `2026.09.07`(`App.ui.date`). 달까지만 아는 곳(이력서, 레포 목록)은 `2026.09`. AI 채팅의 대화방 목록에는 날짜를 보이지 않는다.
- 안내 문구는 넣지 않는 것이 기본이다. 제목·버튼·입력칸 예시로 알 수 있으면 설명을 붙이지 않는다(기능 소개, 다음에 할 일, 비어 있는 칸 알림 등). 남기는 것은 오류, 되돌릴 수 없는 일의 경고, 입력 조건, 다른 곳까지 바뀌는 일의 알림뿐.
- 한다: 토큰과 공용 클래스를 먼저 쓰고 화면 CSS에는 배치만. 아이콘 버튼에는 `aria-label`. 빈 화면에는 다음 행동 하나. 버튼 이름과 결과 알림의 말을 맞춘다(저장 → 저장했어요).
- 하지 않는다: 유니코드 기호·이모지 아이콘, 가운뎃점으로 잇는 정보(`.meta` 사용), 버튼 끝 화살표, 번호 붙인 묶음 이름, 대문자 라벨, 제목 위 작은 라벨, 왼쪽 색 띠, 경험 카드 말고 다른 곳의 그라데이션, 떠오르는 hover(경험 카드만 올렸을 때 캐릭터가 살짝 커지고 빛이 한 번 스친다), 역량마다 다른 색, 제목을 줄표로 잇기(「무엇 — 무엇」), 한 화면에 캐릭터 남발하기.
