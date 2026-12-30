"""완성된 사이트를 실제 크롬 엔진에서 써 본다. /usr/bin/python3 test.py [화면 저장 폴더] [부분]
말 인식은 가짜(FakeSR)로 흉내 낸다. 녹음은 크롬의 가짜 마이크를 쓴다."""
import functools, http.server, json, pathlib, re, subprocess, sys, threading
from playwright.sync_api import sync_playwright
from lib import H, load, step

ROOT = H.parent; SHOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] else None
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{srv.server_port}/index.html"
EPS = load(); S = {e["n"] * 100 + j: s for e in EPS for j, s in enumerate(e["s"], 1)}; EN = {e["n"]: [e["n"] * 100 + j for j in range(1, len(e["s"]) + 1)] for e in EPS}
last = lambda i: len(S[i]["en"]) - 1
full = lambda i: step(S[i], last(i))
SR = """window.__say=[];window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){const s=window.__say.shift();if(s==='DEAD'){this.dead=1;return}if(s==='WAKE'){this.dead=1;this.onstart&&this.onstart();return}setTimeout(()=>{
 if(typeof s==='string'||!s){this.onerror&&this.onerror({error:s||'no-speech'})}else{for(const ev of s)this.onresult({results:ev.map(([f,...a])=>Object.assign(a.map(transcript=>({transcript})),{isFinal:f}))})}
 this.onend()},30)} stop(){} abort(){this.dead||setTimeout(()=>this.onend(),0)}};"""
# 화면이 바뀐 직후의 누르기를 무시하는 0.35초를 검사에서는 건너뛴다(두 번 누르기 검사는 그대로 둔다)
FAST = "{const f=performance.now.bind(performance);let j=0;performance.now=()=>f()+(j+=1000)};"
KEY = "jim-speaking"
errs, n = [], 0


def ok(c, m):
    global n
    n += 1
    if not c: errs.append(m); print("실패:", m, flush=True)


def page(b, sr=True, init="", fast=True, url=URL, sound=True, **kw):
    c = b.new_context(**({"viewport": {"width": 390, "height": 844}} | kw)); p = c.new_page()
    p.on("pageerror", lambda e: errs.append(f"오류 {e}") or print("오류", e))
    p.on("console", lambda m: m.type == "error" and sound and (errs.append(m.text + str(m.location)), print("콘솔", m.text, m.location)))
    p.on("request", lambda r: sound and not r.url.startswith((URL[:-10], "blob:", "data:", "file:")) and errs.append("바깥 요청 " + r.url))
    if not sound: p.route("**/*.mp3", lambda r: r.abort())
    p.add_init_script((SR if sr else "delete window.webkitSpeechRecognition;delete window.SpeechRecognition;") + (FAST if fast else "") + init)
    p.goto(url); p.set_default_timeout(20000); return p


def fits(p, where):
    w = p.evaluate("[document.documentElement.scrollWidth, innerWidth]"); ok(w[0] <= w[1], f"가로 넘침 {where} {w}")
    small = p.evaluate("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<43).map(b=>b.textContent)")
    ok(not small, f"작은 단추 {where} {small}")


def shot(p, name):
    if SHOT: SHOT.mkdir(exist_ok=True, parents=True); p.screenshot(path=SHOT / f"{name}.png", full_page=True)


do = lambda p, d: (p.click(f"[data-do={d}]"), p.wait_for_timeout(25))  # 주소(#) 바뀜은 한 박자 뒤에 그려진다
tap = lambda p, s: (p.click(s), p.wait_for_timeout(25))
mem = lambda p: p.evaluate(f"JSON.parse(localStorage.getItem('{KEY}'))")
title = lambda p: p.inner_text(".ans h2")
flat = lambda t: " ".join(t.split())
MODES = ("grow", "shadow", "speak", "blank", "order", "write", "dict")
BAD = "다시 볼 문장이에요"


def jump(p, m, i):
    """i번 문장 하나만 바로 연다."""
    p.evaluate("([k,m,i])=>{const o=JSON.parse(localStorage[k]||'{\"v\":1}');o.cur={m,q:[i],i:0,k:0,from:'',name:'시험',steps:[],ok:[]};localStorage[k]=JSON.stringify(o)}", [KEY, m, i]); p.goto("about:blank"); p.goto(URL); do(p, "resume")


def answer(p, m, i, bad, k=None):
    """한 문제에 답하고 채점한다."""
    if m in ("grow", "speak", "write", "dict"): p.fill("#say", "banana" if bad else step(S[i], last(i) if k is None else k).lower().rstrip(".?!"))
    elif m == "order":
        want = [re.sub(r"[.,?!]", "", w) for w in full(i).split()]
        if bad: want = want[1:] + want[:1]
        for w in want: p.evaluate("w=>[...document.querySelectorAll('#pool button')].find(b=>b.textContent.toLowerCase()===w.toLowerCase()).click()", w)
    else:
        for j, x in enumerate(S[i]["x"]): p.fill(f"#g{j}", "zzz" if bad else x[0].upper())
    do(p, "grade")


def solve(p, m, ids, wrong=()):
    """한 문제 방식을 처음부터 끝까지 푼다. wrong에 든 문장은 틀리게 답한다."""
    for at, i in enumerate(ids):
        bad = i in wrong; w = f"{m} {i}"
        ok(p.inner_text(".top .dim") == f"{at+1} / {len(ids)}" and f"{i//100}편 {i%100}번" in p.inner_text("#app"), f"{w} 차례")
        if m == "shadow": fits(p, w); do(p, "self0" if bad else "self1"); continue
        for k in range(last(i) + 1) if m == "grow" else [last(i)]:
            if m != "dict": ok(S[i]["ko"] in p.inner_text("#q") or m == "order", f"{w} 우리말")
            fits(p, w); answer(p, m, i, bad, k); ok(title(p) == (BAD if bad else "정확해요"), f"{w}-{k} {title(p)}")
            ok(flat(p.inner_text(".ans .en")) == step(S[i], k), f"{w}-{k} 정답 표시 {p.inner_text('.ans .en')}"); fits(p, w + " 정답"); do(p, "next")
    ok(p.inner_text("h1") == f"{len(ids)}문장 중 {len(ids)-len(wrong)}문장 맞음", f"{m} 결과 {p.inner_text('h1')}"); fits(p, m + " 결과")


def grading(b):
    # 1. 모든 편, 모든 문장의 자료와 채점 (화면 없이 함수로)
    hooked = ROOT / "src/_test.html"; hooked.write_text((ROOT / "index.html").read_text().replace("\nshow();\n}\n</script>", "\nshow();window.T={D,IDS,E,best,step,full,words,norm,variants,bare};\n}\n</script>"))
    p = page(b, url=URL.replace("index.html", "src/_test.html")); got = p.evaluate("T.IDS"); ok(got == list(S), f"문장 수 {len(got)} / {len(S)}")
    steps = p.evaluate("T.IDS.map(i=>T.D[i].e.map((_,k)=>T.step(i,k)))"); ok(steps == [[step(s, k) for k in range(len(s["en"]))] for s in S.values()], "단계 문장이 소리 글과 같음")
    for m in p.evaluate("""()=>{const bad=[],{D,IDS,best,step,full,words,norm,variants}=T;for(const i of IDS){const s=D[i];
      s.e.forEach((_,k)=>{const t=step(i,k);for(const u of [t,t.toUpperCase(),t.replace(/[.,?!]/g,''),t.replace(/'/g,'’')]){const g=best(i,k,u);if(g.score!==1||g.anti||g.alt)bad.push(`자기 채점 ${i}-${k} ${u} ${g.score}`)}
        for(const v of variants(i,k)){const g=best(i,k,v.t);if(g.score!==1||g.anti)bad.push(`다른 답 ${i}-${k} ${v.t}`)}});
      const w=words(i);if(w.some(x=>!x||/[.,?!]/.test(x)))bad.push(`낱말 ${i} ${w}`);
      if(best(i,s.last,w.slice(0,Math.ceil(w.length/2)).join(' ')).score>=.85)bad.push(`반만 말해도 맞음 ${i}`);
      if(s.e.length!==s.k.length||s.x.length<1)bad.push(`조각 ${i}`)}return bad}"""): ok(False, m)
    ok(True, "함수 검사")
    for i, said, good in [(2901, "I heard there's a good restaurant across the street so would you like to go with me", 1), (2901, "I heard there is a good restaurant across the road so do you want to go with me", 1), (2903, "I was not planning to buy a coat but this one is too nice to pass up", 1), (2903, "I wasnt planning to buy a coat but this one is too good to pass up", 1),
                          (2904, "The shopping mall is full of people searching for gifts before Christmas", 1), (2908, "Exercising for thirty minutes everyday is better than doing nothing at all", 1), (2910, "Regular check ups can help you detect health problems at an early stage", 1), (2913, "I really want to apply for this job but I am not sure whether I’m qualified enough", 1),
                          (2915, "how was your first commute to work after moving further away from the office", 1), (2919, "Residents are starting to worry about the rising crime rates in their neighbourhood", 1), (2907, "He earns money", 0), (2917, "I decided to take the subway", 0),
                          (114, "We played soccer for about ten minutes during lunchtime", 1), (505, "You have to maintain a speed of 80km/h on the highway", 1), (319, "it's supposed to go down to 5 degrees below 0 tonight", 1), (1806, "If you are over 18 you are eligible to apply for this program", 1), (1308, "This movie was made based on a true story that happened in the nineteenth century", 1),
                          (2510, "We visited the history museum which was built more than 100 years ago", 1), (518, "If you buy this I'll give you a 20% discount as a special event", 1), (1711, "I think we'd better leave a little early how about 9:00", 1), (1812, "My son goes to school from 8 to 3 so I have time to work", 1), (610, None, 1)]:
        if said is None: said = full(i).replace("é", "e")
        g = p.evaluate("([i,s])=>{const g=T.best(i,T.D[i].last,s);return [g.score,g.anti]}", [i, said]); ok((g[0] == 1 and not g[1]) == bool(good), f"채점 {said} {g}")
    for i in S:
        if S[i].get("note"): ok(S[i].get("alt") and all(p.evaluate("([i,s])=>{const g=T.best(i,T.D[i].last,s);return g.score===1&&!g.anti&&g.alt}", [i, a]) for a in S[i]["alt"]), f"참고에서 권한 문장도 정답 {i}")
    pen = lambda i, s: p.evaluate("([i,s])=>{const g=T.best(i,T.D[i].last,s,true);return g.score===1&&!g.anti}", [i, s])
    for i, a, c, good in [(802, "It's been", "It is been", 0), (802, "It's been", "It has been", 1), (804, "He's been", "He is been", 0), (804, "He's been", "He has been", 1), (320, "'d better", " would better", 0), (320, "'d better", " had better", 1), (812, "I had known", "I'd known", 1), (917, "I had been", "I'd been", 1), (2413, "She has invited", "She's invited", 1), (318, "He has enrolled", "He's enrolled", 1),
                          (923, "we had planned", "we'd planned", 1), (2405, "she had lived", "she'd lived", 1), (2520, "I had forgotten", "I'd forgotten", 1), (1019, "I think I", "I think that I", 1), (2901, "good restaurant", "goodrestaurant", 0), (114, "lunch time", "lunchtime", 1), (2901, "I heard that there", "I heard there", 1), (2901, "there is a", "there's a", 1)]:
        ok(a in full(i) and pen(i, full(i).replace(a, c)) == bool(good), f"쓰기 채점 {i} {a} → {c}")
    for m in p.evaluate("""()=>{const bad=[],{D,IDS,best,full,step,variants}=T;for(const i of IDS){const s=full(i),w=s.split(' ');
      w.forEach((x,j)=>{const y=/n't/.test(x)?x.replace("can't",'can').replace("won't",'will').replace("n't",''):/^(not|never|no|nobody|nothing|without|hardly|rarely)[.,?!]?$/i.test(x)?'':null;if(y===null)return;
        const g=best(i,D[i].last,[...w.slice(0,j),y,...w.slice(j+1)].join(' '));if(g.score>=.85&&!g.anti)bad.push(`부정하는 말이 빠져도 맞음 ${i} ${x}`)});
      for(const v of variants(i,D[i].last)){const g=best(i,D[i].last,v.t,true);if(g.score!==1||g.anti)bad.push(`쓰기 자기 채점 ${i} ${v.t}`)}}return bad}"""): ok(False, m)
    for a, c in [("It's 7:00 a.m.", "it is 7 am"), ("twenty-five people", "25 people"), ("at seven o'clock", "at 7"), ("50%", "fifty percent"), ("$20", "20 dollars"), ("I'm gonna go", "i am going to go"), ("e-mail", "email"), ("colour", "color"), ("cancelled", "canceled"), ("childcare", "child care"), ("5 km", "five kilometers"), ("1,000", "1000"), ("I can't", "I cannot"), ("Let's go", "let us go")]:
        ok(p.evaluate("([a,c])=>T.norm(a).join(' ')===T.norm(c).join(' ')", [a, c]), f"같은 표기 {a} = {c} {p.evaluate('a=>T.norm(a)', a)}")
    ok(p.evaluate("T.norm('its').join()!==T.norm(\"it's\").join()"), "its와 it's는 다르다"); hooked.unlink()


def walk(b, eps):
    """고른 편을 일곱 방식으로 끝까지 푼다"""
    # 2. 두 편을 일곱 방식으로 끝까지: 틀린 문장만 다시, 기록, 이어서 하기
    p = page(b); fits(p, "첫 화면"); shot(p, "01_home"); ok(p.locator("[data-ep]").count() == len(EPS), "편 목록"); done_n = 0
    for e in eps:
        ids = EN[e]; bad = (ids[2], ids[14]); tap(p, f"[data-ep='{e}']"); fits(p, f"{e}편"); shot(p, f"02_ep{e}"); ok(p.inner_text("h1") == f"{e}편", "편 화면")
        for m in MODES:
            tap(p, f"[data-start={m}]"); e == 29 and shot(p, f"03_{m}"); solve(p, m, ids, bad); r = mem(p)["last"][m]
            ok([int(i) for i in ids if r[str(i)] == 0] == list(bad), f"{m} 틀린 문장 기록"); e == 29 and m == "write" and shot(p, "04_result")
            do(p, "retry"); ok(p.inner_text(".top .dim") == "1 / 2", f"{m} 틀린 것만 다시"); do(p, "leave"); ok(p.inner_text("h1") == f"{e}편", "나가면 편으로")
            ok(p.inner_text(f"[data-start={m}][data-only]") == "틀린 2문장만" and "1번 끝까지" in p.inner_text("#app"), f"{m} 틀린 문장 단추")
        shot(p, f"05_ep{e}_after"); do(p, "home")
    p.reload(); ok("이어서 하기" in p.inner_text("#app"), "다시 열어도 이어서 하기"); shot(p, "06_home_after"); do(p, "resume"); ok(p.inner_text(".top .dim") == "1 / 2", "이어서 하기"); p.go_back(); p.wait_for_timeout(50); ok(p.locator("[data-ep]").count() == len(EPS), "뒤로 가기는 첫 화면")
    ok(f"오늘 {len(MODES)*sum(len(EN[e]) for e in eps)}문장을" in p.inner_text("#app"), "오늘 푼 문장 수")
    return p


def first(b): walk(b, [EPS[0]["n"]])


def modes(b):
    p = walk(b, [29])
    # 3. 복습 날짜: 틀리면 내일, 맞으면 3일 뒤부터 늘어난다
    ok("오늘 복습할" not in p.inner_text("#app"), "오늘은 복습 없음"); box = mem(p)["box"]; t = p.evaluate("Math.floor((Date.now()-new Date().getTimezoneOffset()*6e4)/864e5)")
    ok(box["2903"][0] == 0 and box["2903"][1] == t + 1, f"틀린 문장은 내일 {box['2903']} {t}"); ok(box["2901"] == [1, t + 3], f"맞은 문장은 3일 뒤 {box['2901']}")
    p.evaluate("k=>{const o=JSON.parse(localStorage[k]);for(const i in o.box)o.box[i][1]-=3;o.cur=null;localStorage[k]=JSON.stringify(o)}", KEY); p.reload(); ok("오늘 복습할 문장" in p.inner_text("#app"), "사흘 뒤 복습"); shot(p, "07_due")
    tap(p, "[data-mixed=due][data-m=speak]"); q = mem(p)["cur"]["q"]; ok(len(q) == 20 and q[0] % 100 in (3, 15), f"복습은 밀린 것부터 20개 {q}"); i = q[-1]; before = mem(p)["box"][str(i)]
    p.evaluate("k=>{const o=JSON.parse(localStorage[k]);o.cur.i=19;localStorage[k]=JSON.stringify(o)}", KEY); p.reload(); answer(p, "speak", i, False); do(p, "next"); ok(mem(p)["box"][str(i)] == [before[0] + 1, t + 7] if before[0] == 1 else True, f"맞히면 간격이 늘어남 {before} {mem(p)['box'][str(i)]}")
    ok(p.locator("[data-do=home]").count() == 1, "섞어 푼 뒤에는 첫 화면으로"); do(p, "home")

    # 4. 찾기, 모아 두기, 모아 보기, 범위, 섞기, 지우기
    do(p, "find"); p.fill("#find", "commute"); ok(p.locator(".sent").count() >= 2 and "문장을 찾았" in p.inner_text(".snd"), "영어로 찾기"); shot(p, "08_find"); p.fill("#find", "지하철"); ok(p.locator(".sent").count() >= 1, "우리말로 찾기"); fits(p, "찾기"); p.fill("#find", "zzzz"); ok("찾은 문장이 없" in p.inner_text(".snd"), "없는 말"); p.fill("#find", "<b>"); ok(p.locator(".sent").count() == 0, "기호")
    p.fill("#find", "commute"); p.click(".star >> nth=0"); ok(p.get_attribute(".star >> nth=0", "aria-pressed") == "true", "별 켜기"); do(p, "home"); ok("모아 둔 문장 1개" in p.inner_text("#app"), "모아 둔 수"); do(p, "stars"); ok(p.locator(".sent").count() == 1, "모아 둔 문장"); tap(p, "[data-ids=write]"); ok(p.inner_text(".top .dim") == "1 / 1", "모아 둔 문장 쓰기"); do(p, "leave")
    do(p, "stars"); p.click(".star"); do(p, "home"); ok("모아 둔 문장 1개" not in p.inner_text("#app"), "별 끄기"); do(p, "find"); ok(p.input_value("#find") == "commute", "찾던 말 유지"); do(p, "home")
    tap(p, "[data-ep='29']"); tap(p, "[data-note='29']"); fits(p, "모아 보기"); ok(p.locator(".sent").count() == 20, "모아 보기"); shot(p, "09_note")
    blur = lambda s: p.evaluate("s=>getComputedStyle(document.querySelector(s)).filter", s); p.click("[data-v=hide-en]"); ok("blur" in blur(".sent .en") and "blur" in blur(".sent .x b"), "영어 가리기"); p.click(".sent .en"); p.click(".sent .x b"); ok(blur(".sent .en") == blur(".sent .x b") == "none", "눌러서 보기"); p.click("[data-v=hide-ko]"); ok("blur" in blur(".sent .kos"), "우리말 가리기")
    p.click("[data-clip='2901/m']"); p.wait_for_function("document.querySelector(\"[data-clip='2901/m']\").classList.contains('playing')"); p.wait_for_function("!document.querySelector('.playing')"); tap(p, "[data-ids=speak]"); do(p, "leave"); ok(p.inner_text("h1") == "29편", "모아 보기에서 시작해도 편으로"); tap(p, "[data-note='29']"); do(p, "back"); ok(p.inner_text("h1") == "29편", "모아 보기 나가기")
    p.click("[data-seg=part][data-v='2']"); p.click("[data-seg=mix][data-v=true]"); tap(p, "[data-start=speak]"); q = mem(p)["cur"]["q"]; ok(sorted(q) == EN[29][10:] and q != sorted(q), "11~20만 섞어서"); do(p, "leave"); p.click("[data-seg=part][data-v='0']"); p.click("[data-seg=mix][data-v=false]"); do(p, "home")
    for m in ("speak", "write", "dict"): tap(p, f"[data-mixed=all][data-m={m}]"); q = mem(p)["cur"]["q"]; ok(len(set(q)) == min(20, len(S)) and q != sorted(q), "전체 섞기 " + m); do(p, "leave")
    do(p, "reset"); do(p, "keep"); ok(mem(p)["last"], "지우기 취소"); do(p, "reset"); do(p, "wipe"); ok(not mem(p)["last"] and not mem(p)["box"] and p.locator(".cells .y").count() == 0, "기록 지우기")


def speech(b):
    p = page(b)
    # 5. 말 인식: 여러 후보, 안드로이드식 되풀이, 끊겼다 이어 말하기, 오류
    say = lambda x: (p.evaluate("x=>window.__say.push(x)", x), do(p, "mic"), p.wait_for_timeout(120))
    jump(p, "speak", 2911); say([[[False, "my doctor"]], [[True, "my doctor advise me to get regular check ups even if I feel perfectly fine", "My doctor advised me to get regular checkups even if I feel perfectly fine"]]]); ok(title(p) == "정확해요", "후보 가운데 맞는 것 고르기 " + title(p)); shot(p, "10_speak_ok")
    jump(p, "speak", 2912); say([[[True, "the doctor may"], [False, "the doctor may adjust"]], [[True, "the doctor may"], [True, "the doctor may adjust"]]]); ok(p.input_value("#say") == "the doctor may adjust" and p.locator(".ans").count() == 0, "되풀이된 말 합치기 " + p.input_value("#say"))
    ok("이어서 말하기" in p.inner_text("[data-do=mic]"), "이어서 말하기"); say([[[True, "the treatment plan depending on the patients condition"]]]); ok(title(p) == "정확해요", "이어 말해 완성"); jump(p, "speak", 2913)
    for e in ("not-allowed", "network", "no-speech", "audio-capture", "service-not-allowed", "language-not-supported"): say(e); ok(len(p.inner_text("#msg")) > 10 and "말하기" == p.inner_text("[data-do=mic]"), "오류 안내 " + e)
    do(p, "grade"); ok("먼저 말하거나" in p.inner_text("#msg"), "빈 답"); p.fill("#say", "안녕"); do(p, "grade"); ok("영어로" in p.inner_text("#msg"), "한글 답")
    near = "I really want to apply for this job but I'm not sure if I qualified enough please"; p.fill("#say", near); do(p, "grade"); ok(title(p) == "거의 맞았어요" and p.locator(".miss").count() == 1 and "please" in p.inner_text(".ans"), "거의 맞음"); shot(p, "11_near")
    do(p, "flip"); do(p, "again"); p.fill("#say", full(2913)); p.press("#say", "Enter"); ok("첫 채점대로" in p.inner_text(".ans") and "기록: 틀림" in p.inner_text("[data-do=flip]"), "한 번 더는 연습"); p.keyboard.press("Enter"); p.wait_for_timeout(50); ok(mem(p)["last"]["speak"]["2913"] == 0, "바꾼 기록 저장")
    jump(p, "write", 2913); ok(p.locator("[data-do=mic]").count() == 0, "쓰기에는 마이크 없음"); p.fill("#say", near); do(p, "grade"); ok(title(p) == "아깝습니다" and "기록: 틀림" in p.inner_text("[data-do=flip]"), "쓰기는 철자까지"); shot(p, "12_write_near")
    jump(p, "write", 2904); p.fill("#say", "The shopping mall is full of people searching for gifts before Christmas"); do(p, "grade"); ok(title(p) == "정확해요" and "이렇게 말해도" in p.inner_text(".ans") and flat(p.inner_text(".ans .en")) == full(2904), "다른 표현도 정답"); shot(p, "13_alt")
    jump(p, "write", 2904); p.fill("#say", "The shopping mall is full of people searching gifts before Christmas"); do(p, "grade"); ok(title(p) == "아깝습니다" and "for" in p.inner_text(".ans .dim"), "다른 표현에서 빠진 낱말")
    jump(p, "speak", 2914); do(p, "hint"); ok(p.inner_text("#hint").startswith("S____ m_"), "힌트 " + p.inner_text("#hint")); do(p, "reveal"); ok("맞게 말했나요" in title(p) and p.locator("[data-do=next]").count() == 0, "정답 보기"); shot(p, "14_reveal"); do(p, "self1"); ok(mem(p)["last"]["speak"]["2914"] == 1, "스스로 채점")
    jump(p, "dict", 2905); ok(S[2905]["ko"] not in p.inner_text("#q"), "받아쓰기는 우리말을 안 보여 줌"); shot(p, "15_dict"); p.click(f"[data-clip='2905/m']"); do(p, "reveal"); ok(S[2905]["ko"] in p.inner_text(".ans"), "받아쓰기 정답에 우리말")

    # 6. 순서 힌트, 빈칸 힌트와 다른 정답
    jump(p, "order", 2901); p.click("#pool button"); p.click("#put button"); ok(p.locator("#put button").count() == 0, "되돌리기"); p.evaluate("[...document.querySelectorAll('#pool button')].slice(-3).forEach(b=>b.click())")
    for _ in range(25):
        if p.is_enabled("[data-do=grade]") and p.locator("#pool button").count() == 0: break
        do(p, "hint")
    do(p, "hint"); do(p, "grade"); ok(title(p) == "정확해요", "순서 힌트로 완성 " + title(p))
    jump(p, "blank", 2901); ok(p.get_attribute("#g0", "placeholder") == "a… t… s…", "빈칸 첫 글자"); do(p, "hint"); ok(p.inner_text("#hint").startswith("1번 a_____ t__ s_____, 2번 w____"), "빈칸 힌트"); p.fill("#g0", "across the street"); p.press("#g0", "Enter"); ok(p.evaluate("document.activeElement.id") == "g1", "엔터로 다음 빈칸")
    p.fill("#g0", ""); p.fill("#g1", "wanna"); p.press("#g1", "Enter"); ok(p.locator(".ans").count() == 0 and p.evaluate("document.activeElement.id") == "g0", "빈칸이 남으면 채점하지 않음"); p.fill("#g0", "across the road"); p.press("#g1", "Enter"); ok("wanna" in p.inner_text(".ans") and "across the road (이렇게 말해도 됩니다)" in p.inner_text(".ans"), "빈칸 내 답"); shot(p, "16_blank_wrong")
    jump(p, "blank", 2908); p.fill("#g0", "everyday"); p.fill("#g1", "better than doing"); do(p, "grade"); ok(title(p) == BAD, "everyday는 틀림")

    # 7. 소리: 따라 말하기 반복, 녹음 비교, 멈추기, 소리 파일이 모두 있는지
    jump(p, "shadow", 2901); p.click("[data-v='1'][data-seg=rep]"); p.click("[data-v='1.25']"); ok(not p.is_visible("#cmp"), "녹음 전에는 비교 단추 숨김"); do(p, "loop"); ok("멈추기" in p.inner_text("[data-do=loop]"), "듣기 시작")
    p.wait_for_function("document.querySelector('#msg').textContent.includes('지금 따라')", timeout=9000); p.wait_for_function("document.querySelector('#msg').textContent.includes('끝났습니다')", timeout=12000); ok("듣고 따라" in p.inner_text("[data-do=loop]"), "듣기 끝")
    rec_on = "document.querySelector('[data-do=rec]').textContent.includes('끝내기')"
    do(p, "rec"); p.wait_for_function(rec_on); shot(p, "17_rec"); p.wait_for_timeout(1200); do(p, "rec"); p.wait_for_selector("#cmp", state="visible"); do(p, "me"); ok("playing" in p.get_attribute("[data-do=me]", "class"), "내 목소리 재생"); p.wait_for_function("!document.querySelector('[data-do=me]').classList.contains('playing')", timeout=6000)
    do(p, "rec"); p.wait_for_function(rec_on); do(p, "loop"); p.wait_for_function("document.querySelector('[data-do=rec]').textContent.includes('다시 녹음')"); do(p, "loop"); ok("멈췄" in p.inner_text("#msg"), "듣기 멈추기"); do(p, "veil"); ok(p.inner_text("[data-do=veil]") == "영어 보기", "가리기")
    for stop in ("rec", "hide"):
        do(p, "loop"); ok("멈추기" in p.inner_text("[data-do=loop]"), "듣기 " + stop)
        if stop == "rec": do(p, "rec"); p.wait_for_function(rec_on)
        else: p.evaluate("()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden}"); p.wait_for_timeout(50)
        ok("듣고 따라" in p.inner_text("[data-do=loop]") and "멈췄" in p.inner_text("#msg"), "듣기 단추 되돌리기 " + stop)
        if stop == "rec": p.wait_for_timeout(300); do(p, "rec"); p.wait_for_selector("#cmp", state="visible")
    names = {f"{i//100}-{i%100}-{k}.mp3" for i in S for k in [*range(last(i) + 1), "m"]}; have = {f.name for f in (ROOT / "a").glob("*.mp3")}; ok(names == have, f"소리 파일 없음 {sorted(names-have)[:5]} 남음 {sorted(have-names)[:5]}"); made = json.loads((H / "a.json").read_text())
    ok(all(made.get(f"{i//100}-{i%100}-{k}") == step(S[i], last(i) if k == "m" else k) for i in S for k in [*range(last(i) + 1), "m"]), "소리 글이 문장과 같음")
    p = page(b, sound=False, init="window.__spoke=[];Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[],cancel(){},speak(u){window.__spoke.push(u.text);setTimeout(()=>{u.onstart&&u.onstart();u.onend&&u.onend()},30)}}});"); jump(p, "speak", 2902); answer(p, "speak", 2902, False); p.wait_for_timeout(300); ok(p.evaluate("window.__spoke") == [full(2902)] and p.locator(".playing").count() == 0, f"소리 파일이 없으면 기기 목소리 {p.evaluate('window.__spoke')}")
    p = page(b, sound=False, init="Object.defineProperty(window,'speechSynthesis',{value:undefined});"); jump(p, "speak", 2902); answer(p, "speak", 2902, False); p.wait_for_timeout(300); ok("소리를 내지 못" in p.inner_text(".ans"), "소리를 못 내면 안내"); do(p, "next")


def again(b):
    say = lambda x: (p.evaluate("x=>window.__say.push(x)", x), do(p, "mic"), p.wait_for_timeout(120))
    # 8. 끊긴 뒤 다시 말하기, not, 듣는 중 채점, 나갔다 오기, 탭 두 개, 두 번 누르기
    p = page(b)
    for i in EN[29]:
        w_ = full(i).split(); cut = len(w_) * 2 // 3
        for second in (w_, w_[cut:]):
            jump(p, "speak", i); say([[[True, " ".join(w_[:cut])]]]); ok(p.locator(".ans").count() == 0, f"끊김 {i}")
            say([[[False, " ".join(second[:3])]], [[True, " ".join(second)]]]); ok(p.locator(".ans").count() == 1 and title(p) == "정확해요", f"끊긴 뒤 다시 말하기 {i} {len(second)}")
    for i, a in ((2903, full(2903).replace("wasn't", "was")), (2913, full(2913).replace("not ", "")), (2901, full(2901).replace("is a", "is not a"))):
        jump(p, "speak", i); p.fill("#say", a); do(p, "grade"); ok(title(p) == BAD and "뜻이 반대" in p.inner_text(".ans"), f"not {i}")
    for how in ("click", "enter"):
        jump(p, "speak", 2906); p.evaluate("x=>window.__say.push(x)", [[[False, "household chores"]], [[True, full(2906)]]]); do(p, "mic") if how == "click" else p.click("[data-do=mic]")
        p.evaluate("h=>h==='click'?document.querySelector('[data-do=grade]').click():document.querySelector('#say').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))", how); p.wait_for_selector(".ans"); ok(title(p) == "정확해요", "듣는 중 채점 " + how)
    for m in ("grow", "order", "blank", "speak", "write", "dict"):
        jump(p, m, 2906); answer(p, m, 2906, True, 0); ok(title(p) == BAD, m + " 틀림"); do(p, "leave"); p.reload(); do(p, "resume"); do(p, "reveal"); ok("기록: 틀림" in p.inner_text("[data-do=flip]"), m + " 나갔다 와도 틀림 유지")
        do(p, "next"); do(p, "leave" if m == "grow" else "home"); ok(m == "grow" or mem(p)["last"][m]["2906"] == 0, m + " 틀림 기록"); ok(m != "grow" or (mem(p)["cur"]["k"] == 1 and "first" not in mem(p)["cur"]), "다음 단계는 새로 채점")
    q = p.context.new_page(); q.goto(URL); before = mem(p)["last"]["speak"]; jump(p, "speak", 2910); answer(p, "speak", 2910, False); do(p, "next"); q.wait_for_timeout(500); q.click("[data-ep='29']"); q.wait_for_timeout(400); q.click("[data-seg=part][data-v='1']"); ok(mem(q)["last"]["speak"] == before | {"2910": 1}, "다른 탭의 기록을 지우지 않음"); q.close()
    p = page(b, fast=False); p.wait_for_timeout(400); p.click("[data-ep='29']"); p.wait_for_timeout(400); p.click("[data-start=grow]"); p.wait_for_timeout(400)
    p.evaluate("()=>{document.querySelector('[data-do=reveal]').click();document.querySelector('[data-do=self1]').click()}"); ok("맞게 말했나요" in title(p), "두 번 눌러도 채점되지 않음"); p.wait_for_timeout(400); do(p, "self1"); ok("2단계" in p.inner_text("#q"), "잠시 뒤에는 눌림")
    p.fill("#say", "banana"); p.focus("#say"); p.keyboard.down("Enter"); p.wait_for_timeout(400); [p.keyboard.down("Enter") for _ in range(5)]; p.keyboard.up("Enter"); ok(p.locator(".ans").count() == 1, "엔터를 누르고 있어도 넘어가지 않음")


def record(b):
    """기록이 사라지거나 엉뚱하게 바뀌지 않는지"""
    p = page(b)
    jump(p, "write", 2913); answer(p, "write", 2913, True); do(p, "leave"); ok(p.inner_text("h1") != "", "나가기"); tap(p, "[data-ep='29']"); tap(p, "[data-start=blank]"); m = mem(p); ok(m["last"]["write"] == {"2913": 0} and m["box"]["2913"][0] == 0 and sum(m["days"].values()) == 1, f"채점만 하고 다른 문제를 시작해도 기록 {m['last']}")
    jump(p, "grow", 2913); answer(p, "grow", 2913, False, 0); tap(p, "[data-do=leave]"); tap(p, "[data-ep='29']"); tap(p, "[data-start=blank]"); ok("2913" not in mem(p)["last"].get("grow", {}), "문장 늘리기는 한 단계만 맞았으면 기록하지 않음")
    jump(p, "grow", 2913); answer(p, "grow", 2913, True, 0); tap(p, "[data-do=leave]"); tap(p, "[data-ep='29']"); tap(p, "[data-start=blank]"); ok(mem(p)["last"]["grow"]["2913"] == 0, "문장 늘리기에서 틀린 단계는 기록")
    do(p, "leave"); p.go_back(); p.wait_for_timeout(50); ok(p.locator("[data-do=grade]").count() == 0, "나간 뒤 뒤로 가기가 문제로 돌아가지 않음")
    p = page(b); jump(p, "write", 2901); answer(p, "write", 2901, True); do(p, "next"); do(p, "retry"); answer(p, "write", 2901, True); do(p, "next"); do(p, "retry"); answer(p, "write", 2901, False); do(p, "next"); ok(p.inner_text("h1") == "1문장 중 1문장 맞음" and not mem(p)["n"], "한 문장만 푼 것은 '끝까지'로 세지 않음")
    base = full(603); jump(p, "write", 603); p.fill("#say", base.replace("It has", "It's").rsplit(" ", 1)[0] + " banana"); do(p, "grade"); ok(p.locator(".miss").all_inner_texts() == [base.split()[-1]] and base.split()[-1] in p.inner_text(".ans .dim"), f"물결 밑줄 자리 {p.locator('.miss').all_inner_texts()}")
    i = next(i for i in S if i == 2302); jump(p, "blank", i); v = [x[0].replace("you'd better", "you had better") for x in S[i]["x"]]; [p.fill(f"#g{j}", a) for j, a in enumerate(v)]; do(p, "grade"); ok(any("had better" in a for a in v) and title(p) == "정확해요", f"빈칸 had better {v}")
    # 탭 두 개: 다른 탭이 무엇을 저장해도 쓰던 답과 풀던 문제가 그대로다
    q = p.context.new_page(); q.goto(URL); jump(p, "write", 2905); p.fill("#say", "I was writing"); q.wait_for_timeout(400); tap(q, "[data-ep='29']"); q.wait_for_timeout(400); q.click("[data-seg=mix][data-v=true]"); q.click("[data-seg=mix][data-v=false]"); tap(q, "[data-start=speak]"); p.wait_for_timeout(200); ok(p.input_value("#say") == "I was writing" and "영작" in p.inner_text(".top"), "다른 탭이 저장해도 쓰던 답 유지")
    p.fill("#say", full(2905)); do(p, "grade"); do(p, "next"); q.wait_for_timeout(200); ok(mem(q)["last"]["write"]["2905"] == 1 and "실전" in q.inner_text(".top"), "두 탭의 문제가 섞이지 않음"); q.close()
    # 날이 바뀐 채 돌아온 탭
    p = page(b, init="window.__day=0;{const f=Date.now.bind(Date);Date.now=()=>f()+window.__day*864e5}"); jump(p, "write", 2906); answer(p, "write", 2906, True); do(p, "next"); do(p, "home"); ok("오늘 복습할" not in p.inner_text("#app"), "같은 날"); p.evaluate("()=>{window.__day=1;document.dispatchEvent(new Event('visibilitychange'))}"); ok("오늘 복습할 문장 1개" in p.inner_text("#app"), "다음 날 돌아오면 복습이 보임")
    # 가린 문장: 키보드와 화면 낭독기
    tap(p, "[data-ep='29']"); tap(p, "[data-note='29']"); p.click("[data-v=hide-en]"); s = ".sent .en"; ok(p.get_attribute(s, "role") == "button" and p.get_attribute(s, "aria-label") == "가린 말 보기", "가린 문장은 단추"); p.focus(s); p.keyboard.press("Enter"); ok(p.evaluate("s=>getComputedStyle(document.querySelector(s)).filter", s) == "none" and p.get_attribute(s, "aria-label") is None, "키보드로 열기")
    p.click("[data-v='']"); ok(p.get_attribute(s, "role") is None, "모두 보기로 되돌리기")
    # 자동 재생을 막는 브라우저
    p = page(b, init="HTMLMediaElement.prototype.play=function(){return Promise.reject(new DOMException('x','NotAllowedError'))};"); jump(p, "dict", 2905); p.wait_for_timeout(50); ok("저절로 내지 못하게" in p.inner_text(".snd"), "자동 재생 차단 안내")
    p = page(b, sound=False, init="Object.defineProperty(window,'speechSynthesis',{value:undefined});"); tap(p, "[data-ep='29']"); tap(p, "[data-note='29']"); p.click("[data-clip='2915/m']"); p.wait_for_timeout(300); ok("소리를 내지 못" in p.locator(".sent").nth(14).inner_text(), "소리 실패 안내는 누른 문장에")


def dead(b):
    say = lambda x: (p.evaluate("x=>window.__say.push(x)", x), do(p, "mic"), p.wait_for_timeout(120))
    # 9. 말 인식이 아무 응답도 하지 않을 때, 내려받은 파일
    p = page(b); jump(p, "grow", 2901); label = lambda: p.inner_text("[data-do=mic]")
    say("DEAD"); ok("듣고 있습니다" in label(), "무응답 시작"); do(p, "mic"); ok("적고 있습니다" in label(), "눌렀다는 표시"); p.wait_for_timeout(2700); ok(label() == "말하기" and "응답하지 않습니다" in p.inner_text("#msg"), "무응답: 2.5초 뒤 풀림 " + label())
    say("DEAD"); do(p, "mic"); do(p, "mic"); ok(label() == "말하기", "무응답: 한 번 더 누르면 바로 풀림"); say("DEAD"); p.wait_for_timeout(10200); ok(label() == "말하기" and "응답하지 않습니다" in p.inner_text("#msg"), "무응답: 10초 뒤 저절로 풀림")
    say("WAKE"); p.wait_for_timeout(10200); ok("듣고 있습니다" in label(), "듣기 시작했으면 끊지 않음"); do(p, "mic"); do(p, "mic"); ok("듣지 못했" in p.inner_text("#msg"), "들었지만 말이 없음")
    say("DEAD"); do(p, "grade"); do(p, "grade"); ok("먼저 말하거나" in p.inner_text("#msg"), "무응답 중 채점하기"); say([[[True, "I heard"]]]); ok(title(p) == "정확해요", "풀린 뒤 다시 말하기 " + title(p)); do(p, "next"); say("DEAD"); do(p, "reveal"); do(p, "self1"); ok("3단계" in p.inner_text("#q") and label() == "말하기", "무응답 중 정답 보기")
    f = ROOT / "src/_test_file.html"; f.write_text((ROOT / "index.html").read_text().replace("location.protocol === 'content:'", "true")); p.goto(f.as_uri()); asked = []; p.route("https://kys061.github.io/**", lambda r: (asked.append(r.request.url), r.fulfill(path=str(ROOT / "a/29-1-0.mp3"), content_type="audio/mpeg")))
    errs[:] = [e for e in errs if "바깥 요청 https://kys061.github.io" not in e]; tap(p, "[data-ep='29']"); tap(p, "[data-start=speak]"); ok(p.locator("[data-do=mic]").count() == 0 and "내려받은 파일" in p.inner_text("#msg") and p.locator("#msg a").count() == 1, "내려받은 파일: 마이크 대신 안내"); shot(p, "18_file")
    answer(p, "speak", 2901, False); p.wait_for_timeout(600); ok(asked and asked[-1] == "https://kys061.github.io/english-speaking/a/29-1-3.mp3", f"내려받은 파일은 소리를 사이트에서 {asked[-1:]}"); do(p, "leave"); tap(p, "[data-start=shadow]"); ok("녹음할 수 없습니다" in p.inner_text("#q"), "녹음 안내"); f.unlink(); errs[:] = [e for e in errs if "바깥 요청 https://kys061.github.io" not in e]


def screens(b):
    # 10. 작은 화면, 어두운 화면, 큰 화면, 말 인식·저장·녹음이 없는 브라우저, 깨진 기록, 옛 기록
    long = max(S, key=lambda i: len(full(i))); many = max(S, key=lambda i: (len(S[i]["en"]), len(full(i))))
    for nm, kw in (("320", dict(viewport={"width": 320, "height": 640})), ("dark", dict(color_scheme="dark")), ("pc", dict(viewport={"width": 1280, "height": 900}))):
        p = page(b, **kw); fits(p, nm); shot(p, f"20_{nm}_home"); tap(p, f"[data-ep='{EPS[0]['n']}']"); fits(p, nm + " 편"); shot(p, f"20_{nm}_ep")
        for m in MODES:
            for i in (long, many): jump(p, m, i); fits(p, f"{nm} {m} {i}"); m == "shadow" or do(p, "reveal"); fits(p, f"{nm} {m} {i} 정답"); i == long and shot(p, f"21_{nm}_{m}")
    p = page(b, sr=False, init="Object.defineProperty(window,'localStorage',{get(){throw new Error('x')}});Object.defineProperty(navigator,'mediaDevices',{value:undefined});")
    ok(p.is_visible("#warn"), "저장 안 됨 안내"); tap(p, "[data-ep='29']"); tap(p, "[data-start=grow]"); ok(p.locator("[data-do=mic]").count() == 0 and "키보드의 마이크" in p.inner_text("#msg"), "말 인식 없음"); do(p, "reveal"); do(p, "self1"); ok("2단계" in p.inner_text("#q"), "없어도 진행"); do(p, "leave"); tap(p, "[data-start=shadow]"); ok("녹음할 수 없습니다" in p.inner_text("#q"), "녹음 없음")
    for junk in ("{", "null", '{"v":1,"cur":{"m":"x"},"res":5}', '{"v":1,"cur":{"m":"grow","q":[99],"i":0,"ok":[]}}', '{"v":1,"last":null,"box":null,"days":null,"pref":null}'):
        p = page(b, init=f"localStorage.getItem('{KEY}')||localStorage.setItem('{KEY}',{json.dumps(junk)});"); ok(p.locator("[data-ep]").count() == len(EPS), "깨진 기록 " + junk)
    p = page(b, init="localStorage.setItem('jim29-speaking','{\"v\":1,\"last\":{\"speak\":{\"0\":1,\"19\":0}}}');"); tap(p, "[data-ep='29']"); ok(p.locator(".cells .y").count() == 1 and p.locator(".cells .n").count() == 1, "첫 문제집 기록 옮기기")
    for h in ("#play", "#done", "#e999", "#n0", "#zz", "#stars"): p = page(b, url=URL + h); ok(p.locator("h1").count() == 1, "이상한 주소 " + h)
    c = b.new_context(java_script_enabled=False, viewport={"width": 390, "height": 844}); p = c.new_page(); p.goto(URL); ok("크롬으로 열어" in p.inner_text("body"), "미리보기 안내")


PARTS = (grading, first, modes, speech, again, record, dead, screens)
if len(sys.argv) > 2:  # 한 부분만
    with sync_playwright() as w:
        b = w.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"])
        next(f for f in PARTS if f.__name__ == sys.argv[2])(b); b.close()
    print(f"{sys.argv[2]}: 확인 {n}개, 실패·오류 {len(errs)}개"); print("\n".join(errs[:30])); sys.exit(bool(errs))
# 서로 기대지 않는 부분들을 한꺼번에 돌린다
runs = [subprocess.Popen([sys.executable, __file__, str(SHOT or ""), f.__name__]) for f in PARTS]; sys.exit(any([r.wait() for r in runs]))
