"""문장 자료 읽기. data/NN.json이 원본이고, 영상 화면의 글자로 확정했다."""
import json, pathlib, re

H = pathlib.Path(__file__).parent
EPS = [tuple(l.split(maxsplit=1)) for l in (H / "episodes.txt").read_text().splitlines() if l.strip()]  # (번호, "영상ID 제목")


def load():
    out = []
    for n, rest in EPS:
        f = H / f"data/{int(n):02d}.json"
        if f.exists():
            vid, title = rest.split(maxsplit=1)
            out.append(dict(n=int(n), id=vid, title=title, s=json.loads(f.read_text())))
    return out


def step(s: dict, k: int) -> str:
    """k단계까지 이어 붙인 영어. app.js의 step과 같아야 한다."""
    t = " ".join(s["en"][:k + 1])
    return t if k == len(s["en"]) - 1 or t[-1] in "?!" else re.sub(r"[,.]+$", "", t) + ("?" if s.get("q") and "?" not in t else "")


# 이런 동사 뒤의 that은 빼도 맞다
THAT = re.compile(r"\b(think|thought|know|knew|heard|hear|say|said|says|hope|hoped|believe|feel|felt|sure|told|tell|realize|realized|found|find|glad|afraid|sorry|happy|noticed|mentioned|worried|wish|guess) (me |you |him |her |us |them )?that\b", re.I)


def optional(s: dict) -> list:
    full = " ".join(s["en"])
    return s.get("opt") or (["that"] if len(re.findall(r"\bthat\b", full, re.I)) == len(THAT.findall(full)) > 0 else [])
