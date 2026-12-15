#!/usr/bin/env python3
"""프로토타입의 모든 화면·상황을 헤드리스 Chrome 으로 재현해 Figma Scripter 파일을 만든다.

  python3 figma/capture/capture.py                 전부 캡처하고 figma/dist/vita-screens.js 를 만든다
  python3 figma/capture/capture.py --check         파일은 만들지 않고 시나리오가 모두 재현되는지만 본다
  python3 figma/capture/capture.py --check --missing   앱에는 있는데 어느 화면에도 나오지 않은 문구를 알려 준다
  python3 figma/capture/capture.py --only A01,D*   몇 개만 (파일은 만들지 않는다. 사진은 figma/.out/shots)
"""
import argparse
import base64
import datetime
import fnmatch
import functools
import http.server
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(ROOT, "figma", ".out")
sys.path.insert(0, HERE)
from cdp import Chrome  # noqa: E402
from convert import STYLES, Pack, convert, count  # noqa: E402

DESKTOP = (1920, 1080)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def handle_error(self, *a):
        pass


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 256  # 기본값 5 로는 여러 Chrome 이 한꺼번에 여는 파일을 놓친다

    def handle_error(self, *a):
        pass


def serve():
    s = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=os.path.join(ROOT, "prototype")))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s.server_address[1]


def read(name):
    with open(os.path.join(HERE, name), encoding="utf-8") as f:
        return f.read()


def local_font(c):
    return c.js("(() => { const g = document.createElement('canvas').getContext('2d'); const w = (f) => { g.font = '40px ' + f; return g.measureText('경험 Wiki 123').width; }; return w('Pretendard, monospace') !== w('monospace') && w('Pretendard, serif') !== w('serif'); })()")


def prepare(c):
    for d in ("Page", "Runtime", "DOM", "DOMSnapshot", "Log"):
        c.send(d + ".enable")
    if local_font(c):  # 이 컴퓨터에 Pretendard 가 있으면 그것을 쓴다 (빠르고, Figma 에서 보는 글꼴과도 같다)
        c.send("Network.enable")
        c.send("Network.setBlockedURLs", urls=["*cdn.jsdelivr.net*"])
    c.send("Page.addScriptToEvaluateOnNewDocument", source=read("page.js") + "\n" + read("scenarios.js"))


def viewport(c, w, h):
    c.send("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=1, mobile=False)


def loaded(c, cap):
    end = time.time() + 60  # 처음에는 글꼴을 받느라 오래 걸린다
    while time.time() < end:
        try:
            if c.js(f"document.readyState === 'complete' && !!window.App && !!App.rerender && location.search === '?cap={cap}'"):
                return
        except RuntimeError:  # 페이지가 바뀌는 중
            pass
        time.sleep(0.03)
    raise TimeoutError("페이지가 열리지 않아요")


def play(c, port, sc):
    """시나리오 하나를 재현한다. 끝나면 화면이 그 상황에 멈춰 있다. 돌려주는 값: (너비, 높이, 오류들)"""
    w, h = sc.get("w") or DESKTOP[0], sc.get("h") or DESKTOP[1]
    c.events.clear()
    viewport(c, w, h)
    c.send("Emulation.setEmulatedMedia", features=[{"name": "prefers-reduced-motion", "value": "no-preference" if sc.get("motion") else "reduce"}])
    c.send("Page.navigate", url=f"http://127.0.0.1:{port}/index.html?cap={sc['id']}")
    loaded(c, sc["id"])
    c.js("CAP.run()")
    for _ in range(3):  # 높이를 바꾸면 내용도 다시 놓이므로 맞을 때까지
        full = c.js("CAP.height()")
        if full == h:
            break
        h = full
        viewport(c, w, h)
        c.js("CAP.wait(80)")
    c.js("CAP.settle()")
    errors = []
    for e in c.events:
        if e["method"] == "Runtime.exceptionThrown":
            d = e["params"]["exceptionDetails"]
            errors.append(((d.get("exception") or {}).get("description") or d.get("text", "")).split("\n")[0])
    return w, h, errors


TOKENS = """(() => { const out = []; for (const r of document.styleSheets[1].cssRules) if (r.selectorText === ':root') for (const k of r.style) {
  const v = r.style.getPropertyValue(k).trim(); const m = k.match(/^--(white|[a-z]+-\\d+)$/); if (m && /^#[0-9a-f]{6}$/i.test(v)) out.push([m[1].replace('-', '/'), v.slice(1).toLowerCase()]); } return out; })()"""
ACCOUNTS = {"demo": "예시 계정", "new": "가입만 한 빈 계정", "fresh": "시작하기 전 계정", "none": "로그인 전"}


def missing(screens):
    """앱 소스의 한글 문구 가운데 어느 화면에도 나오지 않은 것. 빠뜨린 상황을 찾는 실마리다"""
    seen = []

    def walk(n):
        seen.append(n.get("s") or n["n"])
        for k in n.get("k", []):
            walk(k)
    for s in screens:
        walk(s["tree"])
    flat = lambda t: re.sub(r"\s+", "", t)
    text = flat("\n".join(seen))
    out = []
    js = os.path.join(ROOT, "prototype", "js")
    for d, _, files in os.walk(js):
        for name in sorted(files):
            if name.startswith("seed") or name in ("data.js", "essay-writer.js", "icons.js"):
                continue
            with open(os.path.join(d, name), encoding="utf-8") as f:
                for no, line in enumerate(f, 1):
                    line = re.sub(r"(^|\s)//.*$|/\*.*?\*/|^\s*/?\*.*$", "", line)
                    for lit in re.findall(r"'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`|>([^<>`']*[가-힣][^<>`']*)<", line):
                        for part in re.split(r"\$\{[^}]*\}+|<[^>]*>|[`{}$]", "".join(lit)):
                            if len(re.findall("[가-힣]", part)) >= 4 and flat(part) not in text:
                                out.append(f"{os.path.relpath(os.path.join(d, name), js)}:{no}  {part.strip()[:90]}")
    return sorted(set(out))


def lines(data, size=1000):
    t = base64.b64encode(data).decode()
    return "[\n" + ",\n".join(f"'{t[i:i + size]}'" for i in range(0, len(t), size)) + ",\n]"


def small_png(name):
    src = os.path.join(ROOT, "prototype", "assets", "figma", name)
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, name)
        if subprocess.run(["sips", "-Z", "300", src, "--out", out], capture_output=True).returncode:
            out = src
        with open(out, "rb") as f:
            return f.read()


def write(path, screens, tokens):
    pack, groups = Pack(), []
    for s in screens:
        if not groups or groups[-1]["name"] != s["group"]:
            groups.append({"name": s["group"], "screens": []})
        s["tree"]["n"] = s["id"]
        groups[-1]["screens"].append({"id": s["id"], "title": s["title"], "note": s["note"], "where": f"{s['url']}  ·  {ACCOUNTS[s['as']]}  ·  {s['w']}×{s['h']}",
                                      "w": s["w"], "h": s["h"], "i": pack.add(dict(s["tree"], x=0, y=0))})
    raw = json.dumps(pack.items, ensure_ascii=False, separators=(",", ":")).encode()
    z = zlib.compressobj(9, zlib.DEFLATED, -15)
    data = z.compress(raw) + z.flush()
    date = datetime.date.today().isoformat()
    meta = {"size": len(raw), "items": len(pack.items), "count": len(screens), "date": date, "tokens": tokens, "layers": sum(count(s["tree"]) for s in screens), "groups": groups}
    pngs = sorted({r[4] for r in pack.items if r[0] == "I"})
    js = read("render.js").replace("__COUNT__", str(len(screens))).replace("__DATE__", date)
    js = js.replace("__META__", json.dumps(meta, ensure_ascii=False, indent=0))
    js = js.replace("__IMAGES__", "{" + ",".join(f"'{n}': {lines(small_png(n))}" for n in pngs) + "}").replace("__DATA__", lines(data))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(js)
    print(f"{os.path.relpath(path, ROOT)}  {len(js.encode()) / 1024:.0f}KB, 레이어 {meta['layers']}개 (서로 다른 모양 {len(pack.items)}개)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", default="")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--missing", action="store_true")
    ap.add_argument("--jobs", type=int, default=4)
    a = ap.parse_args()
    started = time.time()
    port = serve()
    os.makedirs(os.path.join(OUT, "shots"), exist_ok=True)
    first = Chrome()
    try:
        prepare(first)
        first.send("Page.navigate", url=f"http://127.0.0.1:{port}/index.html")
        first.wait("Page.loadEventFired")
        scenarios = first.js("CAP.list.map((s) => ({ id: s.id, group: s.group, title: s.title, hash: s.hash, note: s.note, w: s.w, h: s.h, motion: !!s.motion, as: s.as || 'demo' }))")
        tokens = first.js(TOKENS)
    finally:
        first.close()
    ids = [s["id"] for s in scenarios]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        raise SystemExit(f"번호가 겹쳐요: {sorted(dup)}")
    picks = [p for p in a.only.split(",") if p]
    todo = [s for s in scenarios if not picks or any(fnmatch.fnmatch(s["id"], p) for p in picks)]

    results, failed, lock, queue = {}, {}, threading.Lock(), list(todo)

    def work():
        c = Chrome()
        try:
            prepare(c)
            while True:
                with lock:
                    if not queue:
                        return
                    sc = queue.pop(0)
                for attempt in (1, 2):
                    try:
                        w, h, errors = play(c, port, sc)
                        if errors:
                            raise RuntimeError("앱 오류: " + " / ".join(errors))
                        shot = c.send("Page.captureScreenshot", format="png")["data"]
                        with open(os.path.join(OUT, "shots", sc["id"] + ".png"), "wb") as f:
                            f.write(base64.b64decode(shot))
                        url = c.js("decodeURIComponent(location.hash)")
                        caps = c.js("CAP.collect().then((r) => r.out)")
                        snap = c.send("DOMSnapshot.captureSnapshot", computedStyles=STYLES, includePaintOrder=True)
                        results[sc["id"]] = dict(sc, w=w, h=h, url=url, tree=convert(snap, caps, w, h))
                        break
                    except Exception as e:  # 한 화면이 실패해도 나머지는 계속한다
                        if attempt == 2:
                            failed[sc["id"]] = f"{sc['title']}: {str(e).splitlines()[0]}"
                            if isinstance(e, TimeoutError):
                                c.close()
                                c = Chrome()
                                prepare(c)
                with lock:
                    n = len(results) + len(failed)
                    if n % 40 == 0:
                        print(f"  {n}/{len(todo)}", flush=True)
        finally:
            c.close()

    threads = [threading.Thread(target=work) for _ in range(min(a.jobs, len(todo)))]
    [t.start() for t in threads]
    [t.join() for t in threads]
    for i in ids:
        if i in failed:
            print(f"실패 {i} {failed[i]}")
    print(f"{len(results)}/{len(todo)} 화면, {time.time() - started:.0f}초")
    if a.missing and not failed:
        print("\n".join(missing([results[s["id"]] for s in todo])))
    if failed:
        raise SystemExit("실패한 화면이 있어서 파일을 만들지 않았어요.")
    if not a.check:
        dist = os.path.join(ROOT, "figma", "dist", "vita-screens.js") if not picks else os.path.join(OUT, "part.js")
        write(dist, [results[s["id"]] for s in todo], tokens)


if __name__ == "__main__":
    main()
