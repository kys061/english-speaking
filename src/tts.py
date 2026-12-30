"""단계별 문장(여자 목소리)과 전체 문장(남자 목소리)을 ../a/에 만든다. ~/youtube-summaries/.venv-tts/bin/python tts.py [편 번호...]
이미 있는 파일은 글이 그대로면 건너뛴다(글은 a.json에 적어 둔다)."""
import asyncio, json, sys
import edge_tts
from lib import H, load, step

OUT = H.parent / "a"; OUT.mkdir(exist_ok=True); LOG = H / "a.json"
SLOW = {"29-18-1"}  # 보통 속도에서 lawyer spoke가 lawyers spoke로 들려 조금 늦춘다
made = json.loads(LOG.read_text()) if LOG.exists() else {}
want = {int(x) for x in sys.argv[1:]}
jobs = {}
for e in load():
    if want and e["n"] not in want: continue
    for no, s in enumerate(e["s"], 1):
        last = len(s["en"]) - 1
        for k in range(last + 1): jobs[f"{e['n']}-{no}-{k}"] = (step(s, k), "en-US-AvaNeural")
        jobs[f"{e['n']}-{no}-m"] = (step(s, last), "en-US-AndrewNeural")
todo = {n: j for n, j in jobs.items() if made.get(n) != j[0] or not (OUT / f"{n}.mp3").exists()}
print(len(jobs), "개 가운데", len(todo), "개 만들기", flush=True)


async def one(sem, name, text, voice):
    async with sem:
        for n in range(5):
            try:
                f = OUT / f"{name}.mp3"
                await edge_tts.Communicate(text if text[-1] in ".?!" else text + ".", voice, rate="-12%" if name in SLOW else "-6%").save(str(f))
                assert f.stat().st_size > 2500, "너무 짧음"
                made[name] = text
                return
            except Exception as e:  # 네트워크 오류는 다시 시도하고, 끝내 안 되면 알린다
                err = e; await asyncio.sleep(3 * n + 2)
        print("실패", name, err, flush=True)


async def main():
    sem = asyncio.Semaphore(4)
    try: await asyncio.gather(*(one(sem, n, *j) for n, j in todo.items()))
    finally: LOG.write_text(json.dumps(made, ensure_ascii=False, indent=0, sort_keys=True))
    print("없는 파일", [n for n in jobs if not (OUT / f"{n}.mp3").exists()][:20], sum(f.stat().st_size for f in OUT.glob("*.mp3")) // 2**20, "MB")

asyncio.run(main())
