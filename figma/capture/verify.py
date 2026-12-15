#!/usr/bin/env python3
"""만든 Scripter 파일을 가짜 Figma 에서 실행하고, 그린 화면을 앱 사진(figma/.out/shots)과 비교한다.

  python3 figma/capture/verify.py            figma/dist/vita-screens.js 전부
  python3 figma/capture/verify.py part       방금 --only 로 만든 figma/.out/part.js
그린 사진은 figma/.out/drawn, 전체 배치는 figma/.out/board.png
"""
import base64
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from capture import OUT, ROOT, viewport  # noqa: E402
from cdp import Chrome  # noqa: E402

LIMIT = 0.006  # 다른 칸이 이보다 많으면 알려 준다


def main():
    part = "part" in sys.argv[1:]
    path = os.path.join(OUT, "part.js") if part else os.path.join(ROOT, "figma", "dist", "vita-screens.js")
    with open(path, encoding="utf-8") as f:
        src = f.read()
    with open(os.path.join(HERE, "mock.js"), encoding="utf-8") as f:
        mock = f.read()
    os.makedirs(os.path.join(OUT, "drawn"), exist_ok=True)
    c = Chrome()
    try:
        c.js(mock)
        import json
        r = c.js(f"MOCK.run({json.dumps(src)})", timeout=600)
        print("\n".join(r["prints"]), "\n페이지:", r["pages"])
        rows = []
        for i in r["ids"]:
            w, h = c.js(f"MOCK.show('{i}')")
            viewport(c, int(w), int(h))
            c.js("new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))")
            drawn = c.send("Page.captureScreenshot", format="png")["data"]
            with open(os.path.join(OUT, "drawn", i + ".png"), "wb") as f:
                f.write(base64.b64decode(drawn))
            with open(os.path.join(OUT, "shots", i + ".png"), "rb") as f:
                shot = base64.b64encode(f.read()).decode()
            d = c.js(f"MOCK.diff('{shot}', '{drawn}')")
            rows.append((d["rate"], i, d["size"], d["spots"]))
        rows.sort(reverse=True)
        bad = [x for x in rows if x[0] > LIMIT or not x[2]]
        for rate, i, size, spots in rows[:15] if not bad else bad[:60]:
            print(f"{i}  다른 칸 {rate * 100:.2f}%{'' if size else '  크기가 달라요'}  {spots}")
        print(f"{len(rows)}개 비교, 평균 {sum(x[0] for x in rows) / len(rows) * 100:.3f}%, 확인할 화면 {len(bad)}개")
        w, h = c.js("MOCK.board()")
        viewport(c, int(w) + 1, min(int(h) + 1, 12000))
        with open(os.path.join(OUT, "board.png"), "wb") as f:
            f.write(base64.b64decode(c.send("Page.captureScreenshot", _timeout=120, format="png")["data"]))
    finally:
        c.close()


if __name__ == "__main__":
    main()
