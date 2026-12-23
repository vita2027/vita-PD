# vita 데이터 구조 (ERD)

> 기준: [requirements.md](requirements.md) v0.4. 2026-12-17에 새로 썼다.
> 실제 서버의 관계형 DB(PostgreSQL)를 그린다. 서비스는 웹과 앱(iOS·Android)을 함께 지원한다.
> 2026-12-18: 레포 분석은 새로 생긴 부분만 읽고, 찾은 작업은 프로젝트에 쌓는다(`github_drafts`). `card_source_keys`를 없앴다.
> 2026-12-20: 오늘의 질문을 대화방에서 떼어 `daily_answers`로 나눴다. 답한 것만 저장하고 질문은 계산한다.
> 같은 날 이력서의 버전 저장·비교·복원을 없애고 제출용 이력서(`submission_resumes`)를 두었다.
> 같은 날 잔디는 날마다 횟수를 남기게 하고(`activity_days`), 카드의 근거는 테이블 3개에서 `experience_cards.evidence` 하나로 모았다.
> 2026-12-23: AI 채팅을 단순하게 했다. AI는 도구 다섯 개로 카드를 바로 고치고 GitHub를 읽는다. 바꾼 내역은 `chat_messages.tool_calls` 하나에만 남긴다. 레포 전체 분석은 프로젝트 화면에서만 한다.
> 프로토타입이 아직 기획과 다르게 움직이는 곳은 [11장](#11-프로토타입과-다른-점)에 모았다. 이 문서는 기획을 따른다.

## 0. 공통 규칙

- **PK는 `uuid`**, 시각은 `timestamptz`, 날짜는 `date`. 순서가 의미 없는 기록용 테이블만 `bigint`.
- **"오늘"은 한국 시간(Asia/Seoul)** 이다. 오늘의 질문, 잔디, 마감 D-day, 프로젝트 완료 판단이 모두 한국 날짜를 쓴다.
- **계정마다 나뉜다.** 최상위 테이블과 프로젝트에 바로 딸린 테이블에는 `user_id`를 두어 조회·권한·탈퇴를 한 열로 처리한다. 그보다 아래 테이블은 부모를 거친다.
- **삭제는 확인 후 즉시 완전 삭제**다. 휴지통도 되살리기도 없다. 자식은 `ON DELETE CASCADE`로 함께 지운다.
- **보관은 프로젝트와 경험 카드만** 된다(`archived_at`). 보관한 것은 보관함 말고는 어디에도 보이지 않는다.
- **계산할 수 있는 값은 저장하지 않는다**(9장).
- **고정 목록은 조회 테이블**이다: 프로젝트 카테고리 13개, 역량 12개. 사용자도 AI도 새로 만들 수 없다.
- **"그때의 모습"은 `jsonb` 스냅샷**으로 남긴다: 채팅이 바꾼 칸의 앞뒤(`tool_calls`), 카드의 근거, 제출용 이력서.
- 표기: **PK** 기본키, **FK** 외래키, `?` 비어도 됨.

## 1. 전체 관계도

```mermaid
erDiagram
    users ||--o{ auth_sessions : "로그인"
    users ||--o{ push_tokens : "푸시"
    users ||--o{ user_consents : "동의 이력"
    users ||--o| github_connections : "GitHub 연결"
    users ||--o{ activity_days : "잔디"
    users ||--o{ projects : ""
    users ||--o{ applications : ""
    users ||--|| resumes : ""
    users ||--o{ submission_resumes : "제출용 이력서"
    applications |o--o| submission_resumes : "낼 이력서"

    project_categories ||--o{ projects : "분류"
    projects ||--o{ project_repos : "레포"
    projects ||--o{ chat_rooms : "대화방"
    projects ||--o{ daily_answers : "오늘의 질문 답"
    projects ||--o{ experience_cards : "카드"
    projects ||--o{ github_runs : "레포 분석"
    projects ||--o{ github_drafts : "찾은 작업"

    experience_cards ||--o{ card_competencies : ""
    competencies ||--o{ card_competencies : ""

    chat_rooms ||--o{ chat_messages : ""
    github_runs |o--o{ github_drafts : "처음 찾은 분석"
    experience_cards |o--o{ github_drafts : "만든 카드"

    applications ||--o{ essay_questions : "자소서 문항"
    applications ||--o{ interview_questions : "면접 질문"
    essay_questions ||--o{ essay_question_cards : ""
    experience_cards ||--o{ essay_question_cards : ""
    essay_questions ||--o{ essay_question_competencies : ""
    interview_questions }o--o| experience_cards : "답에 쓸 카드"
    interview_questions ||--o{ interview_question_competencies : ""
    competencies ||--o{ essay_question_competencies : ""
    competencies ||--o{ interview_question_competencies : ""

    resumes ||--o{ resume_entries : ""
    resume_entries }o--o| projects : "가져온 프로젝트"
    resume_entries ||--o{ resume_bullets : ""
    resume_bullets }o--o| experience_cards : "이력서 한 줄"
```

**큰 줄기**: 계정 → 프로젝트 → (레포 · 대화방 · 오늘의 질문 답 · 경험 카드) → 꺼내 쓰기(마스터 이력서 · 제출용 이력서 · 지원 기업).
대화방과 카드는 서로 묶이지 않는다. AI의 답에 바꾼 카드 id가 적힐 뿐이다. 그래서 대화방을 지워도 카드는 남고, 카드를 지워도 대화방은 남는다.

## 2. 계정

로그인은 **카카오 하나**다. 비밀번호·이메일 인증은 없다. GitHub는 로그인 수단이 아니라 레포를 읽는 연결이다(3장).

### `users`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| kakao_id | bigint **NOT NULL UNIQUE** | 카카오 회원번호. 계정을 찾는 유일한 열. 개발용 계정은 음수 |
| email | text? | 카카오 선택 동의로 받는다. 없어도 모든 기능을 쓴다. 유일 제약 없음 |
| name | varchar(20) **NOT NULL** | 처음엔 카카오 닉네임. 설정에서 바꾼다. 이력서에 찍히는 이름은 `resumes.name` |
| target_job | varchar(30)? | 목표 직무. 온보딩(건너뛸 수 있음)·설정에서 직무 7개 중에 고르거나 직접 적는다. AI 질문의 맥락 |
| onboarded_at | timestamptz? | 비어 있으면 온보딩으로 보낸다 |
| created_at / updated_at | timestamptz | |

- 마케팅 수신은 동의 이력(`user_consents`)에서 읽는다.
- **탈퇴**: 카카오 재인증 → 안내 확인 → `users` 행을 지우면 모든 데이터가 CASCADE로 지워진다. 같은 요청에서 카카오 연결 끊기(unlink)를 부른다.

### `auth_sessions` — 로그인 유지
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| token_hash | bytea **UNIQUE** | 무작위 토큰의 해시. 원문은 저장하지 않는다 |
| client | enum(`web`,`ios`,`android`) | |
| device_label | varchar(60) | 설정의 「로그인한 기기」에 보이는 이름. 로그인할 때 브라우저·앱 정보에서 만든다(「Chrome · macOS」, 「vita 앱 · iPhone」) |
| created_at / last_used_at | timestamptz | |
| expires_at | timestamptz | 쓰지 않으면 웹 30일, 앱 90일 뒤 만료. 쓸 때마다 연장 |

- 로그아웃 = 그 행 삭제. 「모든 기기에서 로그아웃」 = 그 계정의 행 모두 삭제. 설정의 「로그인한 기기」에서 다른 기기의 행만 골라 지울 수도 있다.
- 기기는 `device_label`로만 알아본다. 브라우저 정보 원문(`user_agent`)과 `ip`는 저장하지 않는다(개인정보를 늘리지 않는다).

### `push_tokens` — 앱 푸시
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| platform | enum(`ios`,`android`) | |
| token | text **UNIQUE** | FCM/APNs 토큰. 같은 기기에 다른 계정으로 로그인하면 그 계정으로 옮긴다 |
| created_at / last_seen_at | timestamptz | |

- 로그아웃하면 그 기기의 토큰을 지운다. 마케팅은 앱 푸시로만, 08–21시(한국 시간)에만 보낸다.

### `user_consents` — 약관·수신 동의 이력 (덧붙이기만)
| 열 | 형 | 설명 |
|---|---|---|
| id | bigint **PK** | |
| user_id | uuid FK→users CASCADE | |
| kind | enum(`terms`,`privacy`,`marketing`) | 이용약관(필수) · 개인정보 수집·이용(필수) · 마케팅 수신(선택) |
| version | varchar(20) | 약관 버전 |
| agreed | boolean | 동의 / 철회 |
| created_at | timestamptz | |

- 고치지 않고 행을 더한다. 지금 상태는 kind마다 가장 최근 행. 인덱스 `(user_id, kind, created_at desc)`.
- 설정의 마케팅 수신 토글이 `marketing` 행을 더한다. 동의한 지 2년이 지나면 수신 동의 여부를 알린다.

## 3. 프로젝트와 GitHub

### `project_categories` — 고정 13개
| 열 | 형 | 설명 |
|---|---|---|
| id | smallint **PK** | 표시 순서 |
| code | varchar **UNIQUE** | 영문 고정 키 |
| name | varchar | 화면 이름 |

| id | code | 이름 | id | code | 이름 |
|---|---|---|---|---|---|
| 1 | `job` | 직장 | 8 | `study` | 스터디 및 교육 |
| 2 | `intern` | 인턴 | 9 | `side` | 사이드 프로젝트 |
| 3 | `part_time` | 아르바이트 | 10 | `volunteer` | 봉사 활동 |
| 4 | `contest` | 공모전 및 대회 | 11 | `abroad` | 해외 경험 |
| 5 | `external` | 대외활동 | 12 | `startup` | 창업 및 프리랜서 |
| 6 | `club` | 동아리 | 13 | `etc` | 기타 |
| 7 | `academic` | 학업 | | | |

### `projects`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| category_id | smallint **NOT NULL** FK→project_categories | 직접 고른다. 기본값 없음 |
| title | varchar(50) **NOT NULL** | GitHub에서 가져오면 먼저 고른 레포의 `소유자/이름`이 들어가고 고칠 수 있다 |
| summary | varchar(200) default '' | 프로젝트 개요(선택) |
| details | jsonb **NOT NULL** default '{}' | 카테고리별 추가 항목(아래) |
| tech_stack | varchar(300) **NOT NULL** default '' | 기술 스택(선택). 입력한 글 그대로. 이력서에 가져온 항목에도 보인다 |
| period_start | date **NOT NULL** | 시작일. 기본값 없음. 오늘이나 그 전만 받는다(서버가 검사한다. 날짜 고르기도 오늘까지만) |
| period_end | date? | 종료일. 비어 있으면 진행 중 |
| archived_at | timestamptz? | 값이 있으면 보관함에 있다 |
| created_at / updated_at | timestamptz | `updated_at`은 프로젝트나 그 안의 카드가 바뀔 때 갱신한다(목록 순서) |

- CHECK `period_end IS NULL OR period_end >= period_start`.
- **상태는 계산한다**: `period_end`가 있고 오늘 이하면 완료, 아니면 진행 중. 「프로젝트 완료」는 `period_end`를 오늘로, 「다시 진행하기」는 비운다. 종료일을 미래로 적어 두면 그날부터 완료다.
- **개요·기술 스택 자동 채우기**: 레포를 연결하면(새 프로젝트 포함) AI가 레포를 읽어 **비어 있는 것만** 채운다. 여러 레포면 개요는 처음 찾은 것, 기술 스택은 모두 합쳐 `, `로 이어 적고 300자를 넘지 않게 한다. 그 뒤로는 사용자가 고친다.
- 인덱스 `(user_id, archived_at, period_end, updated_at)` — 목록 순서(9장).

**`details` 키** — 모두 선택. 서버가 카테고리에 맞는 키만 받는다. 카테고리를 바꿔 저장하면 새 카테고리에 없는 키는 지운다.

| 카테고리 | 키 |
|---|---|
| 직장 · 인턴 | `company` 회사명, `job` 직무명 |
| 아르바이트 | `workplace` 근무처, `task` 담당업무 |
| 공모전 및 대회 | `host` 주최 기관, `team`, `teamSize`, `award` 수상명 |
| 대외활동 | `host`, `team`, `teamSize` |
| 동아리 | `club` 동아리명 |
| 학업 | `school` 학교명, `major` 전공 |
| 스터디 및 교육 | `edu` 교육 기관, `team`, `teamSize` |
| 사이드 프로젝트 | `team`, `teamSize`, `link` 결과물 링크(http/https) |
| 봉사 활동 | `place` 봉사 기관, `hours` 봉사 시간(1 이상 정수) |
| 해외 경험 | `country` 국가 |
| 창업 및 프리랜서 | `team`, `teamSize` |
| 기타 | 없음 (`{}`) |

- `team`은 `'solo'`(개인) 또는 `'team'`(팀). `teamSize`는 `team='team'`일 때만 저장하고 2 이상 정수. 글 항목은 50자까지.

### `project_repos` — 프로젝트에 연결한 레포 (프로젝트 1 : N)
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | 유일 제약용 |
| project_id | uuid FK→projects CASCADE | |
| repo_github_id | bigint **NOT NULL** | GitHub 레포의 숫자 id. 이름이 바뀌어도 같은 레포 |
| repo_owner / repo_name | varchar | 지금 이름. 분석할 때마다 갱신 |
| default_branch | varchar | 분석할 브랜치 |
| linked_at | timestamptz | |
| analyzed_at | timestamptz? | 마지막으로 읽은 시각. 다음 분석은 이 시각 뒤에 갱신된 PR만 읽는다 |
| analyzed_sha | varchar(40)? | 마지막으로 읽은 기본 브랜치의 최신 커밋. 다음 분석은 이 커밋 뒤의 커밋만 읽는다 |

- **UNIQUE (user_id, repo_github_id)** — 한 레포는 계정 안에서 프로젝트 하나에만(보관한 프로젝트 포함). 레포 고르는 화면은 이미 연결된 레포를 흐리게 보이고 막는다(「모여봄」에 연결됨 / 보관함의 「모여봄」에 연결됨). UNIQUE는 안전장치다.
- 연결을 풀면 이 행과, 그 레포에서 찾았지만 카드가 되지 않은 작업(`github_drafts`)을 지운다. 카드, 근거, 카드가 된 작업은 남는다(다시 연결해 처음부터 읽어도 같은 카드를 또 만들지 않게).
- **어디까지 읽었는지**: `analyzed_sha`·`analyzed_at`은 레포 분석이 끝날 때 바꾼다.

### `github_connections` — 계정의 GitHub 연결 (계정 1 : 0..1)
**GitHub App**으로 레포를 읽을 권한만 받는다(코드·커밋, PR, 메타데이터 읽기). 인증과 연결은 GitHub 연결 화면(`#/github`)에서만 하고, 다른 화면은 불러온 목록에서 레포를 고르기만 한다.

| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid **PK** FK→users CASCADE | |
| github_id | bigint | GitHub 숫자 id. 다른 vita 계정이 같은 GitHub를 연결해도 막지 않는다 |
| login | varchar | 지금 GitHub 아이디 |
| access_token_enc / refresh_token_enc | bytea | 암호화한 사용자 토큰 |
| token_expires_at | timestamptz | 만료되면 refresh token으로 새로 받고, 그것도 만료면 다시 인증하게 한다 |
| directory | jsonb | 읽을 수 있는 레포 목록 캐시 `{owners:[{login, type, name, installation_id?, source?:'contributed', repos:[{github_id, owner, name, url, description, language, pushed_at, fork}]}], warnings:[]}` |
| fetched_at | timestamptz | 목록을 마지막으로 불러온 때 |

- 읽을 수 있는 레포는 사용자가 vita 설치에서 고른 레포(비공개 포함)와 기여한 공개 레포다. 설치(installation)는 GitHub가 원본이라 테이블로 두지 않고 `directory`에 담는다.
- 목록은 GitHub 연결 화면이나 레포 고르는 창을 열 때, GitHub에서 레포를 추가하고 돌아왔을 때 새로 불러온다. 저장해 둔 목록을 먼저 보여 준다.
- 연결 해제: 토큰을 GitHub에서 폐기하고 이 행만 지운다. 프로젝트의 레포 연결과 카드는 남는다. GitHub의 앱 설치는 건드리지 않는다.
- 사용자가 GitHub에서 레포를 빼면 그 레포는 읽지 못한다. 연결은 남기고, 분석할 때 「레포를 읽지 못했어요」로 알린다.

### `github_runs` — 레포 분석 작업
화면을 떠나도 이어지는 서버 작업이다. 프로젝트 화면의 「GitHub로 경험 카드 만들기」가 만든다. 찾은 작업은 이 행이 아니라 프로젝트의 `github_drafts`에 쌓인다.

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid FK→projects CASCADE | |
| scope | jsonb | 이번에 읽은 범위 `[{repo_github_id, from_sha?, to_sha, full}]`. `full`이면 처음부터 읽었다 |
| status | enum(`running`,`error`,`done`) | |
| step | smallint | 0–4: 레포 정보 → 커밋·PR → 파일 구조 → 코드 → 경험 카드로 정리 |
| commit_count / pr_count | int? | **이번에 새로 읽은** 커밋·PR 수. 읽기 전이면 비어 있다 |
| error | text? | |
| started_at / finished_at | timestamptz / timestamptz? | |

- **무엇을 읽나** (레포마다):
  1. `analyzed_sha`가 비어 있다(새로 연결한 레포) → 처음부터 읽는다.
  2. `analyzed_sha`가 기본 브랜치에 없다(force push·rebase) → 처음부터 읽는다.
  3. 최신 커밋이 `analyzed_sha`와 같고 `analyzed_at` 뒤로 갱신된 PR도 없다 → 읽지 않는다. AI를 부르지 않고 바로 `done`(개수 0)이 된다.
  4. 그 밖에는 `analyzed_sha` 뒤의 커밋과 `analyzed_at` 뒤에 갱신된 PR만 읽는다. PR을 번호가 아니라 시각으로 보는 것은 예전에 연 PR이 나중에 병합될 수 있어서다.
- 읽을 게 없어도 행을 만든다. 화면이 「새로 생긴 커밋이 없어요」를 보여 주기 위해서다.
- 새 부분만 읽을 때는 그 프로젝트의 기존 작업 제목을 AI에게 함께 준다. 비슷한 작업을 또 만들지 않게 한다.
- 「다시 분석하기」(같은 코드를 처음부터 다시 읽기)는 없다.
- **레포 전체**를 대상으로 한다(내 커밋만 고르지 않는다). 병합하지 않고 닫은 PR과 봇의 커밋·PR은 뺀다.
- 「멈춤」은 `running`인데 작업이 살아 있지 않은 경우다(계산).

### `github_drafts` — 찾은 작업 (프로젝트 1 : N)
레포 분석이 찾은 경험 카드 후보다. 분석 회차가 아니라 **프로젝트에 쌓인다**.

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid FK→projects CASCADE | |
| repo_github_id | bigint | 찾은 레포 |
| draft_key | varchar | `gh:<repo_github_id>:<규칙 \| pr-N \| commit-sha>`. **서버가 출처로 붙인다. AI가 짓지 않는다.** PR이 있으면 PR 키를 먼저 쓴다(커밋 sha는 force push로 바뀔 수 있다) |
| found_run_id | uuid? FK→github_runs SET NULL | 처음 찾은 분석. 「작업 N개를 더 찾았어요」를 셀 때 쓴다 |
| title | varchar(50) | |
| payload | jsonb | `{star{situation,task,action,result}, competencies[], evidence{commits[],prs[],files[]}}`. **카드가 돼도 비우지 않는다** |
| made_card_id | uuid? FK→experience_cards **SET NULL** | 이 작업으로 만든 카드 |
| found_at | timestamptz | 목록 순서 |

- **UNIQUE (project_id, draft_key)** — 다시 읽어서 같은 작업이 또 나오면 더하지 않고 기존 것을 둔다. 한번 보인 작업의 제목과 내용이 분석할 때마다 바뀌지 않는다.
- **목록에 보이는 작업** = `made_card_id IS NULL`이고, 그 작업의 PR·커밋이 하나도 다른 카드의 근거가 아닌 것(보관한 카드도 센다). 카드를 만들면 `made_card_id`가 채워져 빠지고, 채팅에서 같은 PR·커밋을 근거로 붙인 카드가 있어도 빠진다. 뒤의 것은 저장하지 않고 계산한다(9장).
- 카드를 보관해도 카드가 있으니 빠져 있다. **카드를 지우면 `SET NULL`로 비워지고, 채팅에서 붙인 근거도 함께 없어져, 다시 분석하지 않아도 목록에 다시 보인다.** 근거에서 그 PR·커밋을 빼도 다시 보인다.
- 어떤 작업을 골라 두었는지는 저장하지 않는다(기기에만).
- 인덱스 `(project_id, found_at desc)`.

## 4. 경험 카드

**누가 무엇을 쓰나**
| 칸 | 만들 때 | 그 뒤 |
|---|---|---|
| 제목 | 대화·GitHub는 AI, 직접 만들기는 사용자 | 이야기가 쌓여 더 맞는 제목이 있으면 AI가 바꾼다 |
| STAR | 대화·GitHub 작업에서 AI가 채운다 | 대화하며 AI가 채운다. GitHub 근거가 있으면 코드로 알 수 있는 것은 묻지 않고 이유·결과를 묻는다. 모르는 수치는 지어내지 않고 빈칸 |
| 역량 | AI가 고른다(직접 만들기는 비어 있음) | 이야기에 더 맞는 역량이 있으면 AI가 바꾼다 |
| 이력서 한 줄 | 상황·행동·결과가 채워지면 AI가 쓴다(직접 만들기는 비어 있음) | 더 맞는 문장이 있으면 AI가 다시 쓴다 |
| 메모 | 비어 있음 | 사용자가 쓴다. AI는 사용자가 부탁했을 때만 고친다 |

**AI가 바꾸는 규칙은 하나다.**
- AI는 누가 마지막에 고쳤는지 보지 않고, 더 맞다고 판단한 값을 낸다. 사용자가 고친 칸도 마찬가지다.
- 묻지 않고 바로 고친다. 마음에 들지 않으면 「되돌려 줘」라고 말하거나 카드에서 직접 고친다(5장).
- 사용자가 카드에서 직접 고치거나 채팅으로 부탁하면 AI 판단과 상관없이 그대로 바뀐다.

그래서 칸마다 누가 정했는지 표시하는 열(잠금)이 없다.

### `experience_cards`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid **NOT NULL** FK→projects CASCADE | 반드시 한 프로젝트에 속한다 |
| title | varchar(50) **NOT NULL** | 비울 수 없다 |
| star_situation / star_task / star_action / star_result | text **NOT NULL** default '' | 장면 속 내 역할은 과제(T)에 쓴다 |
| resume_line | varchar(200) **NOT NULL** default '' | 명사형 종결. **마스터 이력서와 같은 문장을 공유하는 원본** |
| memo | text **NOT NULL** default '' | |
| evidence | jsonb **NOT NULL** default '{"commits":[],"prs":[],"files":[]}' | GitHub 근거(아래). 하나라도 있으면 카드에 GitHub 배지를 보인다 |
| archived_at | timestamptz? | 이 카드만 따로 보관했을 때 |
| created_at / updated_at | timestamptz | 카드의 어느 칸이든(역량·메모 포함) 바뀌면 `updated_at`도 바뀐다. AI가 읽은 뒤 카드가 바뀌었는지도 이 값으로 안다(5장) |

- **카드에 없는 것**: 기간·날짜·역할·한 줄 요약. 기간은 프로젝트에만 있고, 여러 프로젝트의 카드가 섞여 보이는 곳(경험 위키의 경험 카드, 홈의 최근 카드)에서 속한 프로젝트의 기간을 보여 준다.
- **보이는 카드** = `experience_cards.archived_at IS NULL AND projects.archived_at IS NULL`. 카드가 보이는 모든 곳에 프로젝트 이름이 붙으므로 목록은 늘 `projects`를 조인한다.
- 인덱스 `(user_id, updated_at desc)`, `(project_id, created_at desc)`.

### `competencies` — 고정 12개
| 열 | 형 | 설명 |
|---|---|---|
| id | smallint **PK** | 1–12, 표시 순서 |
| name | varchar **UNIQUE** | |
| description | text | 예: "원인을 찾고 해결책을 실행한 경험" |

| id | 이름 | id | 이름 | id | 이름 |
|---|---|---|---|---|---|
| 1 | 문제 해결력 | 5 | 커뮤니케이션 | 9 | 실행력 |
| 2 | 분석적 사고 | 6 | 의사결정 능력 | 10 | 도전정신 |
| 3 | 창의력 | 7 | 리더십 | 11 | 학습능력 |
| 4 | 기획력 | 8 | 추진력 | 12 | 협업능력 |

카드·자소서 문항·면접 질문이 모두 이 목록에서 최대 3개를 고른다. 역량마다 색은 두지 않는다.

### `card_competencies` — 카드 ↔ 역량
| 열 | 형 | 설명 |
|---|---|---|
| card_id | uuid FK→experience_cards CASCADE | **PK (card_id, competency_id)** |
| competency_id | smallint FK→competencies | |

- 카드당 최대 3개(서버가 지킨다). 최소는 없다.

### 근거 — `experience_cards.evidence`
GitHub 작업으로 카드를 만들 때 붙고, 채팅의 AI가 PR과 커밋을 넣고 뺄 수 있다(5장). 코드 줄(`files`)은 레포 분석으로 만든 카드에만 있다. 레포 연결을 풀거나 레포 이름이 바뀌어도 그대로 보이도록 레포 이름을 함께 남긴다.

`{commits[], prs[], files[]}`. 찾은 작업(`github_drafts.payload`)의 근거와 같은 모양이라, 카드를 만들 때 그대로 옮긴다. 순서는 배열 순서다.

| 묶음 | 키 |
|---|---|
| commits | repo_github_id, repo_full_name, sha, message(120자까지), committed_on, url |
| prs | repo_github_id, repo_full_name, number, title, state(`merged`·`open`), pr_on(병합한 날, 열려 있으면 연 날), url |
| files | repo_github_id, repo_full_name, commit_sha, path, line_start, line_end, highlight_lines[], url |

- 근거는 늘 카드와 함께 읽으므로 테이블로 나누지 않는다. 모양은 서버가 검사한다.
- **코드 원문은 저장하지 않는다.** 카드를 열면 `commit_sha`·`path`·줄 범위로 GitHub에서 그때 코드를 불러온다. 연결이 끊겼거나 레포를 읽을 수 없으면 「코드를 불러올 수 없어요」와 경로·링크만 보여 준다.

## 5. AI 채팅과 오늘의 질문

### `chat_rooms`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid **NOT NULL** FK→projects CASCADE | 한 프로젝트에 여러 개 |
| title | varchar(40)? | 비어 있으면 「새 채팅」. 첫 대화(내 말 + AI 답)가 끝나면 AI가 한 번 짓고, 그 뒤로는 사용자만 바꾼다. 카드 제목과 무관 |
| created_at / last_message_at | timestamptz | |

- 대화방 삭제: 메시지가 함께 지워지고 카드는 남는다.
- 인덱스 `(user_id, last_message_at desc)`.

### `chat_messages`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| chat_id | uuid FK→chat_rooms CASCADE | |
| sender | enum(`ai`,`me`) | |
| body | text **NOT NULL** | |
| tool_calls | jsonb? | `ai`만. 이 답을 하며 성공한 카드 변경 `[{tool, card_id, before, after}]`(아래). 바꾼 것이 없으면 비어 있다 |
| created_at | timestamptz | 방 안 순서 |

- 보낸 메시지는 고치지 않는다.
- 인덱스 `(chat_id, created_at)`.

`tool_calls`의 키:

| 키 | 설명 |
|---|---|
| tool | `update_card`(카드 고치기), `create_card`(카드 만들기) |
| card_id | FK가 아니다. 카드를 지워도 대화는 남는다 |
| before / after | 바뀐 칸만 `{title, star_situation, star_task, star_action, star_result, competencies[], resume_line, memo, evidence}`. 역량·근거처럼 값이 여러 개인 칸은 그 칸의 값을 통째로 담는다. `create_card`는 `before`가 `null`이고 `after`는 채운 칸 전부 |

- 서버가 도구를 실행할 때 적는다. AI가 쓰지 않는다. 실패한 변경, 카드 읽기, GitHub 목록과 읽기는 남기지 않는다.
- **다음 요청의 AI에게 주는 용도**다. 화면에는 보내지 않는다.

### AI가 답하는 방법
**요청마다 AI에게 주는 것**: 지시문, 사용자·프로젝트 정보, 그 프로젝트의 지금 카드 내용(메모·근거 포함), 연결된 레포 이름과 패널에서 펼친 카드, 이 방의 이전 대화(`tool_calls` 포함).

**도구는 다섯 개다.**

| 도구 | 하는 일 |
|---|---|
| 카드 읽기 | 카드의 지금 내용과 `updated_at` |
| 카드 만들기 | 이 프로젝트에 새 카드. 근거도 함께 넣을 수 있다 |
| 카드 고치기 | 카드 한 장의 제목·STAR·역량·이력서 한 줄·메모·근거. AI가 읽었을 때의 `updated_at`을 함께 보내고, 지금 값과 다르면 서버가 거절한다. AI는 다시 읽고 고친다 |
| GitHub 목록 | 프로젝트에 연결된 레포의 최근 PR 100개와 커밋 100개(번호나 sha·제목·작성자·날짜), README, 파일 경로 목록. 더 오래된 것은 날짜를 넘겨 본다 |
| GitHub 읽기 | PR 하나(본문·바뀐 코드·리뷰 댓글), 커밋 하나(메시지·바뀐 코드), 파일 하나 가운데 하나. 답 하나에 10번까지 |

- AI는 묻지 않고 바로 고친다. 카드 여러 장은 도구를 여러 번 부른다. 한 장이 실패해도 다른 카드의 변경은 남는다.
- `body`는 전부 AI가 쓴다. 도구 결과를 확인한 뒤에만 바꿨다고 말하고, 실패하면 다시 시도하거나 실패했다고 말한다.
- **되돌리기는 말로 한다**(「되돌려 줘」). AI가 이전 대화의 `tool_calls`에서 `before`를 보고 카드 고치기로 다시 넣는다. 따로 도구나 기록 테이블은 없다.
- 카드 삭제와 레포 전체 분석(`github_runs`)은 도구에 없다. 부탁하면 어느 화면에서 하는지 알려 준다.
- **GitHub 찾기**: 목록 API(`/pulls`, `/commits`, `git/trees`)만 쓰고 검색 API는 쓰지 않는다. 검색은 낱말로만 찾아서(「문서」와 「문서를」의 결과가 다르다), AI가 제목 목록을 보고 뜻으로 고르는 편이 낫다. 작성자를 함께 주는 것은 팀원이 올린 작업인지 알게 하려는 것이다. 팀원이 올린 PR·커밋도 막지 않고, AI가 사용자가 맡은 부분을 먼저 물어 그 부분만 카드에 적는다.
- **GitHub 읽기**는 잠금 파일과 자동 생성 파일을 빼고, 파일마다 길이를 제한한다. 읽은 내용은 DB에 저장하지 않고 `tool_calls`에도 남기지 않는다. 나중에 다시 필요하면 다시 읽는다.
- GitHub나 레포가 연결되지 않았거나 읽지 못하면 AI가 그렇게 말하고, 연결하는 화면을 글로 알려 준다.
- **근거 넣고 빼기**: AI는 PR 번호나 커밋 sha만 넘긴다(연결된 레포가 여럿이면 어느 레포인지도). 제목·날짜·링크는 서버가 GitHub에서 가져와 채운다. 없는 PR·커밋이거나 이 프로젝트에 연결되지 않은 레포면 거절한다.
- **화면이 받는 것**: 말풍선(`sender`, `body`, `created_at`)과 그 답이 바꾼 카드. 오른쪽 패널을 새로 그리고, 바뀐 칸은 화면이 갖고 있던 카드와 견줘 표시한다.
- 나중에 같은 도구를 MCP 서버로도 열 수 있게 도구를 채팅과 따로 둔다. MCP는 아직 만들지 않는다.

### `daily_answers` — 오늘의 질문 답 (프로젝트 1 : N)
대화가 아니라 하루 한 번 적는 기록이다. AI를 쓰지 않고, 답해도 응답이나 카드 변경이 없다. **답한 것만 저장한다.**

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid FK→projects CASCADE | |
| answered_on | date **NOT NULL** | 답한 날(한국 날짜) |
| question | text **NOT NULL** | 그때 받은 질문. 질문 목록이 바뀌어도 지난 답의 질문은 그대로 남는다 |
| answer | text **NOT NULL** | 1000자까지 |
| created_at / updated_at | timestamptz | |

- **UNIQUE (project_id, answered_on)** — 답은 프로젝트마다 하루 하나.
- **오늘의 질문은 계산한다**: 코드에 정해 둔 질문 목록에서 한국 날짜와 프로젝트 id로 하나를 고른다. 같은 날에는 같은 질문이다. 완료한 프로젝트는 지난 일을 떠올리게 하는 목록에서 고르므로, 답하기 전에 완료하거나 다시 진행하면 질문도 바뀐다. 보관한 프로젝트에는 묻지 않는다.
- 답을 저장할 때 서버가 그날의 질문을 계산해 함께 넣는다. 그날 안에는 `answer`를 고치거나 행을 지울 수 있고, 지우면 다시 답할 수 있다.
- 「지난 질문」은 오늘 전의 행을 `answered_on` 최근순으로 보여 준다.

### `activity_days` — 날마다 남긴 기록 수 (잔디)
| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid FK→users CASCADE | **PK (user_id, date)** |
| date | date | 한국 날짜 |
| count | int **NOT NULL** | 그날 남긴 기록 수 |

- **+1 하는 때**: 채팅에서 말을 보낼 때, 오늘의 질문에 답할 때, 대화가 아닌 곳(GitHub·직접 만들기)에서 카드를 만들 때(한 장에 1). 그 기록을 저장하는 트랜잭션에서 함께 올린다.
- **줄이지 않는다.** 대화방·카드·답·프로젝트를 지워도 꾸준히 한 기록은 남는다. 내용 없이 날짜와 횟수만 둔다. 탈퇴하면 지워진다.

## 6. 지원 기업

### `applications`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| company | varchar(40) **NOT NULL** | 기업 테이블은 두지 않는다(기업+직무 하나가 지원 하나) |
| job | varchar(50) **NOT NULL** | 직무 |
| status | enum(`preparing`,`applied`,`passed`,`failed`) | 칸반: 지원 준비 중 → 지원 완료 → 합격 / 불합격 |
| board_rank | int | 같은 칸 안 순서(끌어서 옮기기) |
| deadline | date? | |
| posting_url | text? | 채용공고 링크 |
| posting_text | text? | 공고 내용. 요구 역량과 면접 질문 추천은 이것으로 그때 계산한다 |
| memo | text **NOT NULL** default '' | |
| created_at / updated_at | timestamptz | |

- 인덱스 `(user_id, status, board_rank)`.

### `essay_questions` — 자소서 문항
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| application_id | uuid FK→applications CASCADE | |
| sort | int | |
| question | varchar(500) **NOT NULL** | |
| char_limit | int? | 글자 수 제한. 비우면 제한 없음(입력 기본값 800) |
| answer | text **NOT NULL** default '' | 본문 |
| memo | text **NOT NULL** default '' | |
| ai_draft | jsonb? | 마지막 「AI로 자소서 생성」 `{text, card_ids[]}`. 완료 판단에서 `[ ]`가 남았는지 볼 때 쓴다 |
| prev_answer / prev_ai_draft | text? / jsonb? | 생성 한 번 되돌리기 |

- `essay_question_cards` (question_id, card_id **PK 둘**, card_id FK CASCADE) — 고른 카드. **최대 3장**. 「AI로 자소서 생성」은 1장 이상이어야 한다.
- `essay_question_competencies` (question_id, competency_id **PK 둘**) — 핵심 역량, 최대 3개.

### `interview_questions` — 면접 질문
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| application_id | uuid FK→applications CASCADE | |
| sort | int | |
| question | varchar(200) **NOT NULL** | **UNIQUE (application_id, question)** |
| source | enum(`common`,`competency`,`essay`,`user`) | AI 추천 종류(공통 / 공고의 역량 / 자소서에 쓴 카드) / 직접 추가 |
| card_id | uuid? FK→experience_cards SET NULL | 답에 쓸 카드 하나 |
| memo | text **NOT NULL** default '' | |
| checked | boolean default false | 준비 끝 |

- `interview_question_competencies` (question_id, competency_id **PK 둘**) — 최대 3개.

## 7. 이력서

마스터 이력서는 계정마다 한 벌이고, 제출용 이력서는 마스터를 복사해 여러 개 만든다. 둘 다 `included`가 참인 것만 이력서에 보인다.

### `resumes` — 프로필 (계정 1 : 1)
| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid **PK** FK→users CASCADE | |
| name, headline, email, phone, github_url, blog_url | text **NOT NULL** default '' | 이력서에 찍히는 프로필. 계정 정보와 따로 고친다 |
| intro | text **NOT NULL** default '' | 자기소개 |
| updated_at | timestamptz | |

### `resume_entries` — 항목
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→resumes CASCADE | |
| section | enum(`project`,`career`,`activity`,`education`,`award`) | 프로젝트 / 경력 / 활동 / 학력·교육 / 수상·자격 |
| project_id | uuid? FK→projects CASCADE | 프로젝트·경력·활동은 경험 위키의 프로젝트를 가져온다 |
| title / org / role | text **NOT NULL** default '' | 가져올 때 프로젝트 이름·소속 기관·역할을 채우고 이력서에서 고친다. 수상은 `role`을 쓰지 않는다 |
| period_start / period_end | date? | 달 단위(그달 1일). 가져올 때 프로젝트 날짜의 달까지만 |
| included | boolean default true | |
| sort | int | |

- CHECK `(section IN ('education','award')) = (project_id IS NULL)` — 프로젝트·경력·활동은 직접 쓸 수 없고, 학력·수상은 직접 쓴다.
- **UNIQUE (user_id, project_id) WHERE project_id IS NOT NULL** — 한 프로젝트는 항목 하나로만.
- 기술 스택은 항목에 저장하지 않는다. 늘 `projects.tech_stack`을 보여 주고(비어 있으면 그 줄이 없다), 고치려면 프로젝트에서 고친다.

### `resume_bullets` — 항목 안의 줄
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| entry_id | uuid FK→resume_entries CASCADE | |
| card_id | uuid? FK→experience_cards CASCADE | 카드에서 고른 줄 |
| text | text? | 직접 쓴 줄에만. CHECK `(card_id IS NULL) <> (text IS NULL)` |
| included | boolean | 카드에서 가져온 줄은 처음에 꺼져 있다 |
| sort | int | |
| added_at | timestamptz | |

- **UNIQUE (entry_id, card_id)**.
- 카드 줄은 문장을 따로 갖지 않는다. 늘 `experience_cards.resume_line`을 보여 주고, 이력서에서 고치면 카드의 이력서 한 줄을 고친다.

### `submission_resumes` — 제출용 이력서 (계정 1 : N)
마스터 이력서를 복사해 회사에 맞게 고쳐 쓰는 이력서다. 문장을 글자로 갖고 있어서 **여기서 고쳐도 카드와 마스터는 바뀌지 않고, 카드와 마스터를 고쳐도 여기는 바뀌지 않는다.**

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| application_id | uuid? **UNIQUE** FK→applications SET NULL | 이 이력서를 낼 지원 기업. 연결하지 않아도 된다. 지원 하나에 이력서 하나 |
| name | varchar(40) **NOT NULL** | 「네이버 백엔드」. 지원 기업에서 만들면 기업과 직무로 채우고 고칠 수 있다 |
| content | jsonb **NOT NULL** | 이력서 전체 `{profile, entries[{section, title, org, role, tech_stack, period_start, period_end, included, bullets[{text, included}]}]}`. 순서는 배열 순서 |
| created_at / updated_at | timestamptz | |

- **만들기**: 그때의 마스터를 통째로 복사한다. 카드 줄은 카드의 이력서 한 줄을 글자로 굳혀 넣고, 문장이 빈 카드는 뺀다. 프로젝트의 기술 스택도 그때의 글을 항목에 넣는다. 마스터에서 꺼 둔 것도 `included=false`로 함께 복사해, 회사에 맞춰 다시 켤 수 있다.
- 카드나 프로젝트를 가리키는 id는 담지 않는다. 그래서 프로젝트·카드를 지우거나 보관해도 제출용 이력서는 그대로다.
- 이력서 하나를 통째로 읽고 저장하며 안의 줄을 따로 찾을 일이 없어서, 테이블로 나누지 않고 `jsonb`로 둔다.
- 인덱스 `(user_id, updated_at desc)`.

## 8. 지우기와 보관

| 이렇게 하면 | 함께 지워지거나 끊기는 것 | 남는 것 |
|---|---|---|
| 프로젝트 삭제 | 레포 연결·대화방·메시지·오늘의 질문 답·카드(따로 보관한 카드 포함)·근거·분석 작업·이력서 항목 | 지원 기업, 제출용 이력서. 그 카드를 쓰던 자소서 선택은 빠지고 면접 `card_id`는 비워진다 |
| 프로젝트 보관 | 숨김: 대화방·오늘의 질문 답·카드. 끊음: 그 카드들의 자소서 선택·이력서 줄 삭제, 면접 `card_id` 비움, 그 프로젝트의 이력서 항목 삭제 | 찾은 작업의 만든 카드 연결, 레포 연결 |
| 프로젝트 꺼내기 | 대화방·오늘의 질문 답·카드가 돌아온다(따로 보관한 카드는 보관함에 남는다) | 끊은 연결은 돌아오지 않는다 |
| 카드 보관 | 숨김: 그 카드. 끊음: 자소서 선택·이력서 줄 삭제, 면접 `card_id` 비움 | 찾은 작업의 만든 카드 연결 |
| 카드 꺼내기 | 원래 프로젝트로 돌아온다. 프로젝트도 보관 중이면 함께 꺼낼지 묻는다 | 끊은 연결은 돌아오지 않는다 |
| 카드 삭제 | 역량·근거·자소서 선택·이력서 줄 | 면접 `card_id`·찾은 작업의 `made_card_id`는 `SET NULL`(그 작업이 목록에 다시 보인다). 대화방과 메시지 |
| 대화방 삭제 | 메시지 | 카드 |
| 지원 기업 삭제 | 문항·질문과 그 연결 | 카드, 제출용 이력서(`application_id`만 비워진다) |
| 제출용 이력서 삭제 | 그 이력서 | 카드, 마스터 이력서, 지원 기업 |
| 레포 연결 풀기 | `project_repos` 행, 그 레포에서 찾았지만 카드가 되지 않은 작업 | 카드와 근거, 카드가 된 작업 |
| GitHub 연결 해제 | `github_connections` 행 | 레포 연결, 카드와 근거 |
| 탈퇴 | 전부 | — |

- 무엇을 지워도 잔디(`activity_days`)는 줄지 않는다. 탈퇴할 때만 지워진다.
- 이력서·자소서·면접에 연결된 카드가 있으면, 보관하거나 지우기 전에 연결이 끊긴다고 확인을 받는다.
- 보관은 `archived_at`을 채우고, 위의 "끊음"을 같은 트랜잭션에서 한다. 꺼내기는 `archived_at`을 비우기만 한다.

## 9. 저장하지 않는 것

**계산하는 값**
| 값 | 계산 |
|---|---|
| 프로젝트 상태 | 완료 = `period_end` ≤ 오늘 |
| 프로젝트 목록 순서 | 진행 중(`updated_at` 최근순) → 완료(`period_end` 최근순). 경험 위키·AI 채팅·이력서 가져오기가 같다. 타임라인은 시작일 순서 |
| 카드 목록 순서 | `updated_at` 최근순. AI 채팅 오른쪽 패널만 `created_at` 최근순, 타임라인은 `created_at` 오래된 순 |
| 대화방 목록 순서 | `last_message_at` 최근순 |
| 카드 미리보기 | 이력서 한 줄, 비어 있으면 상황(S)의 앞부분 |
| 오늘의 질문 | 한국 날짜와 프로젝트 id로 정해 둔 목록에서 고른다(5장) |
| 오늘의 질문에 답했는지 | 오늘 날짜의 `daily_answers` 행이 있는지. 홈 「오늘의 질문 답하기」가 진행 중이고 아직 답하지 않은 프로젝트로 먼저 보낸다 |
| 연속 기록일 · 1년 동안 기록한 날 | `activity_days`의 행으로 센다 |
| 홈 내 역량 | 역량마다 그 역량이 붙은 보이는 카드 수 |
| 자소서 완료 | 본문이 있고, `ai_draft`의 `[ ]`가 본문에 남지 않고, 글자 수 안 |
| 준비도 | (완료한 문항 / 전체 문항 + 준비 끝 질문 / 전체 질문) / 2. 없는 쪽은 0 |
| 마감 D-day | `deadline` − 오늘 |
| 공고의 요구 역량 | `posting_text`에서 그때 계산 |
| 이미 카드에 담긴 찾은 작업 | `made_card_id`가 비어 있어도, 그 작업의 PR·커밋이 어떤 카드의 `evidence`에 있으면 목록에서 숨긴다 |
| 이번에 새로 찾은 작업 | `github_drafts.found_run_id`가 그 분석인 것 |

**GitHub에서 그때 불러오는 것** (DB에 두지 않는다)
- 코드 원문. 카드 화면에서 근거에 해당하는 것만 불러온다.
- 채팅의 AI가 보는 PR·커밋 목록, README, 파일 경로, PR 본문, 바뀐 코드, 리뷰 댓글, 파일 내용. 답할 때마다 불러온다.

**기기에만 두는 것** (웹 localStorage, 앱 로컬 저장소)
- 타임라인·AI 채팅 목록의 접힌 상태, 패널 너비
- AI 채팅 오른쪽 패널에서 펼친 카드. 메시지를 보낼 때 그 카드 id를 함께 보내, AI가 「제목을 …로 바꿔 줘」 같은 말에 쓴다
- 쓰다 만 입력, 찾은 작업 목록에서 골라 둔 것

## 10. 정하지 않은 것

| # | 질문 | 지금 |
|---|---|---|
| 1 | 레포 전체 요약(모듈 구조, 주요 기술 결정)을 저장해 모든 대화방의 AI가 쓰게 할지 | 저장하지 않는다. 찾은 작업과 카드만 쓴다. 두려면 `project_repos.digest`에 AI가 쓴 요약을 두고, 「코드 원문은 저장하지 않는다」 원칙과 GitHub 연결을 끊을 때 지울지를 함께 정한다 |
| 2 | vita의 분석이 좋아졌을 때 이미 읽은 레포를 다시 읽을지 | 다시 읽지 않는다. 필요해지면 `project_repos`에 읽은 분석의 버전을 두고, 버전이 오르면 다음 분석을 처음부터 한다(키가 같으면 더하지 않는다) |

## 11. 프로토타입과 다른 점

프로토타입(`prototype/js/core.js`, 저장 키 `rewrite-proto-v27`)은 계정마다 JSON 하나를 localStorage에 둔다. 서버가 없어서 생기는 차이(카카오 모의 창, 공개 API로 GitHub 읽기, 레포를 `소유자/이름`으로 구분, 코드 원문 저장, 예시 계정)는 빼고, **기획과 다르게 움직이는 것**만 적는다.

| 기획 (이 문서) | 프로토타입 |
|---|---|
| 프로젝트 상태는 계산한다 | `status`를 저장하고 불러올 때 고친다 |
| 분석 회차를 `github_runs`에 남긴다 | 회차를 따로 저장하지 않는다 |
| AI가 역량의 `description`과 문맥을 보고 역량을 고른다 | 역량마다 정해 둔 낱말(`hints`)이 글에 있으면 그 역량을 고른다 |
| 답을 어느 카드의 어느 칸에 담을지 AI가 앞의 질문과 답을 읽고 그때그때 정한다. 여러 칸을 한 번에 묻거나 어느 칸도 아닌 질문을 할 수도 있다 | 한 번에 한 칸씩 묻고 그 카드와 칸을 메시지에 남긴다(`msg.card`, `msg.stage`). 답은 그 칸과 답에 있는 낱말로 정한다 |
| 한 말에 든 이야기를 AI가 읽고 카드 여러 장에 나눠 담는다 | 「다른 이야기인데,」로 여는 문장은 새 카드로, 다른 카드의 제목과 낱말이 꽤 겹치는 문장은 그 카드로 나눈다 |
| 부탁인지, 담을 이야기인지, 무엇을 되돌릴지 AI가 대화와 `tool_calls`를 읽고 판단한다 | 정해 둔 말투로 가린다. 「되돌려 줘」는 그 방에서 마지막으로 카드를 바꾼 답만 되돌리고, 그 뒤에 사용자가 고친 칸은 그대로 둔다 |
| 새 이야기를 시작했는지, 제목을 AI가 다시 지어도 되는지 AI가 대화를 읽고 판단한다 | 「다른 이야기 할게요」에 답한 메시지(`msg.fresh`)와 대화로 만든 카드(`auto`)에 표시를 남긴다 |
| 카드 고치기가 `updated_at`을 견주어 거절하고, AI가 다시 읽는다 | 브라우저 안에서 읽고 바로 고쳐서 어긋날 일이 없다. 확인하지 않는다 |
| 화면은 말풍선과 바뀐 카드만 받고, 바뀐 칸은 갖고 있던 카드와 견준다 | 대화가 브라우저에 있어 메시지의 `toolCalls`에서 바뀐 카드와 칸을 읽는다 |
| 채팅의 AI가 제목 목록을 읽고 뜻으로 후보를 고른다 | 연결한 GitHub 아이디가 올린 PR(없으면 커밋) 가운데 아직 카드에 없는 것을 새것부터 5개 꼽는다. 「… 관련」이라고 하면 제목에 그 낱말이 있는 것만, 카드에 맞는 PR은 낱말이 두 개 이상 겹치는 것만 고른다. 꼽은 후보는 메시지(`msg.picks`)에 남겨 「1번, 2번만」을 알아듣는다 |
| 팀원이 올린 PR·커밋도 막지 않는다. 사용자가 맡은 부분을 먼저 묻고 그 부분만 카드에 적는다 | 팀원이 올린 것은 후보로 꼽지 않고, 카드로 만들어 달라고 하면 만들지 않고 직접 한 부분을 들려 달라고 한다. 있는 카드의 근거로는 묻지 않고 붙인 뒤, 본인이 한 부분만 적어 달라고 한다 |
| GitHub 목록에 README와 파일 경로가 있고 더 오래된 것도 본다. GitHub 읽기는 바뀐 코드·리뷰 댓글·파일도 읽는다 | 최근 PR·커밋 100개의 목록만 보고, PR 제목·본문과 커밋 메시지만 읽는다 |
| 근거는 PR·커밋마다 레포를 적는다 | 근거 하나에 레포 하나만 담는다. 다른 레포의 PR은 그 카드에 붙이지 못한다고 답한다 |
