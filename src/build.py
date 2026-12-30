"""자료 + style.css + app.js → ../index.html 한 파일. /usr/bin/python3 build.py"""
import json
from lib import H, load, optional

eps = [dict(n=e["n"], id=e["id"], title=e["title"], s=[
    {k: v for k, v in dict(e=s["en"], k=s["kc"], o=s.get("ov") or None, ko=s["ko"], t=s["t"], q=s.get("q") or None, n=s.get("note"), a=s.get("alt"), opt=optional(s) or None,
                           x=[[*x[:4], x[4] if len(x) > 4 else []] for x in s["x"]]).items() if v is not None}
    for s in e["s"]]) for e in load()]
t = (H / "page.html").read_text()
data = json.dumps(eps, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
for mark, val in (("/*CSS*/", (H / "style.css").read_text()), ("/*DATA*/", data), ("/*JS*/", (H / "app.js").read_text())):
    assert t.count(mark) == 1, mark
    t = t.replace(mark, val)
(H.parent / "index.html").write_text(t)
print(len(eps), "편", sum(len(e["s"]) for e in eps), "문장", len(t.encode()) // 1024, "KB")
