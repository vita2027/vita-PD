# Figma 스크립트

## 모든 화면과 상황 (`dist/vita-screens.js`)

앱(prototype)을 브라우저에서 실제로 움직여 화면마다 모든 상황을 만들고, 그 모습을 편집할 수 있는 Figma 레이어로 옮겨요.
손으로 따라 그리지 않아서 앱을 고치면 다시 만들기만 하면 돼요. Claude Code 에서는 `/figma-screens` 라고 하면 돼요.

```bash
python3 figma/capture/capture.py                     # figma/dist/vita-screens.js 를 만든다 (1분쯤)
python3 figma/capture/verify.py                      # 가짜 Figma 에서 실행하고 앱 사진과 비교한다
python3 figma/capture/capture.py --check --missing   # 앱에는 있는데 어느 화면에도 나오지 않은 문구
python3 figma/capture/capture.py --only 'D*,S05'     # 몇 개만. 사진은 figma/.out/shots
```

필요한 것은 Python 3 와 Chrome 뿐이에요. Pretendard 를 설치해 두면 글자 너비까지 같아요.

**실행**: Figma 디자인 파일에서 Plugins → Scripter 를 열고 `figma/dist/vita-screens.js` 를 통째로 붙여 넣은 뒤 ▶.

- **「vita 화면」 페이지**에 그려요. 실행할 때마다 그 페이지 안을 모두 지우고 새로 그려요. 예전 「Rewrite v1」 페이지가 있으면 비우고 이 페이지로 바꿔요.
- 구역은 세로로 놓고, 「경험 타임라인」부터는 오른쪽 새 세로줄에 놓아요. 나누는 곳은 `capture/render.js` 의 `NEW_COLUMN` 에서 바꿔요.
- 다른 페이지는 건드리지 않아요. 파일 전체를 비우려면 맨 위 `CLEAR_EVERY_PAGE` 를 `true` 로 바꿔요.
- 페이지를 더 만들 수 없으면(Starter 플랜은 3개까지) 빈 페이지를 쓰고, 빈 페이지도 없으면 아무것도 지우지 않고 알려 줘요.
- 색은 「vita 색」 변수에 연결돼요. 레이어는 자리를 고정해 놓았고 오토 레이아웃은 아니에요.

| 파일 | 하는 일 |
|---|---|
| `capture/scenarios.js` | **그릴 화면과 상황 전부.** 한 줄이 화면 하나 |
| `capture/page.js` | 시계·네트워크를 고정하고, 누르기·적기 같은 도구를 준다 |
| `capture/capture.py`, `cdp.py` | Chrome 을 움직여 캡처하고 파일을 만든다 |
| `capture/convert.py` | 화면을 Figma 레이어로 바꾼다 |
| `capture/render.js` | Scripter 에서 도는 부분 |
| `capture/verify.py`, `mock.js` | 가짜 Figma 로 그려 앱 사진과 비교한다 |
