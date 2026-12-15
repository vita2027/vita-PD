"""헤드리스 Chrome 을 파이프로 조종한다 (표준 라이브러리만 쓴다. Node, Playwright 가 필요 없다)."""
import json
import os
import select
import shutil
import subprocess
import tempfile
import time

CHROMES = [
    os.environ.get("CHROME", ""),
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    shutil.which("google-chrome") or "",
    shutil.which("chromium") or "",
]


class Chrome:
    def __init__(self):
        exe = next((c for c in CHROMES if c and os.path.exists(c)), None)
        if not exe:
            raise SystemExit("Chrome 을 찾지 못했어요. CHROME=<실행 파일 경로> 를 주고 다시 실행해 주세요.")
        self.dir = tempfile.mkdtemp(prefix="vita-capture-")
        to_r, self.w = os.pipe()
        self.r, from_w = os.pipe()

        def wire():  # Chrome 은 3번에서 읽고 4번에 쓴다
            a, b = os.dup(to_r), os.dup(from_w)
            os.dup2(a, 3)
            os.dup2(b, 4)

        self.p = subprocess.Popen(
            [exe, "--headless=new", "--remote-debugging-pipe", f"--user-data-dir={self.dir}", "--no-first-run",
             "--no-default-browser-check", "--hide-scrollbars", "--force-color-profile=srgb", "--lang=ko-KR", "about:blank"],
            preexec_fn=wire, close_fds=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.close(to_r)
        os.close(from_w)
        self.buf = b""
        self.n = 0
        self.session = None
        self.events = []
        target = self.send("Target.createTarget", url="about:blank")["targetId"]
        self.session = self.send("Target.attachToTarget", targetId=target, flatten=True)["sessionId"]

    def _read(self, timeout):
        end = time.time() + timeout
        while b"\0" not in self.buf:
            left = end - time.time()
            if left <= 0 or not select.select([self.r], [], [], left)[0]:
                raise TimeoutError("Chrome 이 답하지 않아요")
            data = os.read(self.r, 1 << 20)
            if not data:
                raise RuntimeError("Chrome 이 꺼졌어요")
            self.buf += data
        raw, self.buf = self.buf.split(b"\0", 1)
        return json.loads(raw)

    def send(self, method, _timeout=60, **params):
        self.n += 1
        msg = {"id": self.n, "method": method, "params": params}
        if self.session:
            msg["sessionId"] = self.session
        data = json.dumps(msg).encode() + b"\0"
        while data:
            data = data[os.write(self.w, data):]
        while True:
            m = self._read(_timeout)
            if m.get("id") == self.n:
                if "error" in m:
                    raise RuntimeError(f"{method}: {m['error'].get('message')}")
                return m["result"]
            if "method" in m:
                self.events.append(m)

    def wait(self, method, timeout=30):
        while True:
            for i, m in enumerate(self.events):
                if m["method"] == method:
                    del self.events[: i + 1]
                    return m["params"]
            m = self._read(timeout)
            if "method" in m:
                self.events.append(m)

    def js(self, code, timeout=60):
        r = self.send("Runtime.evaluate", _timeout=timeout, expression=code, awaitPromise=True, returnByValue=True, userGesture=True)
        if "exceptionDetails" in r:
            d = r["exceptionDetails"]
            raise RuntimeError((d.get("exception") or {}).get("description") or d.get("text"))
        return r["result"].get("value")

    def close(self):
        try:
            self.p.terminate()
            self.p.wait(10)
        except Exception:
            self.p.kill()
        shutil.rmtree(self.dir, ignore_errors=True)
