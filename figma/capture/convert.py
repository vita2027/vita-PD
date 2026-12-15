"""Chrome 의 화면 스냅숏을 Figma 레이어 나무로 바꾼다.

노드 = {t, n, x, y, w, h, ...}  (x, y 는 부모 기준, 만들 때는 화면 기준으로 들고 있다가 마지막에 바꾼다)
  t: F 상자 | T 글 | S 아이콘(svg) | I 그림
  F: f 면색 [색] 또는 {a 각도, s [[색, 위치]]} · b [색, 위, 오른쪽, 아래, 왼쪽] · r [네 모서리] · e 그림자 [[색, x, y, 번짐]] · o 투명도 · c 넘치면 자름 · k 자식
  T: s 글 · z 크기 · g 굵기 · l 줄높이 · p 자간 · c 색 · a 정렬(C, R) · u 밑줄/취소선 · m 고정폭
"""
import math
import re

STYLES = ["display", "visibility", "opacity", "background-color", "background-image", "background-size", "background-position",
          "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
          "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
          "border-top-style", "border-right-style", "border-bottom-style", "border-left-style",
          "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius",
          "box-shadow", "filter", "overflow-x", "overflow-y", "color", "font-family", "font-size", "font-weight", "line-height", "letter-spacing",
          "text-align", "text-decoration-line", "text-decoration-color", "padding-left", "text-overflow", "-webkit-line-clamp", "clip-path", "transform", "z-index", "position", "fill",
          "padding-right", "list-style-type", "white-space"]
SIDES = ("top", "right", "bottom", "left")
CORNERS = ("top-left", "top-right", "bottom-right", "bottom-left")
NAMED = {"BUTTON": "버튼", "A": "링크", "INPUT": "입력칸", "TEXTAREA": "입력칸", "SELECT": "선택칸", "NAV": "메뉴", "HEADER": "머리", "MAIN": "본문", "ASIDE": "옆면",
         "SECTION": "구역", "FORM": "양식", "UL": "목록", "OL": "목록", "LI": "항목", "ARTICLE": "항목", "LABEL": "라벨", "DIALOG": "창"}
CLASSES = {"sidebar": "사이드바", "topbar": "상단바", "modal-backdrop": "창 배경", "modal": "창", "toast": "알림", "mobile-nav": "아래 메뉴", "menu-list": "메뉴 목록", "exp-card": "경험 카드",
           "folder": "프로젝트 폴더", "ap-card": "기업 카드", "banner": "안내", "empty": "빈 화면", "paper": "이력서", "chat-tree": "대화방 목록", "chat-room": "대화", "chat-card": "경험 카드 패널",
           "chat-m": "말", "chat-form": "보내기", "page": "본문", "auth-brand": "소개", "auth-form": "양식", "choice": "고르는 줄", "switch": "켜고 끄기", "pager": "쪽 번호", "steps": "단계", "page-head": "제목 줄"}


def px(v):
    try:
        return float(v.replace("px", ""))
    except ValueError:
        return 0.0


def color(v):
    """rgb(…) → 'rrggbb' 또는 'rrggbbaa'. 투명하면 None"""
    m = re.match(r"rgba?\(([^)]+)\)", v or "")
    if not m:
        return None
    p = [float(x) for x in re.split(r"[,\s/]+", m.group(1).strip())]
    a = p[3] if len(p) > 3 else 1
    if a <= 0.004:
        return None
    return "%02x%02x%02x" % tuple(int(round(c)) for c in p[:3]) + ("" if a >= 0.996 else "%02x" % int(round(a * 255)))


def shadows(v):
    out = []
    if v and v != "none":
        for s in re.split(r",(?![^(]*\))", v):
            c = color(s.strip())
            n = [px(x) for x in re.findall(r"(-?[\d.]+)px", s)]
            if c and len(n) >= 3:
                out.append((c, n[0], n[1], n[2], n[3] if len(n) > 3 else 0, "inset" in s))
    return out


def rnd(v):
    v = round(v, 2)
    return int(v) if v == int(v) else v


def hit(a, b):
    return a[0] < b[2] - .1 and a[2] > b[0] + .1 and a[1] < b[3] - .1 and a[3] > b[1] + .1


def cut(a, b):
    return (max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3]))


def convert(snap, caps, width, height):
    strs, doc = snap["strings"], snap["documents"][0]
    nodes, lay, tb = doc["nodes"], doc["layout"], doc["textBoxes"]
    parent, names = nodes["parentIndex"], nodes["nodeName"]
    S = lambda i: strs[i] if i >= 0 else ""
    attrs = [{S(a[k]): S(a[k + 1]) for k in range(0, len(a), 2)} for a in nodes["attributes"]]
    pseudo = dict(zip(nodes["pseudoType"]["index"], (S(v) for v in nodes["pseudoType"]["value"])))
    boxes = {}
    for k, li in enumerate(tb["layoutIndex"]):
        boxes.setdefault(li, []).append((tb["bounds"][k], tb["start"][k], tb["length"][k]))
    by_node, texts = {}, {}
    for li, ni in enumerate(lay["nodeIndex"]):
        if lay["text"][li] >= 0:
            texts.setdefault(ni, []).append(li)
        elif ni not in by_node:
            by_node[ni] = li
    kids = {}
    for i, p in enumerate(parent):
        kids.setdefault(p, []).append(i)
    style = lambda li: dict(zip(STYLES, (S(v) for v in lay["styles"][li])))
    styles, zooms = {ni: style(li) for ni, li in by_node.items()}, {}
    html = next(i for i in range(len(parent)) if S(names[i]) == "HTML")
    body = next(i for i in range(len(parent)) if S(names[i]) == "BODY")
    view = (0, 0, width, height)
    root = {"t": "F", "n": "", "x": 0, "y": 0, "w": width, "h": height, "c": 1, "k": [], "ni": body}
    bg = color(styles[body]["background-color"]) or "ffffff"
    root["f"] = [bg]
    stacks = set(lay["stackingContexts"]["index"])

    def label(ni, tag, st):
        a = attrs[ni]
        if pseudo.get(ni):
            return "장식"
        for c in a.get("class", "").split():
            if c in CLASSES:
                return CLASSES[c]
        kind = NAMED.get(tag) or (a.get("class", "").split() or [""])[0] or "상자"
        t = a.get("aria-label") or a.get("placeholder") or (text_of(ni) if tag in ("BUTTON", "A", "LABEL") else "")
        return f"{kind}: {t[:24]}" if t else kind

    def text_of(ni):
        out, todo = [], [ni]
        while todo:
            i = todo.pop(0)
            if nodes["nodeType"][i] == 3 and i in texts:
                out.append(S(nodes["nodeValue"][i]))
            todo = kids.get(i, []) + todo
        return re.sub(r"\s+", " ", "".join(out)).strip()

    def emit(box, paint, node):
        node["_p"] = (paint, len(box["k"]))
        box["k"].append(node)

    def svg_shape(inner, w, h):
        return f'<svg width="{rnd(w)}" height="{rnd(h)}" viewBox="0 0 {rnd(w)} {rnd(h)}" fill="none" xmlns="http://www.w3.org/2000/svg">{inner}</svg>'

    def hexa(c):
        return f"#{c[:6]}\"" + (f' {{}}-opacity="{int(c[6:], 16) / 255:.3f}"' if len(c) > 6 else "")

    def walk(ni, box, clip, stack, ctx):
        """box: 지금 담는 상자, clip: 보이는 범위, stack: 쌓임 맥락의 (상자, 범위), ctx: 글자에 물려주는 것"""
        tag = S(names[ni])
        if "data-cap-skip" in attrs[ni]:
            return
        if ni in texts and nodes["nodeType"][ni] == 3 or pseudo.get(ni) and ni in texts:
            for li in texts[ni]:
                put_text(li, ni, box, clip, ctx)
        if ni not in by_node:
            for k in kids.get(ni, []):
                walk(k, box, clip, stack, ctx)
            return
        li = by_node[ni]
        st = styles[ni]
        if st["display"] == "none":
            return
        b = lay["bounds"][li]
        x, y, w, h = b
        paint = lay["paintOrders"][li]
        zoom = float(attrs[ni].get("data-cap-zoom", ctx["zoom"]))
        ctx = dict(ctx, zoom=zoom)
        if st["z-index"] not in ("auto", "") and int(st["z-index"]) >= 3 and st["position"] in ("absolute", "fixed"):
            box, clip = stack  # 메뉴나 말풍선: 옆 카드에 가리지 않게 쌓임 맥락까지 올린다
            ctx = dict(ctx, fade=None)
        if tag in ("svg", "IMG"):
            for c in own(ni):
                if hit((x, y, x + w, y + h), clip) and st["visibility"] != "hidden" and float(st["opacity"]) > 0:
                    o = float(st["opacity"])
                    n = {"t": "S", "n": "아이콘" if w <= 40 else "그림", "x": x, "y": y, "w": w, "h": h, "s": c["s"]} if c["k"] == "svg" else {"t": "I", "n": "그림", "x": x, "y": y, "w": w, "h": h, "i": c["src"]}
                    if o < .99:
                        n["o"] = rnd(o)
                    emit(box, paint, n)
            if tag == "svg":
                svg_text(ni, box, clip, ctx)
            return
        seen = st["visibility"] != "hidden"
        rect = (x, y, x + w, y + h)
        bc = color(st["background-color"]) if seen else None
        grad = None
        gm = re.match(r"linear-gradient\((.+)\)$", re.split(r",(?![^(]*(?:\([^()]*\)[^()]*)*\))", st["background-image"])[0]) if seen else None
        if gm:
            parts = re.split(r",(?![^(]*\))", gm.group(1))
            ang = 180.0
            if parts[0].strip().endswith("deg"):
                ang = float(parts.pop(0).strip()[:-3])
            stops = [(color(p.strip()) or "ffffff00", p) for p in parts]
            stops = [[c, rnd(float(m.group(1)) / 100) if (m := re.search(r"([\d.]+)%\s*$", p)) else rnd(i / max(1, len(stops) - 1))] for i, (c, p) in enumerate(stops)]
            size = st["background-size"].split(",")[0].split()
            if len({c for c, _ in stops}) == 1:  # 한 가지 색: 밑줄·취소선이나 강조 면
                if len(size) == 2 and size[1].endswith("px"):
                    ctx = dict(ctx, line=(stops[0][0], px(size[1]))) if not size[0].startswith("0") else ctx
                elif size and not size[0].startswith("0"):
                    bc = stops[0][0]
            else:
                grad = {"a": rnd(ang), "s": stops}
                if len(size) == 2 and size[1].endswith("px") and ang == 180 and h:
                    grad["s"] = [[c, round(p * px(size[1]) / h, 4)] for c, p in stops]
        bw = [px(st[f"border-{s}-width"]) * zoom if st[f"border-{s}-style"] not in ("none", "hidden") else 0 for s in SIDES]
        bcol = [color(st[f"border-{s}-color"]) for s in SIDES]
        bw = [v if c and seen else 0 for v, c in zip(bw, bcol)]
        rad = []
        for c in CORNERS:
            v = st[f"border-{c}-radius"].split()[0]
            rad.append(min(float(v[:-1]) / 100 * min(w, h) if v.endswith("%") else px(v) * zoom, min(w, h) / 2))
        sh = shadows(st["box-shadow"]) if seen else []
        fm = re.match(r"drop-shadow\((.+)\)$", st["filter"])
        if fm and seen:
            sh += [(c, a, d, e * 2, 0, False) for c, a, d, e, *_ in shadows(fm.group(1))]
        rings = [s for s in sh if s[3] == 0 and s[1] == 0 and s[2] == 0 and s[4] > 0]
        drops = [s for s in sh if s not in rings and not s[5]]
        op = float(st["opacity"])
        if op <= .01:
            return
        tr = [float(v) for v in re.findall(r"-?[\d.e-]+", st["transform"])] if st["transform"].startswith("matrix(") else None
        turned = bool(tr and (abs(tr[1]) > .01 or abs(tr[2]) > .01))
        visual = bool(bc or grad or any(bw) or drops)
        clips = st["overflow-x"] != "visible" or st["overflow-y"] != "visible"

        # 모양이 특별한 것들은 작은 svg 로
        special = None
        if visual and w > 0 and h > 0:
            cp = re.match(r"polygon\((.+)\)$", st["clip-path"])
            if cp and bc:
                pts = " ".join(",".join(str(rnd((float(v[:-1]) / 100 if v.endswith("%") else px(v) / d) * d)) for v, d in zip(p.split(), (w, h))) for p in cp.group(1).split(","))
                special = f'<polygon points="{pts}" fill="#{bc[:6]}"/>'
            elif turned and bw[1] and bw[2]:  # 45도 돌린 체크 표시
                t = bw[1]
                special = f'<path d="M{rnd(w * .12)} {rnd(h * .52)} L{rnd(w * .38)} {rnd(h * .78)} L{rnd(w * .88)} {rnd(h * .2)}" stroke="#{bcol[1][:6]}" stroke-width="{rnd(t)}"/>'
            elif w == h and rad[0] >= w / 2 - .5 and bw[0] and not bw[1] and bcol[1] is None and px(st["border-right-width"]) > 0:  # 도는 동그라미
                r = (w - bw[0]) / 2
                d = r * math.sqrt(.5)
                special = f'<path d="M{rnd(w / 2 + d)} {rnd(h / 2 + d)} A{rnd(r)} {rnd(r)} 0 1 1 {rnd(w / 2 + d)} {rnd(h / 2 - d)}" stroke="#{bcol[0][:6]}" stroke-width="{rnd(bw[0])}"/>'
        if special:
            if hit(rect, clip):
                emit(box, paint, {"t": "S", "n": "장식", "x": x, "y": y, "w": w, "h": h, "s": svg_shape(special, w, h)})
            return

        inner = cut(rect, clip) if clips else clip
        fade = ctx.get("fade")
        # 여러 줄에 걸친 글 강조: 줄마다 면을 그린다
        lines = []
        if st["display"] == "inline" and (bc or rings or any(s[5] for s in sh)) and h > 0:
            todo = [ni]
            while todo:
                i = todo.pop()
                todo += kids.get(i, [])
                lines += [bb for l in texts.get(i, []) for bb, _, n in boxes.get(l, []) if bb[2] > 0]
        if lines:
            if max(bb[1] for bb in lines) - min(bb[1] for bb in lines) < 3:  # 한 줄이면 안쪽 여백까지
                lines = [b]
            for bb in lines:
                if hit((bb[0], bb[1], bb[0] + bb[2], bb[1] + bb[3]), clip):
                    emit(box, paint, {"t": "F", "n": "강조", "x": bb[0], "y": bb[1], "w": bb[2], "h": bb[3], "f": [bc or rings[0][0]], "r": [rnd(v) for v in rad], "k": []})
                    for s in sh:
                        if s[5]:
                            emit(box, paint, {"t": "F", "n": "밑줄", "x": bb[0], "y": bb[1] + bb[3] - abs(s[2]), "w": bb[2], "h": abs(s[2]), "f": [s[0]], "k": []})
            visual = False
        elif rings and hit(rect, clip):
            for s in sorted((s for s in rings if not s[5]), key=lambda s: -s[4]):
                g = s[4]
                emit(box, paint, {"t": "F", "n": "테두리 강조", "x": x - g, "y": y - g, "w": w + 2 * g, "h": h + 2 * g, "f": [s[0]], "r": [rnd(v + g) if v else 0 for v in rad], "k": []})
            for s in rings:
                if s[5] and any(bw):
                    bw = [v + s[4] for v in bw]
        drawn = visual and w > 0 and h > 0
        group = tag in NAMED or any(c in CLASSES for c in attrs[ni].get("class", "").split())
        if w > 0 and h > 0 and (drawn or clips or op < .99 or group) and tag not in ("BODY", "HTML"):
            if not hit(rect, clip) and (clips or drawn and not kids.get(ni)):
                return
            f = {"t": "F", "n": label(ni, tag, st), "x": x, "y": y, "w": w, "h": h, "k": [], "_g": group, "_v": drawn or op < .99}
            if drawn:
                if grad:
                    f["f"] = grad
                elif bc:
                    f["f"] = [bc]
                if any(bw):
                    f["b"] = [next(c for v, c in zip(bw, bcol) if v)] + [rnd(v) for v in bw]
                if drops:
                    f["e"] = [[c, rnd(a), rnd(d), rnd(e)] for c, a, d, e, *_ in drops]
            if any(rad) and (drawn or clips):
                f["r"] = [rnd(v) for v in rad]
            if op < .99:
                f["o"] = rnd(op)
            if clips:
                f["_c"] = 1
            emit(box, paint, f)
            box = f
        if li in stacks:
            stack = (box, inner)
        if clips and not (st["position"] == "static" and False):
            clip = inner
        clamp = st["-webkit-line-clamp"]
        if clamp not in ("none", ""):
            ctx = dict(ctx, clamp=int(clamp), right=x + w, bottom=y + h)
        elif st["text-overflow"] == "ellipsis" and clips:
            ctx = dict(ctx, ell=True, right=x + w - px(st["padding-right"]) * zoom)
        ctx = dict(ctx, st=st)
        if st["text-decoration-line"] != "none":
            dc = color(st["text-decoration-color"])
            if st["text-decoration-line"] == "line-through" and dc and dc != color(st["color"]):
                ctx["line"] = (dc, max(1, px(st["font-size"]) * zoom / 14))
            else:
                ctx["deco"] = st["text-decoration-line"]
        if st["display"] == "list-item" and st["list-style-type"] == "disc" and seen:
            fs = px(st["font-size"]) * zoom
            lh = px(st["line-height"]) * zoom or fs * 1.5
            r = fs * .18
            if hit((x - fs, y, x, y + lh), clip):
                emit(box, paint, {"t": "F", "n": "글머리표", "x": x - fs * .7 - r, "y": y + lh / 2 - r, "w": 2 * r, "h": 2 * r, "f": [color(st["color"])], "r": [rnd(r)] * 4, "k": []})
        for c in own(ni):
            if c["k"] == "img":
                emit(box, paint, {"t": "I", "n": "그림", "x": lay_pseudo(ni)[0], "y": lay_pseudo(ni)[1], "w": lay_pseudo(ni)[2], "h": lay_pseudo(ni)[3], "i": c["src"]})
            elif c["k"] == "bg":
                bb = c["b"]
                if hit((bb[0], bb[1], bb[0] + bb[2], bb[1] + bb[3]), clip):
                    emit(box, paint, {"t": "S", "n": "아이콘", "x": bb[0], "y": bb[1], "w": bb[2], "h": bb[3], "s": c["s"]})
            elif c["k"] == "tx" and seen:
                bb = c["b"]
                if hit((bb[0], bb[1], bb[0] + bb[2], bb[1] + bb[3]), clip):
                    t = c["t"]
                    if c["cut"]:
                        t = shorten(t, 0, 0, px(st["font-size"]), full=bb[2])
                    put_run(t, bb[0], bb[1], bb[2], c["lh"], st, box, paint, dict(ctx, deco=None), color(c["color"]))
        if tag in ("INPUT", "TEXTAREA", "SELECT"):
            return
        for k in kids.get(ni, []):
            walk(k, box, clip, stack, ctx)

    def own(ni):
        v = attrs[ni].get("data-cap")
        return [caps[int(i)] for i in v.split(",")] if v else []

    def lay_pseudo(ni):
        for k in kids.get(ni, []):
            if pseudo.get(k) == "before" and k in by_node:
                return lay["bounds"][by_node[k]]
        return lay["bounds"][by_node[ni]]

    def svg_text(ni, box, clip, ctx):
        todo = list(kids.get(ni, []))
        while todo:
            i = todo.pop(0)
            todo = kids.get(i, []) + todo
            if i in texts and nodes["nodeType"][i] == 3:
                p = parent[i]
                while p not in styles:
                    p = parent[p]
                st, o, q = styles[p], 1.0, p
                while q != parent[ni]:
                    o *= float(styles[q]["opacity"]) if q in styles else 1
                    q = parent[q]
                for li in texts[i]:
                    if o > .01 and color(st["fill"]):
                        put_text(li, i, box, clip, dict(ctx, st=st, clamp=None, ell=False, o=o), color(st["fill"]), center=True)

    def advance(ch, fs):
        o = ord(ch)
        return fs * (.25 if ch == " " else .87 if o > 0x1100 else .58)

    def shorten(t, w, room, fs, full=None):
        """말줄임: 남는 자리에 맞게 줄이고 … 를 붙인다"""
        if full is not None:
            w, room = sum(advance(c, fs) for c in t), full
        while t and w + fs * .8 > room:
            w -= advance(t[-1], fs)
            t = t[:-1]
        return t.rstrip() + "…"

    def put_text(li, ni, box, clip, ctx, col=None, center=False):
        st = ctx["st"]
        col = col or color(st["color"])
        if st["visibility"] == "hidden" or not col:
            return
        s = S(lay["text"][li])
        fs = px(st["font-size"]) * ctx["zoom"]
        rows = []
        raw = s.encode("utf-16-le")
        for bb, a, n in boxes.get(li, []):
            t = raw[a * 2:(a + n) * 2].decode("utf-16-le", "ignore")
            if bb[2] <= 0 or not t.strip():
                continue
            if rows and abs(rows[-1][1] - bb[1]) < 3:
                rows[-1][4] += t
                rows[-1][2] = bb[0] + bb[2] - rows[-1][0]
            else:
                lead = len(t) - len(t.lstrip(" \n\t"))
                sp = advance(" ", fs) * lead if not st["white-space"].startswith("pre") else 0
                rows.append([bb[0] + sp, bb[1], bb[2] - sp, bb[3], t.lstrip(" \n\t") if sp else t])
        if ctx.get("clamp"):  # 잘린 줄은 빼고 마지막 줄에 …
            keep = [r for r in rows if r[1] + r[3] / 2 < ctx["bottom"]]
            if len(keep) < len(rows) and keep and "…" not in keep[-1][4]:
                keep[-1][4] = shorten(keep[-1][4], keep[-1][2], ctx["right"] - keep[-1][0], fs)
            rows = keep
        elif ctx.get("ell") and rows and rows[0][0] + rows[0][2] > ctx["right"] + 1:
            r = rows[0]
            if r[0] >= ctx["right"]:
                return
            r[4] = shorten(r[4], r[2], ctx["right"] - r[0], fs)
            r[2] = ctx["right"] - r[0]
        lh = px(st["line-height"]) * ctx["zoom"] if st["line-height"] != "normal" else 0
        rows = [r for r in rows if hit((r[0], r[1], r[0] + r[2], r[1] + r[3]), clip)]
        if not rows:
            return
        paint = lay["paintOrders"][li]
        lh = lh or rows[0][3]
        if ctx.get("line"):
            for r in rows:
                emit(box, paint, {"t": "F", "n": "취소선", "x": r[0], "y": r[1] + r[3] * .54, "w": r[2], "h": ctx["line"][1], "f": [ctx["line"][0]], "k": []})
        groups = [[rows[0]]]
        al = st["text-align"]
        for r in rows[1:]:
            q = groups[-1][-1]
            same = abs(r[0] - groups[-1][0][0]) < 1 or al == "center" and abs(r[0] + r[2] / 2 - q[0] - q[2] / 2) < 1.5 or al in ("right", "end") and abs(r[0] + r[2] - q[0] - q[2]) < 1.5
            if same and abs(r[1] - q[1] - lh) < 1.5:
                groups[-1].append(r)
            else:
                groups.append([r])
        for g in groups:
            gx = min(r[0] for r in g)
            gw = max(r[0] + r[2] for r in g) - gx
            put_run("\n".join(r[4].rstrip() for r in g), gx, g[0][1] + g[0][3] / 2 - lh / 2, gw, lh, st, box, paint, ctx, col, center)

    def put_run(t, x, y, w, lh, st, box, paint, ctx, col=None, center=False):
        n = {"t": "T", "n": "", "x": x, "y": y, "w": w, "h": lh * (t.count("\n") + 1), "s": t, "z": rnd(px(st["font-size"]) * ctx["zoom"]), "g": int(float(st["font-weight"])), "l": rnd(lh), "c": col or color(st["color"]) or "000000"}
        if ctx.get("o", 1) < .99:
            n["o"] = rnd(ctx["o"])
        ls = px(st["letter-spacing"]) * ctx["zoom"] if st["letter-spacing"] != "normal" else 0
        if abs(ls) > .004:
            n["p"] = round(ls, 3)
        if "mono" in st["font-family"].split(",")[0]:
            n["m"] = 1
        d = ctx.get("deco") or ""
        if "line-through" in d:
            n["u"] = "S"
        elif "underline" in d:
            n["u"] = "U"
        al = st["text-align"]
        if center or al == "center":
            n["a"] = "C"
        elif al in ("right", "end"):
            n["a"] = "R"
        emit(box, paint, n)

    def finish(n):
        """그리는 차례로 세우고, 쓸모없는 상자를 풀고, 부모 기준 자리로 바꾼다"""
        out = []
        for k in sorted(n["k"], key=lambda k: k["_p"]):
            if k["t"] == "F":
                finish(k)
                if not k["_v"] if "_v" in k else False:
                    over = any(c["x"] < -.6 or c["y"] < -.6 or c["x"] + c["w"] > k["w"] + .6 or c["y"] + c["h"] > k["h"] + .6 for c in k["k"])
                    if not k["k"]:
                        continue
                    if not k.get("_g") and not (k.get("_c") and over) or len(k["k"]) == 1 and not over and k["k"][0]["t"] == "F":
                        for c in k["k"]:
                            c["x"] += k["x"]
                            c["y"] += k["y"]
                        out += k["k"]
                        continue
                if k.get("_c"):
                    k["c"] = 1
            out.append(k)
        for k in out:
            k["x"] -= n["x"]
            k["y"] -= n["y"]
        n["k"] = out

    walk(html, root, view, (root, view), {"zoom": 1.0, "st": styles[body]})
    finish(root)
    return root


class Pack:
    """같은 모양은 한 번만 적는다. 나무를 [번호 매긴 모양들]과 자리로 바꾼다"""

    def __init__(self):
        self.items, self.index = [], {}

    def add(self, n):
        t = n["t"]
        size = [rnd(n["w"]), rnd(n["h"])]
        opt = {k: n[k] for k in ("o", "r", "b", "e", "c", "u", "m", "p", "a") if k in n and n[k] not in (None, [0, 0, 0, 0])}
        if "r" in opt and len(set(opt["r"])) == 1:
            opt["r"] = opt["r"][0]
        if t == "T":
            opt.pop("c", None)
            rec = ["T", size[0], n["s"], n["z"], n["g"], n["l"], n["c"]]
        elif t == "S":
            rec = ["S", *size, n["n"], self.intern(["X", n["s"]])]
        elif t == "I":
            rec = ["I", *size, n["n"], n["i"]]
        else:
            rec = ["F", *size, n["n"], n.get("f", 0), [v for k in n["k"] for v in (self.add(k), rnd(k["x"]), rnd(k["y"]))]]
        if opt:
            rec.append(opt)
        return self.intern(rec)

    def intern(self, rec):
        key = repr(rec)
        if key not in self.index:
            self.index[key] = len(self.items)
            self.items.append(rec)
        return self.index[key]


def count(n):
    return 1 + sum(count(k) for k in n.get("k", []))
