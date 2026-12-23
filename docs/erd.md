# vita 데이터 구조 (ERD)

> 기준: [requirements.md](requirements.md). 이 문서는 기획을 따른다.
> 실제 서버의 관계형 DB(PostgreSQL)를 그린다.
> 채팅의 AI가 답하는 방법은 [ai-chat.md](ai-chat.md), 프로토타입이 기획과 다르게 움직이는 곳은 [prototype-differences.md](prototype-differences.md)에 있다.

## 0. 공통 규칙

- **PK는 `uuid`**, 시각은 `timestamptz`, 날짜는 `date`. 순서가 의미 없는 기록용 테이블만 `bigint`.
- **"오늘"은 한국 시간(Asia/Seoul)** 이다. 오늘의 질문, 잔디, 마감 D-day, 프로젝트 완료 판단이 모두 한국 날짜를 쓴다.
- **계정마다 나뉜다.** 최상위 테이블과 프로젝트에 바로 딸린 테이블에는 `user_id`를 두어 조회·권한·탈퇴를 한 열로 처리한다. 그보다 아래 테이블은 부모를 거친다.
- **계산할 수 있는 값은 저장하지 않는다**([9장](#9-저장하지-않는-것)).
- **지우기와 보관**은 [8장](#8-지우기와-보관)에 모았다.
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
대화방과 카드는 서로 묶이지 않는다. AI의 답에 바꾼 카드 id가 적힐 뿐이다.

## 2. 계정

로그인은 **카카오 하나**다. 비밀번호·이메일 인증은 없다.

### `users`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| kakao_id | bigint **NOT NULL UNIQUE** | 카카오 회원번호. 계정을 찾는 유일한 열. 개발용 계정은 음수 |
| email | text? | 카카오 선택 동의로 받는다. 유일 제약 없음 |
| name | varchar(20) **NOT NULL** | 처음엔 카카오 닉네임 |
| target_job | varchar(30)? | 목표 직무. 직무 7개 중에 고르거나 직접 적는다. AI 질문의 맥락 |
| onboarded_at | timestamptz? | 비어 있으면 온보딩으로 보낸다 |
| created_at / updated_at | timestamptz | |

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

- 로그아웃은 그 기기의 행을, 「모든 기기에서 로그아웃」은 그 계정의 행을 모두 지운다.
- 기기는 `device_label`로만 알아본다. 브라우저 정보 원문(`user_agent`)과 `ip`는 저장하지 않는다(개인정보를 늘리지 않는다).

### `push_tokens` — 앱 푸시
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| platform | enum(`ios`,`android`) | |
| token | text **UNIQUE** | FCM/APNs 토큰. 같은 기기에 다른 계정으로 로그인하면 그 계정으로 옮긴다 |
| created_at / last_seen_at | timestamptz | |

- 로그아웃하면 그 기기의 토큰을 지운다.

### `user_consents` — 약관·수신 동의 이력 (덧붙이기만)
| 열 | 형 | 설명 |
|---|---|---|
| id | bigint **PK** | |
| user_id | uuid FK→users CASCADE | |
| kind | enum(`terms`,`privacy`,`marketing`) | 이용약관(필수) · 개인정보 수집·이용(필수) · 마케팅 수신(선택) |
| version | varchar(20) | 약관 버전 |
| agreed | boolean | 동의 / 철회 |
| created_at | timestamptz | |

- 지금 상태는 kind마다 가장 최근 행이다.
- 인덱스 `(user_id, kind, created_at desc)`.
- 마케팅 수신에 동의한 지 2년이 지나면 수신 동의 여부를 알린다.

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
| category_id | smallint **NOT NULL** FK→project_categories | 기본값 없음 |
| title | varchar(50) **NOT NULL** | 프로젝트 이름 |
| summary | varchar(200) default '' | 프로젝트 개요(선택) |
| details | jsonb **NOT NULL** default '{}' | 카테고리별 추가 항목(아래) |
| tech_stack | varchar(300) **NOT NULL** default '' | 기술 스택(선택). 입력한 글 그대로 |
| period_start | date **NOT NULL** | 시작일. 기본값 없음. 오늘이나 그 전만 받는다(서버가 검사한다) |
| period_end | date? | 종료일. 비어 있으면 진행 중 |
| archived_at | timestamptz? | 값이 있으면 보관함에 있다 |
| created_at / updated_at | timestamptz | `updated_at`은 프로젝트나 그 안의 카드가 바뀔 때 갱신한다(목록 순서) |

- CHECK `period_end IS NULL OR period_end >= period_start`.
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
| analyzed_at | timestamptz? | 마지막으로 읽은 시각. 레포 분석이 끝날 때 바꾼다 |
| analyzed_sha | varchar(40)? | 마지막으로 읽은 기본 브랜치의 최신 커밋. `analyzed_at`과 함께 바꾼다 |

- **UNIQUE (user_id, repo_github_id)** — 한 레포는 계정 안에서 프로젝트 하나에만(보관한 프로젝트 포함).
- 다음 분석이 어디부터 읽는지는 `github_runs`에 있다.

### `github_connections` — 계정의 GitHub 연결 (계정 1 : 0..1)
**GitHub App**으로 레포를 읽을 권한만 받는다(코드·커밋, PR, 메타데이터 읽기).

| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid **PK** FK→users CASCADE | |
| github_id | bigint | GitHub 숫자 id. 다른 vita 계정이 같은 GitHub를 연결해도 막지 않는다 |
| login | varchar | 지금 GitHub 아이디 |
| access_token_enc / refresh_token_enc | bytea | 암호화한 사용자 토큰 |
| token_expires_at | timestamptz | 만료되면 refresh token으로 새로 받고, 그것도 만료면 다시 인증하게 한다 |
| directory | jsonb | 읽을 수 있는 레포 목록 캐시 `{owners:[{login, type, name, installation_id?, source?:'contributed', repos:[{github_id, owner, name, url, description, language, pushed_at, fork}]}], warnings:[]}` |
| fetched_at | timestamptz | 목록을 마지막으로 불러온 때 |

- 설치(installation)는 GitHub가 원본이라 테이블로 두지 않고 `directory`에 담는다.
- 사용자가 GitHub에서 레포를 빼면 그 레포는 읽지 못한다. 연결은 남기고, 분석할 때 「레포를 읽지 못했어요」로 알린다.

### `github_runs` — 레포 분석 작업
화면을 떠나도 이어지는 서버 작업이다. 프로젝트 화면의 「GitHub로 경험 카드 만들기」가 만든다.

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
- 읽을 게 없어도 행을 만든다. 화면에 「새로 생긴 커밋이 없어요」를 보여 주기 위해서다.
- 새 부분만 읽을 때는 그 프로젝트의 기존 작업 제목을 AI에게 함께 준다. 비슷한 작업을 또 만들지 않게 한다.
- **레포 전체**를 대상으로 한다. 병합하지 않고 닫은 PR과 봇의 커밋·PR은 뺀다.

### `github_drafts` — 찾은 작업 (프로젝트 1 : N)
레포 분석이 찾은 경험 카드 후보다. 분석 회차가 아니라 **프로젝트에 쌓인다**.

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid FK→projects CASCADE | |
| repo_github_id | bigint | 찾은 레포 |
| draft_key | varchar | `gh:<repo_github_id>:<규칙 \| pr-N \| commit-sha>`. **서버가 출처로 붙인다. AI가 짓지 않는다.** PR이 있으면 PR 키를 먼저 쓴다(커밋 sha는 force push로 바뀔 수 있다) |
| found_run_id | uuid? FK→github_runs SET NULL | 처음 찾은 분석 |
| title | varchar(50) | |
| payload | jsonb | `{star{situation,task,action,result}, competencies[], evidence{commits[],prs[],files[]}}`. **카드가 돼도 비우지 않는다** |
| made_card_id | uuid? FK→experience_cards **SET NULL** | 이 작업으로 만든 카드 |
| found_at | timestamptz | 목록 순서 |

- **UNIQUE (project_id, draft_key)** — 다시 읽어서 같은 작업이 또 나오면 더하지 않고 기존 것을 둔다. 한번 보인 작업의 제목과 내용이 분석할 때마다 바뀌지 않게 하려는 것이다.
- 인덱스 `(project_id, found_at desc)`.

## 4. 경험 카드

### `experience_cards`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid **NOT NULL** FK→projects CASCADE | |
| title | varchar(50) **NOT NULL** | 비울 수 없다 |
| star_situation / star_task / star_action / star_result | text **NOT NULL** default '' | 장면 속 내 역할은 과제(T)에 쓴다 |
| resume_line | varchar(200) **NOT NULL** default '' | 명사형 종결. **마스터 이력서도 함께 쓰는 원본**(7장) |
| memo | text **NOT NULL** default '' | |
| evidence | jsonb **NOT NULL** default '{"commits":[],"prs":[],"files":[]}' | GitHub 근거(아래). 하나라도 있으면 카드에 GitHub 배지를 보인다 |
| archived_at | timestamptz? | 이 카드만 따로 보관했을 때 |
| created_at / updated_at | timestamptz | 카드의 어느 칸이든(역량·메모 포함) 바뀌면 `updated_at`도 바뀐다. AI가 읽은 뒤 카드가 바뀌었는지도 이 값으로 안다([ai-chat.md](ai-chat.md)) |

- **두지 않는 열**
  - 기간·날짜·역할·한 줄 요약. 기간은 프로젝트에만 있다.
  - 칸마다 누가 정했는지 표시하는 열(잠금). AI는 누가 마지막에 고쳤는지 보지 않는다([ai-chat.md](ai-chat.md#카드-고치기)).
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

카드·자소서 문항·면접 질문이 저마다 이 목록에서 최대 3개를 고른다.

### `card_competencies` — 카드 ↔ 역량
| 열 | 형 | 설명 |
|---|---|---|
| card_id | uuid FK→experience_cards CASCADE | **PK (card_id, competency_id)** |
| competency_id | smallint FK→competencies | |

- 최대 3개는 서버가 지킨다. 최소는 없다.

### 근거 — `experience_cards.evidence`
코드 줄(`files`)은 레포 분석으로 만든 카드에만 있다. 레포 연결을 풀거나 레포 이름이 바뀌어도 그대로 보이도록 레포 이름을 함께 남긴다.

`{commits[], prs[], files[]}`. 찾은 작업(`github_drafts.payload`)의 근거와 같은 모양이라, 카드를 만들 때 그대로 옮긴다. 순서는 배열 순서다.

| 묶음 | 키 |
|---|---|
| commits | repo_github_id, repo_full_name, sha, message(120자까지), committed_on, url |
| prs | repo_github_id, repo_full_name, number, title, state(`merged`·`open`), pr_on(병합한 날, 열려 있으면 연 날), url |
| files | repo_github_id, repo_full_name, commit_sha, path, line_start, line_end, highlight_lines[], url |

- 근거는 늘 카드와 함께 읽으므로 테이블로 나누지 않는다. 모양은 서버가 검사한다.

## 5. AI 채팅과 오늘의 질문

### `chat_rooms`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid **NOT NULL** FK→projects CASCADE | |
| title | varchar(40)? | 비어 있으면 「새 채팅」. 첫 대화(내 말 + AI 답)가 끝나면 AI가 한 번 짓는다 |
| created_at / last_message_at | timestamptz | |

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
- **다음 요청의 AI에게 주는 용도**다. 화면에는 보내지 않는다. AI가 답하는 방법은 [ai-chat.md](ai-chat.md)에 있다.

### `daily_answers` — 오늘의 질문 답 (프로젝트 1 : N)
**답한 것만 저장한다.**

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid FK→projects CASCADE | |
| answered_on | date **NOT NULL** | 답한 날 |
| question | text **NOT NULL** | 그때 받은 질문. 질문 목록이 바뀌어도 지난 답의 질문은 그대로 남는다 |
| answer | text **NOT NULL** | 1000자까지 |
| created_at / updated_at | timestamptz | |

- **UNIQUE (project_id, answered_on)** — 답은 프로젝트마다 하루 하나.
- 답을 저장할 때 서버가 그날의 질문을 계산해 함께 넣는다.
- 「지난 질문」은 오늘 전의 행을 `answered_on` 최근순으로 보여 준다.

### `activity_days` — 날마다 남긴 기록 수 (잔디)
| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid FK→users CASCADE | **PK (user_id, date)** |
| date | date | |
| count | int **NOT NULL** | 그날 남긴 기록 수 |

- **+1 하는 때**: 채팅에서 말을 보낼 때, 오늘의 질문에 답할 때, 대화가 아닌 곳(GitHub·직접 만들기)에서 카드를 만들 때(한 장에 1). 그 기록을 저장하는 트랜잭션에서 함께 올린다.
- 내용 없이 날짜와 횟수만 둔다.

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
| posting_text | text? | 공고 내용 |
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
| ai_draft | jsonb? | 마지막 「AI로 자소서 생성」 `{text, card_ids[]}`. 완료 판단에 쓴다(9장) |
| prev_answer / prev_ai_draft | text? / jsonb? | 생성 한 번 되돌리기 |

- `essay_question_cards` (question_id, card_id **PK 둘**, card_id FK CASCADE) — 고른 카드. **최대 3장**. 「AI로 자소서 생성」은 1장 이상이어야 한다.
- `essay_question_competencies` (question_id, competency_id **PK 둘**) — 핵심 역량.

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

- `interview_question_competencies` (question_id, competency_id **PK 둘**) — 핵심 역량.

## 7. 이력서

마스터 이력서는 계정마다 한 벌이다. 제출용 이력서는 마스터를 복사해 회사에 맞게 고쳐 쓰는 것이고, 여러 개 만든다. 둘 다 `included`가 참인 것만 이력서에 보인다.

### `resumes` — 프로필 (계정 1 : 1)
| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid **PK** FK→users CASCADE | |
| name, headline, email, phone, github_url, blog_url | text **NOT NULL** default '' | 이력서에 찍히는 프로필. 계정 정보(`users.name` 등)와 따로 고친다 |
| intro | text **NOT NULL** default '' | 자기소개 |
| updated_at | timestamptz | |

### `resume_entries` — 항목
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→resumes CASCADE | |
| section | enum(`project`,`career`,`activity`,`education`,`award`) | 프로젝트 / 경력 / 활동 / 학력·교육 / 수상·자격 |
| project_id | uuid? FK→projects CASCADE | 가져온 프로젝트 |
| title / org / role | text **NOT NULL** default '' | 가져올 때 프로젝트 이름·소속 기관·역할을 채우고 이력서에서 고친다. 수상은 `role`을 쓰지 않는다 |
| period_start / period_end | date? | 달 단위(그달 1일). 가져올 때 프로젝트 날짜의 달까지만 |
| included | boolean default true | |
| sort | int | |

- CHECK `(section IN ('education','award')) = (project_id IS NULL)` — 프로젝트·경력·활동은 프로젝트를 가져오기만 하고 직접 쓸 수 없다. 학력·수상은 직접 쓴다.
- **UNIQUE (user_id, project_id) WHERE project_id IS NOT NULL** — 한 프로젝트는 항목 하나로만.
- 기술 스택은 항목에 저장하지 않는다. 늘 `projects.tech_stack`을 보여 준다.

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
문장을 글자로 갖고, 카드나 프로젝트를 가리키는 id는 담지 않는다. 그래서 **여기서 고쳐도 카드와 마스터는 바뀌지 않는다. 카드·프로젝트·마스터를 고치거나 지우거나 보관해도 여기는 그대로다.**

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| application_id | uuid? **UNIQUE** FK→applications SET NULL | 이 이력서를 낼 지원 기업. 지원 하나에 이력서 하나 |
| name | varchar(40) **NOT NULL** | 「네이버 백엔드」. 지원 기업에서 만들면 기업과 직무로 채우고 고칠 수 있다 |
| content | jsonb **NOT NULL** | 이력서 전체 `{profile, entries[{section, title, org, role, tech_stack, period_start, period_end, included, bullets[{text, included}]}]}`. 순서는 배열 순서 |
| created_at / updated_at | timestamptz | |

- **만들기**: 그때의 마스터를 통째로 복사한다. 카드 줄은 카드의 이력서 한 줄을 글자로 굳혀 넣고, 문장이 빈 카드는 뺀다. 프로젝트의 기술 스택도 그때의 글을 항목에 넣는다. 마스터에서 꺼 둔 것도 `included=false`로 함께 복사해, 회사에 맞춰 다시 켤 수 있다.
- 이력서 하나를 통째로 읽고 저장하며 안의 줄을 따로 찾을 일이 없어서, 테이블로 나누지 않고 `jsonb`로 둔다.
- 인덱스 `(user_id, updated_at desc)`.

## 8. 지우기와 보관

- **삭제는 즉시 완전 삭제**다. 자식은 `ON DELETE CASCADE`로 함께 지운다.
- **보관은 프로젝트와 경험 카드만** 된다. 화면 동작은 [requirements.md 5.5](requirements.md#55-삭제와-보관함)에 있다.
- 보관은 `archived_at`을 채우고, 아래 표의 "끊음"을 같은 트랜잭션에서 한다. 꺼내기는 `archived_at`을 비우기만 한다. 끊은 연결은 돌아오지 않는다.
- 무엇을 지워도 잔디(`activity_days`)는 줄이지 않는다. 꾸준히 한 기록은 남긴다. 탈퇴할 때만 지워진다.

| 이렇게 하면 | 함께 지워지거나 끊기는 것 | 남는 것 |
|---|---|---|
| 프로젝트 삭제 | 레포 연결·대화방·메시지·오늘의 질문 답·카드(따로 보관한 카드 포함)·근거·분석 작업·찾은 작업·이력서 항목 | 지원 기업, 제출용 이력서. 그 카드를 쓰던 자소서 선택은 빠지고 면접 `card_id`는 비워진다 |
| 프로젝트 보관 | 숨김: 대화방·오늘의 질문 답·카드. 끊음: 그 카드들의 자소서 선택·이력서 줄 삭제, 면접 `card_id` 비움, 그 프로젝트의 이력서 항목 삭제 | 찾은 작업의 만든 카드 연결, 레포 연결 |
| 프로젝트 꺼내기 | 대화방·오늘의 질문 답·카드가 돌아온다(따로 보관한 카드는 보관함에 남는다) | — |
| 카드 보관 | 숨김: 그 카드. 끊음: 자소서 선택·이력서 줄 삭제, 면접 `card_id` 비움 | 찾은 작업의 만든 카드 연결 |
| 카드 꺼내기 | 원래 프로젝트로 돌아온다 | — |
| 카드 삭제 | 역량·근거·자소서 선택·이력서 줄 | 면접 `card_id`·찾은 작업의 `made_card_id`는 `SET NULL`(다시 분석하지 않아도 그 작업이 목록에 다시 보인다). 대화방과 메시지 |
| 대화방 삭제 | 메시지 | 카드 |
| 지원 기업 삭제 | 문항·질문과 그 연결 | 카드, 제출용 이력서(`application_id`만 비워진다) |
| 제출용 이력서 삭제 | 그 이력서 | 카드, 마스터 이력서, 지원 기업 |
| 레포 연결 풀기 | `project_repos` 행, 그 레포에서 찾았지만 카드가 되지 않은 작업 | 카드와 근거, 카드가 된 작업(다시 연결해 처음부터 읽어도 같은 카드를 또 만들지 않게) |
| GitHub 연결 해제 | `github_connections` 행. 토큰은 GitHub에서 폐기한다 | 레포 연결, 카드와 근거. GitHub의 앱 설치는 건드리지 않는다 |
| 탈퇴 | `users` 행을 지워 전부. 같은 요청에서 카카오 연결 끊기(unlink)를 부른다 | — |

## 9. 저장하지 않는 것

**계산하는 값**
| 값 | 계산 |
|---|---|
| 프로젝트 상태 | `period_end`가 있고 오늘 이하면 완료, 아니면 진행 중 |
| 프로젝트 목록 순서 | 진행 중(`updated_at` 최근순) → 완료(`period_end` 최근순). 경험 위키·AI 채팅·이력서 가져오기가 같다. 타임라인은 시작일 순서 |
| 카드 목록 순서 | `updated_at` 최근순. AI 채팅 오른쪽 패널만 `created_at` 최근순(고칠 때마다 자리가 바뀌지 않게), 타임라인은 `created_at` 오래된 순 |
| 대화방 목록 순서 | `last_message_at` 최근순 |
| 카드 미리보기 | 이력서 한 줄, 비어 있으면 상황(S)의 앞부분 |
| 오늘의 질문 | 코드에 정해 둔 질문 목록에서 한국 날짜와 프로젝트 id로 하나를 고른다. 같은 날에는 같은 질문이다. 완료한 프로젝트는 지난 일을 떠올리게 하는 목록에서 고르므로, 답하기 전에 완료하거나 다시 진행하면 질문도 바뀐다. 보관한 프로젝트에는 묻지 않는다 |
| 오늘의 질문에 답했는지 | 오늘 날짜의 `daily_answers` 행이 있는지 |
| 연속 기록일 · 1년 동안 기록한 날 | `activity_days`의 행으로 센다 |
| 홈 내 역량 | 역량마다 그 역량이 붙은 보이는 카드 수 |
| 자소서 완료 | 본문이 있고, `ai_draft`의 `[ ]`가 본문에 남지 않고, 글자 수 안 |
| 준비도 | (완료한 문항 / 전체 문항 + 준비 끝 질문 / 전체 질문) / 2. 없는 쪽은 0 |
| 마감 D-day | `deadline` − 오늘 |
| 공고의 요구 역량, 면접 질문 추천 | `posting_text`에서 그때 계산 |
| 목록에 보이는 찾은 작업 | `made_card_id`가 비어 있고, 그 작업의 PR·커밋이 어떤 카드의 `evidence`에도 하나도 없는 것. 보관한 카드도 센다. 근거에서 그 PR·커밋을 빼면 다시 보인다 |
| 이번에 새로 찾은 작업(「작업 N개를 더 찾았어요」) | `github_drafts.found_run_id`가 그 분석인 것 |
| 레포 분석의 「멈춤」 | `running`인데 작업이 살아 있지 않은 것 |

**GitHub에서 그때 불러오는 것** (DB에 두지 않는다)
- 코드 원문. 카드를 열면 근거의 `commit_sha`·`path`·줄 범위로 그때 코드를 불러온다. 연결이 끊겼거나 레포를 읽을 수 없으면 「코드를 불러올 수 없어요」와 경로·링크만 보여 준다.
- 채팅의 AI가 보는 PR·커밋 목록, README, 파일 경로, PR 본문, 바뀐 코드, 리뷰 댓글, 파일 내용. 답할 때마다 불러온다.

**기기에만 두는 것** (웹 localStorage, 앱 로컬 저장소)
- 타임라인·AI 채팅 목록의 접힌 상태, 패널 너비
- AI 채팅 오른쪽 패널에서 펼친 카드
- 쓰다 만 입력, 찾은 작업 목록에서 골라 둔 것

## 10. 정하지 않은 것

| # | 질문 | 지금 |
|---|---|---|
| 1 | 레포 전체 요약(모듈 구조, 주요 기술 결정)을 저장해 모든 대화방의 AI가 쓰게 할지 | 저장하지 않는다. 찾은 작업과 카드만 쓴다. 두려면 `project_repos.digest`에 AI가 쓴 요약을 둔다. 이때 「코드 원문은 저장하지 않는다」 원칙과의 관계, GitHub 연결을 끊을 때 지울지를 함께 정한다 |
| 2 | vita의 분석이 좋아졌을 때 이미 읽은 레포를 다시 읽을지 | 다시 읽지 않는다. 필요해지면 `project_repos`에 읽은 분석의 버전을 두고, 버전이 오르면 다음 분석을 처음부터 한다(키가 같으면 더하지 않는다) |
