# vita — ERD (데이터 구조 설계 v0.2)

> 기준: [requirements.md](requirements.md) v0.3, [chat-replies.md](chat-replies.md), 프로토타입 저장소 `prototype/js/core.js`(`rewrite-proto-v15`).
> 프로토타입은 계정마다 JSON 문서 하나를 localStorage에 둔다. 이 문서는 그것을 **실제 서버용 관계형 DB(PostgreSQL 기준)** 로 옮긴 설계다. 서비스는 **웹과 앱(iOS·Android)** 을 함께 지원한다.

> **도메인별 확정 현황** (하나씩 논의해 확정 중)
> - ✅ 2.1 계정·설정 — 2026-12-01 확정
> - ✅ 2.2 프로젝트·GitHub — 2026-12-01 확정 (보관함 포함)
> - ✅ 2.3 경험 카드 — 2026-12-01 확정
> - ✅ 2.4 대화방 — 2026-12-01 확정
> - ⏳ 나머지 도메인 — v0.1 초안. **기획 변경: 휴지통이 없고 삭제는 확인 후 즉시, 보관함은 프로젝트와 경험 카드.** 휴지통 관련 내용(`trash_items`, ⟂ 표시)은 모두 지웠다.

## 0. 설계 원칙

| # | 원칙 | 이유 |
|---|---|---|
| 1 | 모든 최상위 테이블에 `user_id` | "데이터는 계정마다 나뉜다" (요구사항 §5.6). 조회·권한·탈퇴 삭제를 한 열로 처리 |
| 2 | PK는 `uuid`, 시각은 `timestamptz`, 날짜는 `date`(프로젝트 활동 기간도 실제 날짜). **"하루"는 모두 한국 시간(Asia/Seoul)** | 사용자 대부분이 국내라 시간대를 사용자마다 두지 않는다. 오늘의 질문·잔디·D-day의 날짜는 한국 날짜다. 이력서 항목의 기간·학력 등은 달 단위(그달 1일)로 둔다. 해외 사용자가 생기면 `users.timezone` 한 열로 넓힌다 |
| 3 | 휴지통은 없다. 삭제는 **확인 후 즉시 완전 삭제**(CASCADE), 보관은 `projects.archived_at`·`experience_cards.archived_at` | 되살리는 기능이 없어 소프트 삭제 열·묶음 테이블을 두지 않는다 |
| 4 | 카드는 `version` 열로 낙관적 잠금 | 프로토타입 `rev`. 「카드 바꾸기 전에 묻기」가 "그사이 바뀌었으면 반영하지 않는다"를 이 값으로 판단 |
| 5 | **그때의 모습**은 `jsonb` 스냅샷 | 제안의 앞뒤, 이력서 버전, 카드 칩 제목처럼 원본이 바뀌거나 사라져도 남아야 하는 것 |
| 6 | 계산할 수 있는 값은 저장하지 않는다 | 준비도, 자소서 완료 여부, 홈 내 역량의 카드 수, 타임라인, 오늘 답했는지(홈 「오늘의 질문 답하기」가 먼저 보낼 프로젝트), D-day, 프로젝트 상태(진행 중·완료) |
| 7 | 고정 목록은 조회 테이블 | 12개 역량. AI도 사용자도 새로 만들 수 없다 |

## 1. 전체 관계도

```mermaid
erDiagram
    users ||--o{ auth_sessions : "logs in"
    users ||--o{ push_tokens : receives
    users ||--o{ user_consents : agrees
    users ||--o| github_connections : connects
    users ||--o{ projects : owns
    users ||--o{ applications : owns
    users ||--|| resumes : has
    users ||--o{ activity_logs : records

    project_categories ||--o{ projects : classifies
    projects ||--o{ experience_cards : contains
    projects ||--|{ chat_rooms : contains
    projects ||--o{ project_repos : links

    experience_cards ||--o{ card_competencies : tagged
    competencies ||--o{ card_competencies : ""
    experience_cards ||--o{ card_source_keys : dedup
    experience_cards ||--o{ evidence_commits : cites
    experience_cards ||--o{ evidence_prs : cites
    experience_cards ||--o{ evidence_files : cites

    chat_rooms ||--o{ chat_messages : has
    chat_messages }o--o| experience_cards : "card / chip (weak)"
    chat_messages ||--o| card_change_proposals : "confirm"
    chat_messages |o--o| github_runs : "github"
    github_runs ||--o{ github_run_drafts : produces
    github_run_drafts }o--o| experience_cards : made

    applications ||--o{ essay_questions : has
    applications ||--o{ interview_questions : has
    essay_questions ||--o{ essay_question_cards : uses
    experience_cards ||--o{ essay_question_cards : ""
    essay_questions ||--o{ essay_question_competencies : ""
    interview_questions }o--o| experience_cards : answers_with
    interview_questions ||--o{ interview_question_competencies : ""
    competencies ||--o{ essay_question_competencies : ""
    competencies ||--o{ interview_question_competencies : ""

    resumes ||--o{ resume_entries : has
    resumes ||--o{ resume_skills : has
    resumes ||--o{ resume_versions : saves
    resume_entries }o--o| projects : imports
    resume_entries ||--o{ resume_bullets : has
    resume_bullets }o--o| experience_cards : "이력서 한 줄"
    resume_skills }o--o| experience_cards : from
```

**큰 줄기**: 계정 → 프로젝트 → (GitHub 레포 · 대화방 · 경험 카드) → 꺼내 쓰기(마스터 이력서 · 지원 기업).
대화방과 카드는 **서로 묶이지 않는다** — 메시지 단위의 약한 참조로만 이어진다 (§5 "대화방은 카드에 묶이지 않는다").

## 2. 도메인별 테이블

표기: **PK** 기본키, **FK** 외래키, `?` 비어도 됨. 소프트 삭제 열은 없다(삭제는 즉시 완전 삭제).

### 2.1 계정·설정 ✅

로그인은 **카카오 로그인 하나**다. 비밀번호·이메일 인증·비밀번호 재설정은 없다. GitHub는 로그인 수단이 아니라 **레포 연결 전용**이다 (§2.2 `github_connections`).

#### `users` — 계정
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| kakao_id | bigint **NOT NULL UNIQUE** | 카카오 회원번호. 계정을 찾는 유일한 열. 개발용 계정은 **음수**(실제 회원번호는 양수라 겹치지 않는다) |
| email | citext? | 카카오 **선택 동의**로 받는다. 거부하면 비어 있다. **유일 제약 없음** — 계정 식별에 쓰지 않는다. 이메일로만 할 수 있는 기능은 만들지 않는다 |
| name | varchar(20) | 처음엔 카카오 닉네임, 설정에서 바꿀 수 있다. 이력서에 찍히는 이름은 `resumes`에 따로 있다 |
| target_job | varchar(30)? | 목표 직무, **자유 입력**. 온보딩 1단계(건너뛸 수 있음)·설정에서 바꾼다. AI 질문의 맥락으로 쓴다 |
| card_perm | enum(`auto`,`ask`) default `auto` | 「카드 바꾸기 전에 묻기」 토글. 계정마다, 기본 꺼짐. 「항상 허용」은 `auto`로 |
| onboarded_at | timestamptz? | 비어 있으면 온보딩으로 보낸다 |
| created_at / updated_at | timestamptz | |

- **설정 테이블을 따로 두지 않는다.** 계정마다 저장할 설정이 `card_perm` 하나라 `users`의 열로 둔다. 서너 개로 늘면 그때 `user_settings`로 뺀다.
- **예시 계정·예시 프로젝트는 없다.** 프로토타입의 예시 계정(김준호)이 하던 일은 개발용 계정(아래 운영 규칙)이 맡는다. 온보딩은 "목표 직무 → 첫 프로젝트"로 바로 시작한다.
- 로그인 수단이 하나뿐이라 `user_identities` 같은 테이블은 두지 않는다. 구글·애플 로그인을 붙이게 되면 그때 `kakao_id`를 그 테이블로 옮긴다.

**탈퇴** — 카카오 재인증 → 확인 문구 → **즉시 완전 삭제**. `users` 행을 지우면 모든 테이블이 `ON DELETE CASCADE`로 함께 지워진다. 같은 요청에서 카카오 **연결 끊기(unlink) API**를 호출한다(다시 가입하면 동의 화면이 새로 뜨도록). 유예 기간은 없다.

#### `auth_sessions` — 로그인 유지 (계정 1 : N)
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | 탈퇴하면 모든 세션도 사라진다 |
| token_hash | bytea **UNIQUE** | 무작위 토큰의 해시. 원문은 저장하지 않는다 |
| client | enum(`web`,`ios`,`android`) | 만료 정책을 나누기 위해 |
| created_at / last_used_at | timestamptz | |
| expires_at | timestamptz | 쓰지 않은 채로 **웹 30일, 앱 90일**이 지나면 만료. 쓸 때마다 연장 |

- 웹은 토큰을 쿠키로, 앱은 기기 보안 저장소(Keychain·Keystore)에 두고 `Authorization` 헤더로 보낸다. 서버에서는 같은 행이다.
- 로그아웃 = 그 행 삭제. 「모든 기기에서 로그아웃」 = 그 계정의 행 모두 삭제.
- **기기 목록 화면은 만들지 않는다** → `user_agent`·`ip`를 저장하지 않는다.

#### `push_tokens` — 앱 푸시를 받을 기기 (계정 1 : N)
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| platform | enum(`ios`,`android`) | |
| token | text **UNIQUE** | FCM/APNs 토큰. 같은 기기에 다른 계정으로 로그인하면 행을 그 계정으로 옮긴다 |
| created_at / last_seen_at | timestamptz | 오래 쓰지 않은 토큰 정리용 |

- 로그아웃하면 그 기기의 토큰을 지운다.
- 마케팅은 **앱 푸시로만** 보낸다. 발송 기록은 운영·분석 영역이라 여기 두지 않는다.

#### `user_consents` — 약관·수신 동의 이력 (덧붙이기만)
| 열 | 형 | 설명 |
|---|---|---|
| id | bigint **PK** | |
| user_id | uuid FK→users CASCADE | |
| kind | enum(`terms`,`privacy`,`marketing`) | 이용약관(필수) · 개인정보 수집·이용(필수) · 마케팅 수신(선택) |
| version | varchar(20) | 약관 버전 (예: `2026-12-01`) |
| agreed | boolean | 동의 `true` / 철회 `false` |
| created_at | timestamptz | |

- 동의·철회할 때마다 **행을 더하고 고치지 않는다**. 지금 상태는 kind마다 가장 최근 행. 인덱스 `(user_id, kind, created_at desc)`.
- 약관 버전이 바뀌면 최신 버전에 동의한 행이 없는 사용자에게 다시 동의를 받는다.
- 설정에 **마케팅 수신 토글**을 둔다. 동의한 지 2년이 지난 사용자에게 수신 동의 여부를 알린다(정보통신망법) — 가장 최근 `marketing` 행으로 대상 선정.
- 광고 푸시는 **08–21시(한국 시간)에만** 보낸다. 야간 수신 동의는 받지 않는다.

#### 서버에 두지 않는 것
- **화면 접힘 상태**(타임라인 프로젝트 접기, 채팅 목록 프로젝트 접기)와 패널 너비 — **기기마다** 기억한다(웹 localStorage, 앱 로컬 저장소). 요구사항 §6의 "계정마다 기억"은 "기기마다 기억"으로 고친다.

#### 운영 규칙 — 개발용 계정
- 시드 스크립트가 개발용 계정(데이터가 꽉 찬 계정, 빈 계정, GitHub 연결 계정 등)을 만든다. `kakao_id`는 음수.
- 개발용 로그인 API(`POST /dev/login`)는 **로컬·스테이징에서만** 켠다. 운영에서는 라우트를 등록하지 않는다. 웹 로그인 화면과 앱 디버그 빌드에만 버튼을 보인다.
- 자동 테스트는 `auth_sessions` 행을 직접 만들어 쓴다.

### 2.2 프로젝트·GitHub

#### `projects`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| category_id | smallint **NOT NULL** FK→project_categories | 만들 때 직접 고른다(자동 기본값 없음). 바꿔 저장하면 새 카테고리에 없는 `details` 키는 지운다 |
| title | varchar(50) | 프로젝트 이름. 레포로 만들면 레포의 `소유자/이름`이 50자까지 미리 들어가고 고칠 수 있다 |
| summary | varchar(200) default '' | 프로젝트 개요(선택). 레포를 읽은 AI가 **비어 있을 때만** 채운다. 이후 사용자가 고친다 |
| details | jsonb **NOT NULL** default '{}' | 카테고리별 추가 항목(모두 선택). 키는 아래 표 |
| tech_stack | text[] **NOT NULL** default '{}' | 기술 스택. 레포를 읽은 AI가 **비어 있을 때만** 채운다. 이후 사용자가 고친다 |
| period_start | date **NOT NULL** | 시작일(실제 날짜). 직접 입력한다(자동 기본값 없음) |
| period_end | date? | 종료일(실제 날짜). 비어 있으면 진행 중 |
| archived_at | timestamptz? | 값이 있으면 **보관함**에 있다 |
| created_at / updated_at | timestamptz | `updated_at`은 프로젝트나 그 안의 카드가 바뀔 때 갱신한다 (목록 순서) |

#### `project_repos`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid FK→projects CASCADE | 한 프로젝트에 여러 개 |
| repo_github_id | bigint **NOT NULL** | 연결한 GitHub 레포의 **숫자 id** (이름이 바뀌어도 같은 레포) |
| repo_owner / repo_name | varchar | 지금 이름. 분석할 때마다 갱신 |
| repo_default_branch | varchar | 분석할 브랜치 |
| linked_at / analyzed_at | timestamptz / timestamptz? | 연결한 시각 / 마지막 분석 |

**`details` 키 — 카테고리별** (앱에서 카테고리에 맞는 키만 받도록 검증한다)
| 키 | 뜻 | 쓰는 카테고리 |
|---|---|---|
| `company` | 회사명 | 직장, 인턴 |
| `job` | 직무명 | 직장, 인턴 |
| `workplace` | 근무처 | 아르바이트 |
| `task` | 담당업무 | 아르바이트 |
| `host` | 주최 기관 | 공모전 및 대회, 대외활동 |
| `team` | 개인/팀 (`'solo'` 또는 `'team'`) | 공모전 및 대회, 대외활동, 스터디 및 교육, 사이드 프로젝트, 창업 및 프리랜서 |
| `teamSize` | 팀 인원 (2 이상, `team`이 `'team'`일 때만 저장) | `team`을 쓰는 카테고리 |
| `award` | 수상명 | 공모전 및 대회 |
| `club` | 동아리명 | 동아리 |
| `school` | 학교명 | 학업 |
| `major` | 전공 | 학업 |
| `edu` | 교육 기관 | 스터디 및 교육 |
| `link` | 결과물 링크 | 사이드 프로젝트 |
| `place` | 봉사 기관 | 봉사 활동 |
| `hours` | 봉사 시간 | 봉사 활동 |
| `country` | 국가 | 해외 경험 |

기타는 추가 항목이 없어 `{}`다.

**상태 — 저장하지 않고 계산한다**
- **완료 = `period_end`가 있고 오늘(한국 시간) 이하.** 그 밖에는 진행 중.
- 「프로젝트 완료」 = 종료일을 오늘로 채운다. 「다시 진행」 = 종료일을 비운다. 종료일을 미래로 적어 두면 그날이 되면 완료가 된다.
- 기간은 프로젝트에만 있고 카드에는 없다. 카드를 여러 프로젝트에서 섞어 보여 주는 곳과 카드 화면은 `projects`를 조인해 이 기간을 보여 준다.
- 보관하지 않은 프로젝트에서 오늘의 질문을 한다(완료한 프로젝트에는 지난 일을 떠올리게 하는 질문만).
- 이력서로 가져올 때는 `resume_entries`의 달 단위 기간(달까지만)으로 옮긴다. 타임라인은 달 단위 눈금이다.

**제약**
- CHECK `period_end IS NULL OR period_end >= period_start`.
- `project_repos` **UNIQUE (user_id, repo_github_id)** — 한 레포는 한 계정 안에서 프로젝트 하나에만 (보관한 프로젝트 포함).

**GitHub 레포 — 프로젝트에 여러 개**
- 연결을 끊으면 `project_repos` 행만 지우고, 카드와 근거는 남는다.
- 레포 고르는 화면에서 이미 다른 프로젝트에 연결된 레포는 **흐리게 보이고 고를 수 없다** — 「모여봄」에 연결됨 / 보관함의 「모여봄」에 연결됨. 「GitHub에서 가져오기」도 같은 목록을 쓴다. DB의 UNIQUE는 안전장치.
- 「GitHub에서 가져오기」: 레포 고르기(여러 개) → 다음 → 입력 폼. 프로젝트 이름 = 먼저 고른 레포의 `소유자/이름`(고칠 수 있다), `summary`·`tech_stack`은 AI가 레포를 읽어 채운다(사용자가 고친다). 카테고리·활동 기간·`details`는 직접 입력한다. 분석이 끝나기 전에 만들면 비어 있는 `summary`·`tech_stack`만 뒤이어 채운다. 나중에 레포를 연결할 때도 비어 있는 것만 채운다.
- 커밋 수·PR 수는 분석 결과라 분석 작업(`github_runs`)에 둔다.

**목록 순서 (계산)**
진행 중인 프로젝트가 먼저(`updated_at` 최근순), 그다음 완료한 프로젝트(종료일 최근순). 경험 위키·AI 채팅 왼쪽·이력서가 같은 순서다(타임라인은 시작일 순서). 인덱스 `(user_id, archived_at, period_end, updated_at)`.

**보관함 — 프로젝트와 경험 카드**
- 보관할 수 있는 것은 **프로젝트와 경험 카드**다. 대화방·지원 기업은 보관하지 않는다(지우기만 있다).
- 카드 한 장만 보관하면 `experience_cards.archived_at`을 채운다. 꺼내면 비우고 원래 프로젝트에 다시 보인다. 프로젝트도 보관 중이면 함께 꺼낼지 묻는다. 프로젝트를 보관하거나 꺼내도 카드의 `archived_at`은 건드리지 않는다(따로 보관한 카드는 계속 보관함에 남는다).
- 보관한 프로젝트와 그 안의 대화방·카드는 **보관함 말고는 어디에도 보이지 않는다** — 경험 위키, AI 채팅, 타임라인, 홈 내 역량·잔디의 카드 수, 자소서·면접 카드 고르기, 마스터 이력서, 오늘의 질문(멈춤), AI가 카드를 고르는 범위.
- 보관은 프로젝트 메뉴(경험 위키 폴더, 프로젝트 화면, AI 채팅)의 「보관함으로 옮기기」로 하고, 보관함(`#/archive`)에서 「꺼내기」 또는 「삭제하기」를 한다. 이력서·자소서·면접에 연결된 카드가 있으면 옮기기 전에 연결이 끊긴다고 확인을 받고, 없으면 바로 옮긴다.
- 대화방에는 보관 열이 없다. 대화방이 보이는지는 `projects.archived_at IS NULL`, 카드가 보이는지는 `projects.archived_at IS NULL AND experience_cards.archived_at IS NULL`로 판단한다.
- **보관할 때 연결을 끊는다** (삭제와 같게). 그 프로젝트 카드들의 자소서 연결(`essay_question_cards`)·이력서 줄(`resume_bullets`)은 지우고, 면접 질문의 `card_id`·이력서 기술의 `from_card_id`는 비우고, 이력서의 그 프로젝트 항목(`resume_entries`)도 지운다. **꺼내도 돌아오지 않는다.**
- 남는 것: 대화방 메시지의 카드 칩, 레포 분석의 만든 카드 목록(「보관함에 있는 카드예요」), GitHub 중복 방지 키(`card_source_keys` — 같은 초안으로 다시 만들지 않는다), 레포 연결.
- 꺼내기 = `archived_at`을 비운다. 프로젝트·대화방·카드가 그대로 돌아온다.

**지우기** — 확인 문구 후 **즉시 완전 삭제**. 대화방·카드·근거·이력서 항목·분석 작업까지 CASCADE. 지원 기업은 남는다(자소서·면접의 카드 연결은 카드 삭제 규칙대로).

#### `project_categories` — 고정 13개 (조회 테이블)
| 열 | 형 | 설명 |
|---|---|---|
| id | smallint **PK** | 표시 순서 |
| code | varchar **UNIQUE** | 영문 고정 키. 화면 이름이 바뀌어도 코드·AI 프롬프트가 깨지지 않게 |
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

- 프로젝트 하나에 카테고리 하나. 사용자가 새로 만들 수 없다(목록 밖이면 「기타」).
- 소속 기관(회사·학교 이름) 전용 열은 두지 않는다. 카테고리별 추가 항목은 `projects.details`에 담는다.

#### `github_connections` — 계정의 GitHub 레포 연결 (1:0..1)
로그인과 무관하게 **GitHub App으로 레포를 읽을 권한만 받는다**(사용자가 고른 레포와 기여한 공개 레포, 읽기만). 인증은 GitHub 연결 화면(`#/github`) 한 곳에서만 하고, 다른 화면은 불러온 레포 목록에서 고르기만 한다. 프로토타입의 "주소만 넣어 공개 API로 불러오기"는 없어진다.

| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid **PK FK→users CASCADE** | |
| github_id | bigint | GitHub 숫자 id (아이디는 바뀔 수 있어서). 일반 인덱스 — **다른 vita 계정이 같은 GitHub를 연결해도 막지 않는다** |
| login | varchar | 현재 GitHub 아이디. 연결·갱신 때마다 고친다 |
| access_token_enc / refresh_token_enc | bytea | 암호화한 GitHub App 사용자 토큰. 이 사용자와 vita 앱이 **둘 다** 볼 수 있는 레포만 읽는다 |
| token_expires_at | timestamptz | access token 만료(8시간). 지나면 refresh token으로 새로 받고, 그것도 만료됐으면(6개월) 다시 인증하게 한다 |
| directory | jsonb | 읽을 수 있는 레포 목록 캐시. 설치한 계정·조직에서 고른 레포와, 기여한 공개 레포(`contributed`) `owners[{login,type,name,installation_id?,source?(contributed),repos[{owner,name,url,description,language,pushed_at,fork}]}]`, `warnings[]` |
| fetched_at | timestamptz | 목록을 마지막으로 불러온 때 |

- **앱 권한**: Contents 읽기(코드·커밋), Pull requests 읽기, Metadata 읽기(필수). 권한은 앱을 등록할 때 정하므로 연결마다 저장하지 않는다.
- **설치(installation)는 테이블로 두지 않는다.** 한 사람이 내 계정과 조직 여러 곳에 설치할 수 있고, GitHub가 원본이다. 목록을 불러올 때 사용자 토큰으로 함께 조회해 `directory`에 담는다.
- **처음 인증**은 앱 설치 화면으로 보내고, 설치하면서 사용자 인증도 함께 받는다. 이미 설치했으면(연결을 끊었다가 다시 할 때) 사용자 인증만 받는다.
- 사용자가 GitHub에서 레포를 빼거나 앱을 지우면 그 레포는 읽지 못한다. 프로젝트의 레포 연결은 남기고, 분석할 때 「레포를 읽지 못했어요」로 알린다.
- 연결을 끊으면 그 토큰을 GitHub에서 폐기하고 이 행(토큰·캐시)만 지운다. 프로젝트의 레포 연결과 카드는 남는다. **GitHub의 앱 설치는 지우지 않는다** — 같은 GitHub를 연결한 다른 vita 계정이나 같은 조직의 다른 사람이 쓰고 있을 수 있다.

> 레포 목록은 GitHub에서 언제든 다시 불러오는 **캐시**라 정규화하지 않는다. GitHub 연결 화면이나 레포 고르는 창을 열 때, GitHub에서 레포를 추가하고 돌아왔을 때 자동으로 새로 불러온다(요구사항 §5.1). 실제 연결은 `project_repos`.

### 2.3 경험 카드 ✅

**원칙** — STAR 네 칸과 역량은 대화 내용을 담는 곳이라 **AI가 채운다**. 제목과 이력서 한 줄은 **시킬 때만** 바뀐다(채팅에서 요청하거나 사용자가 직접 고침, 마지막에 바꾼 쪽이 남는다). 회고는 **AI가 절대 건드리지 않는다**.

#### `experience_cards` — 서비스의 중심
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid **NOT NULL** FK→projects CASCADE | "반드시 한 프로젝트에 속한다" |
| title | varchar(50) **NOT NULL** | 만들 때 한 번 짓는다 — 대화·GitHub 초안이면 AI, 「직접 만들기」면 사용자. 그 뒤로는 채팅 요청이나 직접 수정으로만 바뀐다 |
| star_situation / star_task / star_action / star_result | text default '' | STAR. 대화하며 AI가 채운다. 모르는 수치는 지어내지 않고 빈칸으로 둔다. 장면 속 내 역할은 과제(T)에 쓴다 |
| resume_line | varchar(200) default '' | 이력서 한 줄(명사형 종결). STAR가 채워지면 AI가 자동으로 쓴다(직접 만든 카드는 비어 있다). 사용자가 직접 고치면(`resume_line_edited`) AI가 덮어쓰지 않는다. **마스터 이력서와 공유하는 원본** |
| retrospect | text default '' | 회고. 사용자만 쓴다 |
| source | enum(`chat`,`github`,`manual`) | 만든 경로. 기록용이며 바꾸지 않는다. 화면의 GitHub 배지는 근거가 있는지로 판단한다 |
| version | int default 1 | 낙관적 잠금 (프로토 `rev`). 제목·STAR·역량·이력서 한 줄이 바뀔 때마다(사용자·AI 모두) +1. **회고만 고치면 올리지 않는다**. 줄어들지 않는다(옛 값으로 돌아가지 않음) |
| archived_at | timestamptz? | 값이 있으면 이 카드만 따로 **보관함**에 있다 (§2.2) |
| resume_line_edited | boolean default false | 사용자가 이력서 한 줄을 직접 고쳤다 |
| created_at / updated_at | timestamptz | 목록은 `updated_at` 최근순 |

- **카드에 없는 것**: 기간·날짜(카드 자체의 시기는 없다. 프로젝트 화면의 카드에는 기간을 보이지 않고, 카드가 섞여 보이는 곳과 카드 화면은 속한 프로젝트의 기간을 보여 준다), 역할, 한 줄 요약, AI 잠금 표시(`titled`·`auto`). 이력서 한 줄을 직접 고쳤는지는 `resume_line_edited`로 남긴다.
- 목록 미리보기는 이력서 한 줄, 비어 있으면 상황(S)의 앞부분.
- 카드가 보이는 모든 곳에 프로젝트 이름이 붙는다 → 목록 조회는 항상 `projects` 조인. 보관한 카드와 보관한 프로젝트의 카드는 보이지 않는다(§2.2).
- **목록 순서 — 최근에 바뀐 카드부터**(`updated_at desc`). 프로젝트 화면·경험 위키·홈이 같다. AI 채팅의 오른쪽 패널은 최근에 만든 순서(`created_at desc`)다. 타임라인만 반대로 만든 순서다(오래된 카드가 가운데 가로줄에 가깝고, 최근 카드가 바깥쪽).
- 인덱스: `(user_id, created_at desc)`, `(project_id, created_at desc)`.

#### `competencies` — 고정 12개 (조회 테이블)
| 열 | 형 | 설명 |
|---|---|---|
| id | smallint **PK** | 1–12, 표시 순서 |
| name | varchar **UNIQUE** | |
| description | text | 예: "원인을 찾고 해결책을 실행한 경험" |
| hints | text[] | AI 분류용 단서 낱말 |

| id | 이름 | id | 이름 | id | 이름 |
|---|---|---|---|---|---|
| 1 | 문제 해결력 | 5 | 커뮤니케이션 | 9 | 실행력 |
| 2 | 분석적 사고 | 6 | 의사결정 능력 | 10 | 도전정신 |
| 3 | 창의력 | 7 | 리더십 | 11 | 학습능력 |
| 4 | 기획력 | 8 | 추진력 | 12 | 협업능력 |

> 역량마다 색을 두지 않는다 (design-guide). 프로토타입의 `tone`은 옮기지 않는다.

#### `card_competencies` — 카드 ↔ 역량 (N:M)
| 열 | 형 | 설명 |
|---|---|---|
| card_id | uuid FK CASCADE | **PK(card_id, competency_id)** |
| competency_id | smallint FK | |
| picked_by | enum(`ai`,`user`) | 누가 골랐나 |

- 카드당 **최대 3개** (트리거 또는 서비스 계층). 최소 개수는 강제하지 않는다 — 제목만 있는 새 카드도 있다.
- 대화로 STAR가 **새로 채워질 때** AI가 역량을 다시 고른다. 이때 `picked_by='user'`인 역량은 빼지 않고, 남은 자리(AI가 고른 것)만 바꾼다. 사용자가 3개를 모두 골랐으면 AI는 건드리지 않는다. GitHub 초안은 역량을 붙여 만든다.
- 사용자가 카드에서 역량을 고르면 `user`, 빼면 행 삭제.

#### `card_source_keys` — GitHub 초안 중복 방지
| 열 | 형 | 설명 |
|---|---|---|
| card_id | uuid FK CASCADE | |
| user_id | uuid FK→users CASCADE | |
| draft_key | varchar | `gh:<repo_github_id>:<규칙 \| pr-N \| commit-sha>` — 레포 **숫자 id**라 레포 이름이 바뀌어도 같은 초안 |

- **UNIQUE (user_id, draft_key)** — 이미 카드가 된 초안은 다시 분석해도 보여 주지 않는다. 같은 이야기를 담은 대화 카드에 키를 여러 개 붙일 수 있다 (프로토 `evidence.keys`).
- 카드를 **지우면 키도 함께 지워져** 그 초안이 다시 나온다(고르지 않으면 그만). 따로 숨기는 테이블은 두지 않는다.
- 보관한 카드(프로젝트째 보관한 것 포함)는 지워진 게 아니므로 키가 남아 다시 나오지 않는다.

#### 근거 — `evidence_commits` · `evidence_prs` · `evidence_files`
| 테이블 | 열 |
|---|---|
| evidence_commits | id, card_id FK CASCADE, repo_github_id, sha varchar(40), message, committed_at, url, sort |
| evidence_prs | id, card_id FK CASCADE, repo_github_id, number int, title, state enum(`merged`,`closed`,`open`), pr_date (병합 → 닫힘 → 연 날 순으로 있는 값), url, sort |
| evidence_files | id, card_id FK CASCADE, repo_github_id, commit_sha varchar(40), path, line_start, line_end, highlight_lines int[], url, sort |

- **코드 원문은 저장하지 않는다.** 카드를 열면 `commit_sha`·`path`·줄 범위로 GitHub에서 그때 코드를 불러온다(그래서 코드가 나중에 바뀌어도 그때 코드가 보인다). GitHub 연결이 끊겼거나 레포를 더 읽을 수 없으면(삭제, 고른 레포에서 뺌) 「코드를 불러올 수 없어요」와 경로·링크만 보여 준다.
- 커밋·PR은 짧은 글이라 저장한다. 레포 연결을 끊어도 남는다.
- 행으로 두는 이유: 어떤 커밋·PR이 이미 카드가 됐는지 대조(초안 합치기, 열린 질문 §9)하려면.

### 2.4 대화방 ✅

**「되돌리기」**는 방마다 AI의 마지막 카드 변경 하나를 되돌린다(`chat_rooms.last_change`). 카드의 `version`이 그때와 다르면 되돌리지 않는다. 반영 전에 확인하고 싶으면 「카드 바꾸기 전에 묻기」를 켠다.

#### `chat_rooms`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK→users CASCADE | |
| project_id | uuid **NOT NULL** FK→projects CASCADE | 한 프로젝트에 여러 개 |
| title | varchar(40)? | 비어 있으면 화면에 「새 채팅」. 첫 대화(내 말 + AI 답)가 끝나면 **AI가 한 번** 짓는다. 그 뒤로는 사용자가 바꿀 때만. 카드 제목과 무관 |
| is_daily | boolean default false | 오늘의 질문 방. 이름은 「오늘의 질문」으로 고정(`title`을 쓰지 않는다). **AI 채팅 목록에는 나오지 않고**, 프로젝트 화면의 「오늘의 질문」 구역이 이 방의 메시지를 보여 주고 답을 받는다 |
| last_change | jsonb? | 되돌리기용 `{card_id, before, version}`. 새로 만든 카드면 `before`가 비어 있다 |
| created_at / last_message_at | timestamptz | |

- **UNIQUE (project_id) WHERE is_daily** — 오늘의 질문 방은 프로젝트마다 정확히 하나. 프로젝트를 만들 때 같은 트랜잭션에서 만든다. 이름 바꾸기·삭제 금지(서비스 계층) — 프로젝트와 함께만 지워진다.
- **목록 순서**: AI 채팅 목록은 `is_daily`가 아닌 방만 **최근에 말한 방부터**(`last_message_at desc`). 오늘의 질문 방은 목록에 없다.
- **서버에 두지 않는 것**: 오른쪽 패널에서 펼친 카드. 메시지를 보낼 때 그때 고른 카드 id를 함께 보내고, AI는 「제목을 …로 바꿔 줘」처럼 카드를 지정하지 않은 말을 그 카드에 적용한다. AI가 카드를 만들거나 고치면 응답을 보고 화면이 그 카드를 펼친다.
- 대화방 삭제: 확인 후 즉시. 메시지·제안·분석 작업이 CASCADE로 지워지고 **카드는 남는다**.

#### `chat_messages`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| chat_id | uuid FK→chat_rooms CASCADE | |
| sender | enum(`ai`,`me`) | |
| body | text | |
| kind | enum(`text`,`link_github`,`github`,`confirm`) | 글이 아닌 답의 종류 ([chat-replies.md](chat-replies.md)) |
| card_id | uuid? FK→experience_cards `ON DELETE SET NULL` | `me`: 이 말이 들어간 카드 / `ai`: 이 질문이 묻는 카드 |
| stage | enum(`situation`,`task`,`action`,`result`)? | AI가 물은 STAR 칸. 다음 답을 어디에 담을지 정한다 |
| feed_state | enum(`fed`,`command`,`held`)? | `me`만. 카드에 담김 / 카드에 담지 않는 말(지시·거절) / 허락 대기 |
| touch | jsonb? | **카드 칩** `{card_id, title, created, fields[]}`. `title`은 그때 제목 스냅샷 — 카드가 지워져도 칩이 남는다 |
| daily_date | date? | 오늘의 질문이면 그 날짜 (한국 날짜) |
| created_at | timestamptz | 방 안 순서 (위에서부터 쌓인다) |

- **UNIQUE (chat_id, daily_date) WHERE daily_date IS NOT NULL** — 하루에 질문 하나.
- **오늘의 질문은 매일 0시(한국 시간) 배치**가 보관하지 않은 프로젝트마다 미리 만든다(보관한 프로젝트는 멈춘다). 질문은 **정해 둔 목록에서 고르고 AI를 쓰지 않는다**(카드와 잇지 않으므로 `card_id`·`stage`는 비운다). 완료한 프로젝트에는 지난 일을 떠올리게 하는 질문만 한다. 그날 답하기 전에 프로젝트를 완료하거나 다시 진행하면 그 상태에 맞는 질문으로 바꾼다. 답은 질문마다 `me` 메시지 하나이고(그날 안에 고치면 그 메시지의 글을 바꾼다) AI 메시지도, 카드 변경도 생기지 않는다. 배치가 다시 돌아도 UNIQUE로 하루 하나.
- 칩을 누를 때 카드 상태는 계산한다: 보임 → 펼치기 / 카드나 프로젝트가 보관됨 → 「보관함에 있는 카드예요」 / 행 없음 → 「지워진 카드예요」. 그래서 `touch.card_id`는 FK가 아닌 jsonb 안의 값이다.
- 「오늘 답했는지」 = 오늘 날짜의 `me` 메시지가 그 방에 있는지 (저장하지 않음). 목록의 점으로는 쓰지 않고, 홈 「오늘의 질문 답하기」가 진행 중이고 아직 답하지 않은 프로젝트를 먼저 보내는 데 쓴다.
- 카드를 지운 뒤의 답(「… 카드를 삭제했어요」)은 일반 글이다.
- 인덱스: `(chat_id, created_at)`, `(card_id)`.

#### `card_change_proposals` — 「카드 바꾸기 전에 묻기」 (메시지 1:0..1)
| 열 | 형 | 설명 |
|---|---|---|
| message_id | uuid **PK FK→chat_messages** CASCADE | `kind='confirm'` 메시지 |
| chat_id | uuid FK→chat_rooms CASCADE | 부분 유일 제약용 |
| op | enum(`create`,`update`,`delete`) | |
| card_id | uuid | `create`는 미리 정한 id. FK 없음(아직 없거나 사라질 수 있다) |
| base_version | int? | 제안할 때 카드 `version`. 반영 때 다르면 `fail` |
| before / after | jsonb? | 바뀔 칸만 앞뒤로 보여 주기 위한 카드 스냅샷 |
| fields | text[] | 바뀌는 칸 |
| held_message_ids | uuid[] | 허락을 기다리며 붙잡아 둔 `me` 메시지 |
| command_message_ids | uuid[] | 「제목을 …로 바꿔 줘」 같은 지시 메시지 |
| follow_up | jsonb? | 허락 뒤 이어서 보낼 AI 말 `{text, stage, card_id, touch}` |
| status | enum(`wait`,`ok`,`no`,`fail`,`merged`) | 반영 / 거절(말은 카드에 담지 않음) / 실패(그사이 카드가 바뀌었거나 지워짐·보관됨) / 새 말과 합쳐 다시 물음 |
| decided_at | timestamptz? | |

- **UNIQUE (chat_id) WHERE status='wait'** — 대화방마다 기다리는 제안은 하나. 기다리는 동안 새 말을 하면 앞 제안은 `merged`(「새 말과 합쳐 다시 물었어요」)로 닫고, 붙잡혀 있던 말과 새 말을 함께 반영한 제안을 새로 만든다.
- 「항상 허용」 = `status='ok'` + `users.card_perm='auto'`를 한 트랜잭션에서.
- **삭제(`op='delete'`)는 토글이 꺼져 있어도 항상 이 제안으로 묻는다** (삭제는 언제나 확인 후 즉시). 이때 「항상 허용」 단추는 없다.
- 반영(`update`)할 때도 지금 카드의 **회고는 그대로 둔다**. 회고는 `version`을 올리지 않으므로, 허락을 기다리는 사이 고친 회고가 제안의 `after`로 덮이지 않게 하려는 것이다.

#### `github_runs` — 레포 분석 작업
화면을 떠나도 이어지므로 서버 작업으로 둔다 (프로토타입은 메모리에서 돌고 새로고침하면 「멈춤」).

| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id, project_id | uuid FK CASCADE | |
| message_id | uuid? FK→chat_messages CASCADE | 대화방에서 돌렸으면. 프로젝트 화면 「GitHub로 경험 카드 만들기」는 비어 있음 |
| repo_github_ids | bigint[] | 분석한 레포들(그 프로젝트에 연결한 것 모두). `connect`(아직 연결 없음)면 비어 있다 |
| commit_count / pr_count | int? | 분석 때 센 값 |
| status | enum(`connect`,`running`,`error`,`ready`,`empty`,`done`) | 「멈춤」은 `running`인데 작업이 살아 있지 않을 때 (계산) |
| step | smallint | 0–4: 레포 정보 → 커밋·PR → 파일 구조 → 코드 → 경험 카드로 정리 |
| error | text? | |
| started_at / finished_at | timestamptz | |

#### `github_run_drafts` — STAR 초안
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| run_id | uuid FK CASCADE | |
| draft_key | varchar | `card_source_keys`와 같은 키 |
| title | varchar(50) | 초안 제목. 정리한 뒤에도 남는다 |
| payload | jsonb? | `{star{}, competencies[], evidence}` 초안 그대로 (이력서 한 줄은 없다 — 카드가 되면 비어 있다) |
| made_card_id | uuid? (FK 없음) | 고른 초안으로 만든 카드. 칩처럼 보임 / 보관함 / 「지워진 카드예요」를 가려야 해서 FK로 비우지 않는다 |

- **고르기 전까지**는 초안이 모두 남아 언제든 돌아와 고를 수 있다(`status='ready'`).
- 「카드 만들기」로 고른 초안이 카드가 되면(`done`) 그 초안은 `payload`를 비우고 `title`·`made_card_id`만 남긴다. 고르지 않은 초안은 남아 있어 「남은 작업 N개 보기」로 다시 고를 수 있다.

### 2.5 지원 기업

#### `applications`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK | |
| company | varchar(40) | 기업 테이블은 두지 않는다 (기업+직무 한 줄이 한 지원) |
| job | varchar(50) | 직무 |
| status | enum(`preparing`,`applied`,`passed`,`failed`) | 칸반: 지원 준비 중 → 지원 완료 → 합격/불합격 |
| board_rank | int | 같은 칸 안 순서 (끌어서 옮기기) |
| deadline | date? | 홈 「마감이 가까운 지원 기업」 |
| posting_url | text? | 채용공고 링크 (항상 보인다) |
| posting_text | text? | 공고 본문. 핵심 역량은 이것으로 그때 계산 (역량 맵은 없앰) |
| memo | text | |
| created_at / updated_at | timestamptz | |

인덱스: `(user_id, status, board_rank)`.

#### `essay_questions` — 자소서 문항 (지원 1:N)
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| application_id | uuid FK CASCADE | |
| sort | int | |
| question | text | |
| char_limit | int? | 글자 수 제한 (기본 800) |
| answer | text | 본문 |
| note | text | |
| ai_draft | jsonb? | 마지막 「AI로 자소서 생성」 `{text, card_ids[]}`. 완료 판단에서 `[ ]` 남았는지 볼 때 |
| prev_answer / prev_ai_draft | text? / jsonb? | 생성 한 번 되돌리기 |

- `essay_question_cards` (question_id, card_id, **PK 둘**) — 고른 경험 카드 N:M, **최대 3장**. 「AI로 자소서 생성」은 1장 이상 골라야 한다 (생성 전에 확인). 카드가 지워지면 CASCADE로 빠진다.
- `essay_question_competencies` (question_id, competency_id) — 문항의 핵심 역량, 최대 3개. 같은 12개 목록.
- 자소서 **완료** = 본문 있음 ∧ `[ ]` 없음 ∧ 글자 수 안 → 계산.

#### `interview_questions` — 면접 질문 (지원 1:N)
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| application_id | uuid FK CASCADE | |
| sort | int | |
| question | text | **UNIQUE (application_id, question)** |
| source | enum(`common`,`competency`,`essay`,`user`) | AI 추천 종류 / 직접 추가 |
| card_id | uuid? FK→experience_cards `ON DELETE SET NULL` | 답에 쓸 카드 하나 |
| note | text | |
| checked | boolean | 준비 끝 |

- `interview_question_competencies` (question_id, competency_id) — 최대 3개.
- **준비도** = (완료한 문항 / 전체 문항 + `checked` 질문 / 전체 질문) / 2. 항목이 없는 쪽 비율은 0 → 계산.

### 2.6 마스터 이력서

#### `resumes` — 계정마다 하나 (1:1)
| 열 | 형 | 설명 |
|---|---|---|
| user_id | uuid **PK FK** | |
| name, headline, email, phone, github_url, blog_url | varchar | 이력서에 찍히는 프로필 (계정 정보와 따로 고칠 수 있다) |
| intro | text | |
| updated_at | timestamptz | |

#### `resume_entries` — 항목
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK | |
| section | enum(`project`,`career`,`activity`,`education`,`award`) | |
| project_id | uuid? FK→projects `ON DELETE CASCADE` | 프로젝트·경력·활동은 경험 위키의 프로젝트를 가져온다. 학력·수상은 비어 있음. 프로젝트가 지워지면 항목도 지운다 (비우면 프로젝트 없는 항목으로 다시 보이게 된다) |
| title, org, role | varchar | |
| period_start / period_end | date? | **달 단위**(그달 1일). 프로젝트를 가져올 때는 프로젝트의 날짜에서 달까지만 쓴다. 수상은 한 달(시작=끝) |
| included | boolean | |
| sort | int | |

- **UNIQUE (user_id, project_id) WHERE project_id IS NOT NULL** — 한 프로젝트는 한 항목으로만.
- 가져온 프로젝트를 보관하면 항목도 지운다(§2.2).
- CHECK: `section IN ('education','award') ↔ project_id IS NULL` — 이력서의 「프로젝트 직접 쓰기」는 없앴다 (§8).

#### `resume_bullets` — 항목 안의 줄
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| entry_id | uuid FK CASCADE | |
| card_id | uuid? FK→experience_cards `ON DELETE CASCADE` | 카드에서 가져온 줄. 카드가 완전히 지워지면 줄도 지운다 |
| text | text? | **직접 쓴 줄에만**. CHECK `(card_id IS NULL) <> (text IS NULL)` |
| included | boolean | |
| sort | int | |
| added_at | timestamptz | |

- **UNIQUE (entry_id, card_id)** — 한 항목에 같은 카드는 한 번.
- 카드에서 가져온 줄은 **문장을 따로 갖지 않는다**. 항상 `experience_cards.resume_line`을 보여 주고, 이력서에서 고치면 카드의 이력서 한 줄을 고친다 — "마스터 이력서와 같은 문장을 공유한다" (§5.3). 프로토타입의 줄별 복사·`_syncLine`·`edited`는 필요 없어진다.

#### `resume_skills`
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK | |
| name | varchar | **UNIQUE (user_id, lower(name))** |
| skill_group | enum(`language`,`framework`,`db_infra`,`tool`) | 언어 / 프레임워크·라이브러리 / DB·인프라 / 도구·협업 |
| from_card_id | uuid? FK→experience_cards SET NULL | 카드에서 뽑았으면 |
| included | boolean | |
| sort | int | |

#### `resume_versions` — 버전 저장·비교·복원
| 열 | 형 | 설명 |
|---|---|---|
| id | uuid **PK** | |
| user_id | uuid FK | |
| name | varchar default '버전 N' | |
| note | text | |
| snapshot | jsonb | `{profile, skills[], entries[{…, bullets[{text, card_id, included}]}]}`. 저장 순간 **카드 문장을 글자로 굳혀** 넣는다 |
| saved_at | timestamptz | |

- 복원하면 현재 이력서를 스냅샷으로 바꾸고, 같은 버전이 없으면 먼저 「복원 전 이력서」를 저장한다. 문장을 공유하므로 복원은 **카드의 이력서 한 줄도 그때 문장으로 바꾼다** (프로토타입과 같음, 아래 5장 결정 #6).

### 2.7 활동

휴지통은 없다. 지우기는 확인 문구 후 즉시 완전 삭제이고, 프로젝트와 경험 카드는 `archived_at`으로 보관한다(§2.2, §4).

#### `activity_logs` — 꾸준히 기록하기(잔디) 원장 *(권장)*
| 열 | 형 | 설명 |
|---|---|---|
| id | bigint **PK** | |
| user_id | uuid FK | |
| local_date | date | 사용자 시간대의 그날 |
| kind | enum(`message`,`card`) | 내가 보낸 말 / 대화가 아닌 곳에서 만든 카드 |
| ref_id | uuid? | |

- 프로토타입은 지금 있는 메시지·카드에서 잔디를 **계산**한다. 그러면 대화방·카드를 지우는 순간 지난 기록이 사라진다. 지워도 남도록 덧붙이기만 하는 원장을 두기를 권한다.
- 연속 기록일·1년 동안 기록한 날은 `(user_id, local_date)` 집계로 계산.

## 3. 관계와 개수 요약

| 관계 | 개수 | 근거 |
|---|---|---|
| 계정 → 프로젝트·카드·대화방·지원 | 1 : N | §5.6 데이터는 계정마다 |
| 계정 → 설정·이력서 | 1 : 1 | |
| 계정 → GitHub 연결 | 1 : 0..1 | GitHub 연결 화면 |
| 프로젝트 → 경험 카드 | 1 : N (카드 쪽 필수) | §5 |
| 프로젝트 → 대화방 | 1 : N, 1개 이상 (오늘의 질문 방) | §5, §5.2 |
| 프로젝트 → 레포 | 1 : N, 레포는 계정 안에서 프로젝트 하나에만 | §5.1, 프로토타입 `linkRepo` |
| 대화방 ↔ 카드 | **직접 관계 없음**. 메시지의 약한 참조만 | §5 |
| 카드 ↔ 역량 | N : M, 카드당 0–3 | §5.3 |
| 자소서 문항 ↔ 카드 | N : M, 문항당 0–3장 (생성하려면 1장 이상) | §7 |
| 면접 질문 → 카드 | N : 0..1 | |
| 이력서 항목 → 프로젝트 | N : 0..1, 프로젝트당 항목 하나 | §7 |
| 이력서 줄 → 카드 | N : 0..1, 항목 안에서 카드당 하나 | §5.3 이력서 한 줄 공유 |

## 4. 지우기·보관 규칙 (FK 동작)

삭제는 모두 **확인 문구 후 즉시 완전 삭제**다. 되살리기는 없다. 보관은 프로젝트와 경험 카드만 된다 (§2.2).

| 이렇게 하면 | 함께 가는 것 | 남는 것 |
|---|---|---|
| 프로젝트 삭제 | 대화방·메시지·카드·근거·이력서 항목·분석 작업 (CASCADE) | 지원 기업 (카드 연결은 아래 카드 삭제 규칙대로) |
| 프로젝트 보관 | 숨김: 대화방·카드. 끊음: 그 카드들의 자소서 연결·이력서 줄·이력서 항목, 면접 `card_id`·기술 `from_card_id` 비움 | 카드 칩, 만든 카드 목록, 중복 방지 키, 레포 연결 |
| 프로젝트 꺼내기 | 대화방·카드가 돌아온다 | 끊은 연결은 돌아오지 않는다 |
| 카드 보관 | 숨김: 그 카드. 끊음: 자소서 연결·이력서 줄, 면접 `card_id`·기술 `from_card_id` 비움 | 카드 칩, 만든 카드 목록, 중복 방지 키. 꺼내도 끊은 연결은 돌아오지 않는다 |
| 카드 삭제 | 역량·중복 키·근거·자소서 연결·이력서 줄 (CASCADE) | 메시지 `card_id`·면접 `card_id` → `SET NULL`. 칩·만든 카드 목록은 스냅샷 제목으로 「지워진 카드예요」 |
| 대화방 삭제 | 메시지·제안·분석 작업 | 카드 ("대화방을 지워도 카드는 남는다") |
| 지원 기업 삭제 | 문항·질문 | 카드 |
| 레포 연결 끊기 | 프로젝트의 레포 열을 비움 | 카드와 근거 |
| 계정 탈퇴 | 전부 (CASCADE) | — |

- 오늘의 질문 방은 혼자 지우거나 이름을 바꿀 수 없다(AI 채팅 목록에도 나오지 않는다). 프로젝트와 함께만 지워진다.
- 대화방 「되돌리기」는 마지막 변경 하나만이다 (§2.4). 카드가 삭제되면 되돌릴 수 없다.

## 5. 결정이 필요한 것

| # | 질문 | 이 문서의 선택 |
|---|---|---|
| 1 | ~~요구사항 §8 "없앤 것"의 오늘의 질문·연속 기록~~ | 해결: 옛 문구라 §8에서 뺐다. 오늘의 질문(§5.2)과 연속 기록일(§6 홈)은 **있는 기능**으로 모델링 |
| 2 | ~~프로젝트당 레포 1개 vs N개~~ | 해결(§2.2): **N개** (`project_repos`) |
| 3 | ~~휴지통: 소프트 삭제 vs JSON 복사~~ | 해결: 휴지통이 없다. 삭제는 확인 후 즉시 완전 삭제, 보관은 프로젝트와 경험 카드(§2.2) |
| 4 | 대화 카드와 GitHub 초안이 같은 이야기일 때 합치는 기준 (열린 질문) | `card_source_keys`에 키를 더 붙여 표시만. 합치는 규칙은 미정 |
| 5 | ~~코드 원문 저장~~ | 해결(§2.3): 저장하지 않고 커밋 sha로 그때 불러온다 |
| 6 | 이력서 버전을 복원할 때 카드의 이력서 한 줄도 바꾸나 | 바꾼다. 문장을 공유한다는 요구사항(§5.3)을 따르면 피할 수 없다. 카드를 건드리지 않으려면 줄마다 덮어쓴 문장을 두는 **요구사항 변경**이 필요 |
| 7 | 지원 기업별 '제출용 이력서' (열린 질문) | 생기면 `resume_versions`에 `application_id?`를 더하는 방식이 가장 가벼움 |
| 8 | 잔디를 계산 vs 원장 | 원장(`activity_logs`) 권장 |
| 9 | 면접 질문 역량도 최대 3개인가 | 프로토타입은 질문에서 자동으로 뽑을 때만 3개로 자른다. 자소서와 맞춰 DB에서도 3개로 |
| 10 | ~~예시 계정~~ | 해결(§2.1): 예시 계정·예시 프로젝트 없음. 개발은 시드 + 개발용 로그인 |
| 12 | ~~GitHub 키를 가진 카드가 휴지통의 프로젝트 묶음 안에 있을 때 다시 분석하면~~ | 해결: 휴지통이 없다. 보관한 프로젝트의 카드는 키가 남아 다시 만들지 않는다(§2.3) |
| 11 | 오늘의 질문 생성: 조회 때 vs 배치 | 매일 0시(한국 시간) 배치로 미리 만들고 UNIQUE로 중복 방지(§2.4). 날짜는 한국 날짜 |

## 6. 프로토타입 → 테이블 대응

| 프로토타입 (`rewrite-proto-v15`) | 테이블 |
|---|---|
| `rewrite-accounts[]`, `state.user` | `users` (+ `auth_sessions`, `push_tokens`, `user_consents` 새로 생김) |
| `projects[]` / `.repos[]` | `projects` · `project_repos`. `status`는 없앰(기간으로 계산), `role` → `details`, `stack` → `tech_stack`, 카테고리 새로 생김 |
| `experiences[]` | `experience_cards` |
| `.keywords[]` | `card_competencies` |
| `.key`, `.evidence.keys[]` | `card_source_keys` |
| `.evidence.{commits,prs,files}` | `evidence_commits` · `evidence_prs` · `evidence_files` |
| `.rev` / `.titled`, `.auto`, `.period`, `.role`, `.summary`, `.evidence.files[].code` | `version` / 모두 없앰 |
| `chats[]` (`daily`, `title`) | `chat_rooms`. `last` → `last_change`, `updatedAt` → `last_message_at`. `focus`(기기에만)·`named`는 없앰 |
| `chats[].msgs[]` (`done`/`command`/`hold`) | `chat_messages` (`feed_state`) |
| `msg.pending` | `card_change_proposals` |
| `msg.gh` (`drafts`, `picked`, `madeIds`) | `github_runs`, `github_run_drafts` |
| `github` | `github_connections` |
| `applications[]` / `.essays[]` / `.interview[]` | `applications` / `essay_questions` (+`_cards`, `_competencies`) / `interview_questions` |
| `resume.{profile,entries,bullets,skills,versions}` (`bullet.edited`은 없앰) | `resumes`, `resume_entries`, `resume_bullets`, `resume_skills`, `resume_versions` |
| `archive[]` | `projects.archived_at` (휴지통 `trash[]`는 없어졌다) |
| `shelf[]` (따로 보관한 카드) | `experience_cards.archived_at` |
| `rewrite-tl-fold`, `rewrite-chat-fold` | 저장하지 않음 (기기마다 기억) |
| 패널 너비, 입력 중 글 | 저장하지 않음 |
