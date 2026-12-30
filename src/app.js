const SITE = 'https://kys061.github.io/english-speaking/';
const BASE = location.protocol.startsWith('http') ? '' : SITE; // 내려받은 파일은 소리만 사이트에서 가져온다
const PASS = .85;
const MODES = {
  grow: ['문장 늘리기', '짧은 말에서 시작해 한 조각씩 붙여 가며 말합니다. 영상 1부와 같은 방식입니다.'],
  shadow: ['따라 말하기', '듣고 따라 말한 뒤, 녹음한 내 목소리를 예시 발음과 비교합니다.'],
  speak: ['실전 말하기', '우리말만 보고 전체 문장을 한 번에 말합니다.'],
  blank: ['빈칸 채우기', '핵심 표현만 비워 둔 문장을 채웁니다.'],
  order: ['순서 맞추기', '섞인 낱말을 눌러 영어 어순대로 놓습니다.'],
  write: ['영작하기', '우리말을 보고 전체 문장을 영어로 씁니다.'],
  dict: ['받아쓰기', '소리만 듣고 영어 문장을 받아씁니다.'],
};
const GROUPS = [['말하기', ['grow', 'shadow', 'speak']], ['쓰기', ['blank', 'order', 'write', 'dict']]];
const PEN = m => m === 'write' || m === 'dict';
const ICON = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6h12v12H6z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a4 4 0 0 0 4-4V6a4 4 0 0 0-8 0v5a4 4 0 0 0 4 4zm7-4h-2a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V22h2v-4.1a7 7 0 0 0 6-6.9z"/></svg>',
};

/* ---------- 문장 자료 ---------- */
// 문장 번호(sid)는 편 × 100 + 번호. 14편 3번이면 1403
const D = {}, IDS = [], E = {};
for (const ep of EPS) {
  E[ep.n] = {...ep, ids: ep.s.map((_, j) => ep.n * 100 + j + 1)};
  ep.s.forEach((s, j) => { const i = ep.n * 100 + j + 1; IDS.push(i); D[i] = {...s, ep: ep.n, no: j + 1, vid: ep.id, last: s.e.length - 1}; });
}
const full = i => D[i].e.join(' ');
const step = (i, k) => {
  const s = D[i], t = s.e.slice(0, k + 1).join(' ');
  return k === s.last || /[?!]$/.test(t) ? t : t.replace(/[,.]+$/, '') + (s.q && !t.includes('?') ? '?' : '');
};
const name = i => `${D[i].ep}편 ${D[i].no}번`;

const app = document.getElementById('app'), $ = s => app.querySelector(s), $$ = s => [...app.querySelectorAll(s)];
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const live = t => { document.getElementById('live').textContent = t; };

/* ---------- 기록 ---------- */
const KEY = 'jim-speaking', OLD = 'jim29-speaking';
const MEM0 = {v: 1, last: {}, n: {}, box: {}, star: {}, days: {}, cur: null, res: null, pref: {rate: 1, rep: 3, mix: false, part: 0}};
const goodQ = r => r && MODES[r.m] && Array.isArray(r.q) && r.q.length && r.q.every(i => D[i]) && Array.isArray(r.ok);
let saves = true;
try { localStorage.setItem(KEY + '-t', '1'); localStorage.removeItem(KEY + '-t'); } catch { saves = false; }
function load(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } }
function read() {
  let j = load(KEY);
  if (j?.v !== 1) { // 29편만 있던 첫 문제집의 기록을 옮긴다
    const o = load(OLD), last = {};
    for (const [m, r] of Object.entries(o?.last || {})) if (MODES[m]) last[m] = Object.fromEntries(Object.entries(r || {}).map(([i, v]) => [2901 + +i, v]));
    j = {last};
  }
  return {...MEM0, ...j, last: {...j.last}, n: {...j.n}, box: {...j.box}, star: {...j.star}, days: {...j.days}, pref: {...MEM0.pref, ...j.pref},
    cur: goodQ(j.cur) && j.cur.i < j.cur.q.length ? {k: 0, steps: [], ...j.cur} : null, res: goodQ(j.res) ? j.res : null};
}
let mem = read();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { saves = false; } };
const wrong = (m, ids) => ids.filter(i => mem.last[m]?.[i] === 0);
const right = (m, ids) => ids.filter(i => mem.last[m]?.[i] === 1).length;

/* ---------- 복습 날짜 ---------- */
const GAP = [1, 3, 7, 14, 30, 60]; // 맞힐수록 다음 복습까지 날을 늘린다
const today = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
function plan(m, i, ok) {
  const t = today(), b = mem.box[i];
  if (!ok) mem.box[i] = [0, t + GAP[0]];
  else if (['grow', 'speak', 'write', 'dict'].includes(m) && (!b || b[1] <= t)) { const l = Math.min(b ? b[0] + 1 : 1, GAP.length - 1); mem.box[i] = [l, t + GAP[l]]; }
  mem.days[t] = (mem.days[t] || 0) + 1;
}
const due = () => { const t = today(); return IDS.filter(i => mem.box[i]?.[1] <= t).sort((a, b) => mem.box[a][1] - mem.box[b][1]); };
function streak() { let t = today(), n = 0; if (!mem.days[t]) t--; while (mem.days[t]) { n++; t--; } return n; }

/* ---------- 채점 ---------- */
// 줄임말·붙여쓰기·숫자처럼 뜻이 같은 표기는 하나로 맞춘 뒤 낱말을 비교한다
const NUM = {zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, nineteenth: '19th'};
const TENS = /\b(twenty|thirty|forty|fifty|sixty)-(one|two|three|four|five|six|seven|eight|nine)\b/g;
// 여러 낱말을 하나로 합치는 규칙은 두지 않는다. 정답은 낱말마다 따로 맞추기 때문이다
// 's와 'd는 is·has, would·had 두 가지로 풀린다. 정답은 뒤에 오는 말로 정하고(context), 답은 어느 쪽과도 맞는 표시(xs·xd)로 둔다
const context = t => t.replace(/[’‘`´]/g, "'").replace(/'s(?= (?:been|become)\b)/gi, "'has").replace(/'d(?= (?:better|known)\b)/gi, "'had");
const TIE = {xs: ['is', 'has'], xd: ['would', 'had']}, same = (t, u) => t === u || !!TIE[u]?.includes(t);
const norm = (t, free) => (free ? t : context(t)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/km\/h\b|\bkph\b/g, ' kilometers per hour').replace(/(\d) ?km\b/g, '$1 kilometers').replace(/kilometre/g, 'kilometer').replace(/°/g, ' degrees ').replace(/[’‘`´]/g, "'").replace(/%/g, ' percent ').replace(/\$(\d+)/g, '$1 dollars').replace(TENS, (_, a, b) => NUM[a] + NUM[b])
  .replace(/\b([ap])\.m\b\.?/g, '$1m').replace(/\bo'clock\b/g, ' ').replace(/:00\b/g, ' ').replace(/\b1st\b/g, 'first').replace(/\b2nd\b/g, 'second').replace(/\b3rd\b/g, 'third').replace(/\b(\d+),(\d{3})\b/g, '$1$2')
  .replace(/\b(check)(up)(s?)\b|\b(lunch)(time)\b|\b(best)(sellers?)\b|\b(health)(care)\b|\b(any)(more)\b|\b(cell|smart)(phones?)\b|\b(good)(bye)\b|\b(day|child)(care)\b/g, (...a) => { const [x, y, z = ''] = a.slice(1, -2).filter(Boolean); return `${x} ${y}${z}`; }).replace(/\beveryday\b/g, 'every day').replace(/\bok\b/g, 'okay').replace(/\balright\b/g, 'all right').replace(/\b100\b/g, 'a hundred').replace(/\be-mail/g, 'email')
  .replace(/\b(\w+?)our(s?)\b/g, (w, a, s) => ['col', 'fav', 'neighb', 'hum', 'lab', 'flav', 'behavi', 'hon'].includes(a) ? `${a}or${s}` : w)
  .replace(/\bfurther\b/g, 'farther').replace(/\bneighbourhood\b/g, 'neighborhood').replace(/\b(cancel|travel|label|model)l(ed|ing|er|ers)\b/g, '$1$2').replace(/\bfavourite/g, 'favorite')
  .replace(/\bgonna\b/g, 'going to').replace(/\bwanna\b/g, 'want to')
  .replace(/\b(was|is|are|were|do|does|did|have|has|would|could|should)nt\b/g, '$1 not').replace(/\bim\b/g, 'i am').replace(/\bive\b/g, 'i have')
  .replace(/\bcan(?:'t|not|t)\b/g, 'can not').replace(/\bwon'?t\b/g, 'will not').replace(/n't\b/g, ' not')
  .replace(/'m\b/g, ' am').replace(/'re\b/g, ' are').replace(/'ve\b/g, ' have').replace(/'ll\b/g, ' will').replace(/'has\b/g, ' has').replace(/'had\b/g, ' had').replace(/'d\b/g, free ? ' xd' : ' would')
  .replace(/\blet's\b/g, 'let us').replace(/\b(there|it|he|she|that|one|what|who|where|how|here)'s\b/g, free ? '$1 xs' : '$1 is')
  .replace(/'/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(w => String(NUM[w] ?? w));

// 정답 낱말은 같은 것이 되풀이되므로 맞춘 결과를 적어 둔다(한 문장에 다른 답이 100가지가 넘기도 한다)
const seen = new Map(), norm1 = w => seen.get(w) || (seen.set(w, norm(w)), seen.get(w));
// lunch time과 lunchtime처럼 붙여 쓰거나 띄어 쓴 것은 정답 쪽에 맞춘다. alot, eventhough처럼 붙이면 틀리는 말은 그대로 둔다
function fit(U, T) {
  const long = (a, b) => a?.length > 2 && b?.length > 2 && a !== 'even', one = new Set(T), two = new Map();
  T.forEach((w, i) => { if (long(T[i - 1], w)) two.set(T[i - 1] + w, [T[i - 1], w]); });
  return U.flatMap((w, i) => one.has(w) ? [w] : two.get(w) || (long(w, U[i + 1]) && one.has(w + U[i + 1]) ? [w + U[i + 1]] : long(U[i - 1], w) && one.has(U[i - 1] + w) && !one.has(U[i - 1]) ? [] : [w]));
}
const NEG = new Set(['not', 'never', 'no', 'nobody', 'nothing', 'nowhere', 'neither', 'nor', 'none', 'without', 'hardly', 'rarely', 'barely', 'scarcely', 'seldom']), minus = a => a.filter(w => NEG.has(w)).length;
// think that처럼 넣어도 되는 that은 정답에 that이 없으면 못 본 것으로 한다
const SAY = /^(think|thought|know|knew|heard|hope|hoped|believe|say|said|says|feel|felt|sure|glad|afraid|sorry|realized|told|tell)$/;
const dropThat = (U, T) => T.includes('that') ? U : U.filter((w, j) => w !== 'that' || !(SAY.test(U[j - 1]) || /^(told|tell)$/.test(U[j - 2])));
function grade(target, said, opt = [], pen = false) {
  const T = context(target).split(' ').flatMap((w, i) => norm1(w).map(t => [t, i]));
  const W = T.map(x => x[0]), V = dropThat(norm(said, true), W), U = pen ? V : fit(V, W), n = T.length, m = U.length;
  const L = Array.from({length: n + 1}, () => new Uint16Array(m + 1));
  for (let a = n - 1; a >= 0; a--) for (let b = m - 1; b >= 0; b--)
    L[a][b] = same(T[a][0], U[b]) ? L[a + 1][b + 1] + 1 : Math.max(L[a + 1][b], L[a][b + 1]);
  const miss = new Set(), extra = []; let a = 0, b = 0, free = 0;
  while (a < n || b < m) {
    if (a < n && b < m && same(T[a][0], U[b])) { a++; b++; }
    else if (b < m && (a === n || L[a][b + 1] >= L[a + 1][b])) { extra.push(U[b].replace(/^x([sd])$/, "'$1")); b++; }
    else { opt.includes(T[a][0]) ? free++ : miss.add(T[a][1]); a++; }
  }
  const all = n - free + m, anti = minus(W) !== minus(U);
  return {anti, score: all && m ? 2 * L[0][0] / all : 0, miss, extra, enough: m >= n - free};
}
// 핵심 표현을 똑같이 맞는 다른 말로 바꾼 문장들. 첫째가 영상 문장이다
function variants(i, k) {
  return D[i].x.reduce((list, [s, , , , alt]) => list.flatMap(v => {
    const p = v.t.indexOf(s); if (p < 0) return [v];
    return [v, ...alt.map(a => ({t: v.t.slice(0, p) + (p ? a : a[0].toUpperCase() + a.slice(1)) + v.t.slice(p + s.length), alt: true}))];
  }), [{t: step(i, k), alt: false}]).concat(k === D[i].last ? (D[i].a || []).map(t => ({t, alt: true})) : []);
}
function best(i, k, said, pen) {
  const opt = D[i].opt || [];
  return variants(i, k).map(v => ({...grade(v.t, said, opt, pen), ...v})).reduce((p, q) => q.score > p.score || (q.score === p.score && p.anti && !q.anti) ? q : p);
}

/* ---------- 소리 ---------- */
const au = new Audio(), pre = new Audio(); pre.preload = 'auto';
let turn = 0, cut = null, timer = 0, blocked = false;
const wait = ms => new Promise(r => { cut = r; timer = setTimeout(r, ms); });
// 14편 3번의 1단계는 a/14-3-0.mp3, 남자 목소리는 a/14-3-m.mp3
const clip = (i, k) => ({src: `${BASE}a/${D[i].ep}-${D[i].no}-${k}.mp3`, rate: mem.pref.rate, text: k === 'm' ? full(i) : step(i, k)});
const one = ({src, rate, text}) => new Promise(r => {
  cut = r; blocked = false; au.onended = () => r(true);
  au.onerror = () => { if (cut === r && text) device(text, rate, r); else r(false); };
  au.src = src; au.defaultPlaybackRate = au.playbackRate = rate;
  au.play().catch(e => { blocked = e.name === 'NotAllowedError'; if (e.name !== 'NotSupportedError') r(false); }); // 못 불러온 소리는 onerror가 맡는다
});
// 인터넷이 끊겨 소리 파일을 못 받으면 기기에 든 목소리로 읽는다
function device(text, rate, done) {
  const S = window.speechSynthesis; if (!S) return done(false);
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = rate;
  const v = S.getVoices().find(x => x.lang.replace('_', '-') === 'en-US'); if (v) u.voice = v;
  let on = false; u.onstart = () => { on = true; }; u.onend = () => done(true); u.onerror = () => done(false);
  S.cancel(); S.speak(u); setTimeout(() => { if (!on && cut === done) { S.cancel(); done(false); } }, 4000);
}
function hush() { turn++; au.pause(); window.speechSynthesis?.cancel(); clearTimeout(timer); cut?.(false); cut = null; $$('.playing').forEach(b => b.classList.remove('playing', 'on')); }
// gap이 있으면 한 번 들려줄 때마다 따라 말할 틈을 준다
async function play(list, {gap = 0, note = () => {}, btn} = {}) {
  stopMic(); hush(); const my = turn; btn?.classList.add('playing', 'on');
  for (let n = 0; n < list.length; n++) {
    note(n, 'hear');
    const t0 = Date.now(), ok = await one(list[n]);
    if (my !== turn) return note(-1, 'cut');
    if (!ok) { note(-1, 'fail'); btn?.classList.remove('playing', 'on'); return; }
    const ms = au.duration > 0 ? au.duration / list[n].rate * 1000 : Date.now() - t0;
    if (gap) { note(n, 'say'); await wait(ms * gap + 500); if (my !== turn) return note(-1, 'cut'); }
  }
  btn?.classList.remove('playing', 'on'); note(-1, 'end');
}
const noSound = () => blocked ? '브라우저가 소리를 저절로 내지 못하게 막았습니다. 듣기 단추를 눌러 주세요.' : '소리를 내지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 보세요.';
function quiet(b, s) {
  if (s !== 'fail' || !b?.isConnected) return;
  let m = b.closest('.sent') ? b.closest('.sent').querySelector('.snd') : $$('.snd').at(-1);
  if (!m) { m = document.createElement('p'); m.className = 'live snd'; m.setAttribute('role', 'status'); b.closest('.row').after(m); } // 문장 목록에서는 누른 단추 바로 아래에
  m.textContent = noSound();
}

/* ---------- 말한 것을 글로 ---------- */
// 안드로이드 크롬은 내려받은 파일(content://)에서 마이크를 눌러도 아무 응답을 하지 않는다
const LOCAL = location.protocol === 'content:';
const SR = !LOCAL && (window.SpeechRecognition || window.webkitSpeechRecognition);
let ear = null;
function stopMic() { const e = ear; ear = null; e?.r.abort(); e?.finish('aborted'); if (tape) { tape.drop = true; if (tape.rec.state !== 'inactive') tape.rec.stop(); tape = null; } }
function listen(box, score, end) {
  hush(); stopMic();
  const r = new SR(), before = box.value.trim(); let err = '', woke = false, over = false, guard = 0;
  const finish = e => { if (over) return; over = true; clearTimeout(guard); if (ear === me) ear = null; end(e); };
  const quit = () => { r.abort(); finish(err || (woke ? '' : 'dead')); };
  // 다 말했다고 누르면 마지막 말이 적힐 틈을 주고, 그래도 끝나지 않거나 한 번 더 누르면 바로 끝낸다
  const me = ear = {r, finish, halting: false, halt: () => { if (me.halting) return quit(); me.halting = true; r.stop(); clearTimeout(guard); guard = setTimeout(quit, 2500); }};
  r.onstart = r.onaudiostart = () => { woke = true; if (!me.halting) clearTimeout(guard); };
  Object.assign(r, {lang: 'en-US', interimResults: true, maxAlternatives: 5, continuous: false});
  const join = s => { const all = `${before} ${s}`.trim(); return score(s) > score(all) ? s.trim() : all; }; // 처음부터 다시 말했으면 앞말은 버린다
  r.onresult = e => {
    if (ear !== me) return;
    r.onstart(); let t = '';
    for (const x of Array.from(e.results)) {
      const alts = Array.from(x, y => y.transcript.trim()), val = s => score(join(`${t} ${s}`));
      const s = x.isFinal ? alts.reduce((p, q) => val(q) > val(p) ? q : p) : alts[0];
      t = s.toLowerCase().startsWith(t.toLowerCase()) ? s : `${t} ${s}`; // 안드로이드는 앞말까지 다시 보내기도 한다
    }
    box.value = join(t);
  };
  r.onerror = e => { err = e.error; };
  r.onend = () => finish(ear === me ? err : 'aborted');
  guard = setTimeout(quit, 10000);
  try { r.start(); } catch { finish('start'); }
}
const MICERR = {
  'dead': '마이크가 응답하지 않습니다. 마이크를 허용했는지 보고 다시 눌러 보세요. 계속 안 되면 글 상자를 누르고 키보드의 마이크(영어)로 말해 보세요.',
  'not-allowed': location.protocol === 'https:' ? '마이크를 쓸 수 없습니다. 주소창 옆 설정에서 마이크를 허용하거나, 키보드의 마이크(영어)로 말해 보세요.'
    : '내려받은 파일로 열면 브라우저가 마이크를 막기도 합니다. 글 상자를 누르고 휴대폰 키보드의 마이크(영어)로 말한 뒤 채점하기를 누르세요.',
  'service-not-allowed': '이 화면에서는 마이크가 막혀 있습니다. 키보드의 마이크(영어)로 말하거나 직접 써 보세요.',
  'audio-capture': '마이크를 찾지 못했습니다. 마이크 연결을 확인해 주세요.',
  'network': '말을 글로 바꾸려면 인터넷 연결이 필요합니다. 연결을 확인하거나 직접 써 보세요.',
  'no-speech': '말소리를 듣지 못했습니다. 마이크를 다시 누르고 말해 보세요.',
};

/* ---------- 내 목소리 녹음 ---------- */
let tape = null, mine = null;
const canRec = () => !LOCAL && !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
async function record(done) {
  hush(); stopMic();
  const here = ui;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); }
  catch { if (here === ui) done(null); return; }
  const off = () => stream.getTracks().forEach(t => t.stop());
  if (here !== ui) return off();
  if (document.hidden) { off(); return done('drop'); } // 허락을 기다리는 사이 다른 화면으로 갔다
  const rec = new MediaRecorder(stream), t = tape = {rec, drop: false}, parts = [];
  rec.ondataavailable = e => parts.push(e.data);
  rec.onstop = () => {
    clearTimeout(limit); off(); if (tape === t) tape = null;
    if (here !== ui) return;
    if (t.drop) return done('drop');
    if (mine) URL.revokeObjectURL(mine);
    mine = URL.createObjectURL(new Blob(parts, {type: rec.mimeType})); done(mine);
  };
  const limit = setTimeout(() => rec.state !== 'inactive' && rec.stop(), 30000);
  hush(); rec.start(); done('on');
}

/* ---------- 문장 그리기 ---------- */
function enHTML(i, k, miss = new Set()) {
  const w = step(i, k).split(' '), col = []; D[i].e.slice(0, k + 1).forEach((c, n) => c.split(' ').forEach(() => col.push(n))); let h = '';
  w.forEach((x, j) => {
    if (j === 0 || col[j] !== col[j - 1]) h += `${j ? '</span> ' : ''}<span class="c c${col[j]}">`; else h += ' ';
    h += miss.has(j) ? `<span class="miss">${esc(x)}</span>` : esc(x);
  });
  return h + '</span>';
}
const kcHTML = (i, k, mark) => D[i].k.slice(0, k + 1).map((t, c) => `<span class="c c${c}${mark && c === k ? ' new' : ''}">${esc(D[i].o?.[k]?.[c] ?? t)}</span>`).join(' ');
const tips = i => `<ul class="x">${D[i].x.map(([, a, b, v]) => `<li><b lang="en">${esc(a)}</b>${v ? '<span class="tag">영상 풀이</span>' : ''}<br>${esc(b)}</li>`).join('')}${D[i].n ? `<li><b>참고</b><br>${esc(D[i].n)}</li>` : ''}</ul>`;
const seg = (id, now, list, label) => `<span class="seg" role="group" aria-label="${label}">${list.map(([v, t]) => `<button type="button" data-seg="${id}" data-v="${v}" aria-pressed="${String(v) === String(now)}">${t}</button>`).join('')}</span>`;
const RATES = [[.75, '천천히'], [1, '보통'], [1.25, '빠르게']];
const speed = () => seg('rate', mem.pref.rate, RATES, '듣는 속도');
const voices = (i, k, rate = speed()) => `<div class="row"><button type="button" data-clip="${i}/${k}">${ICON.play}${k === D[i].last ? '여자 목소리' : '듣기'}</button>${k === D[i].last ? `<button type="button" data-clip="${i}/m">${ICON.play}남자 목소리</button>` : ''}${rate}</div>`;
const videoLink = i => `<a href="https://youtu.be/${D[i].vid}?t=${Math.max(0, D[i].t - 9)}" target="_blank" rel="noopener">영상에서 이 문장 보기</a>`;
const starBtn = i => `<button type="button" class="star" data-star="${i}" aria-pressed="${!!mem.star[i]}" aria-label="${name(i)} 모아 두기">${mem.star[i] ? '★' : '☆'}</button>`;
const sent = i => `<section class="sent"><div class="head"><p class="kos"><span class="dim">${name(i)}</span><br>${esc(D[i].ko)}</p>${starBtn(i)}</div><p class="en" lang="en">${enHTML(i, D[i].last)}</p>${voices(i, D[i].last, '')}${tips(i)}<p>${videoLink(i)}</p></section>`;
const cells = (m, ids) => `<div class="cells" style="--n:${ids.length}" role="img" aria-label="${MODES[m][0]}: 맞은 문장 ${right(m, ids)}개, 틀린 문장 ${wrong(m, ids).length}개, 전체 ${ids.length}개">${ids.map(i => { const v = mem.last[m]?.[i]; return `<i class="${v === 1 ? 'y' : v === 0 ? 'n' : ''}"></i>`; }).join('')}</div>`;

/* ---------- 첫 화면 ---------- */
function home() {
  const c = mem.cur, d = due().length, n = mem.days[today()] || 0, s = streak(), stars = IDS.filter(i => mem.star[i]).length;
  app.innerHTML = `<h1 tabindex="-1">영어 길게 말하기 연습</h1>
<p class="dim">Jim's Language TV의 영어 길게 말하기 ${EPS.length}편, 문장 ${IDS.length}개를 말하고 쓰는 연습장입니다.${n ? ` 오늘 ${n}문장을 풀었습니다.` : ''}${s > 1 ? ` ${s}일째 이어서 하고 있습니다.` : ''}</p>
${c ? `<div class="box"><b>${esc(c.name)} ${MODES[c.m][0]}</b> ${c.i + 1}번째 문장에서 멈췄습니다 (${c.q.length}문장 중).<div class="row"><button type="button" class="go" data-do="resume">이어서 하기</button></div></div>` : ''}
${d ? `<div class="box"><b>오늘 복습할 문장 ${d}개</b><p class="dim">틀렸거나 외운 지 며칠 지난 문장입니다. 한 번에 20개까지 나옵니다.</p><div class="row"><button type="button" class="go" data-mixed="due" data-m="speak">말하기로 복습</button><button type="button" data-mixed="due" data-m="write">쓰기로 복습</button></div></div>` : ''}
<h2>전체 문장에서 풀기</h2>
<p class="dim">섞어서 풀면 모든 편에서 20문장을 무작위로 뽑습니다.</p>
<div class="row"><button type="button" data-mixed="all" data-m="speak">섞어서 말하기</button><button type="button" data-mixed="all" data-m="write">섞어서 영작하기</button><button type="button" data-mixed="all" data-m="dict">섞어서 받아쓰기</button></div>
<div class="row"><button type="button" data-do="find">문장 찾기</button>${stars ? `<button type="button" data-do="stars">모아 둔 문장 ${stars}개</button>` : ''}</div>
<h2>편 고르기</h2>
<p class="dim">처음이면 아무 편이나 골라 문장 늘리기부터 해 보세요. 위 줄은 실전 말하기, 아래 줄은 영작하기에서 맞은 문장입니다.</p>
<ul class="eps">${[...EPS].reverse().map(({n}) => { const {ids} = E[n]; return `<li><button type="button" data-ep="${n}"><b>${n}편</b><span class="dim">문장 ${ids.length}개, 말하기 ${right('speak', ids)}, 쓰기 ${right('write', ids)}</span><span class="one">${esc(D[ids[0]].ko)}</span><span>${cells('speak', ids)}${cells('write', ids)}</span></button></li>`; }).join('')}</ul>
<details><summary>마이크와 기록 안내</summary>
<p>말하기 문제에서 마이크를 누르고 영어로 말하면 글로 바뀌고, 정답과 낱말을 비교해 채점합니다. 크롬에서 <a href="${SITE}">사이트 주소</a>로 여는 것을 권합니다. 이때 목소리는 글로 바꾸기 위해 브라우저 회사(크롬은 구글) 서버로 전송됩니다.</p>
<p>마이크가 안 되면 글 상자를 누르고 휴대폰 키보드의 마이크를 영어로 바꿔 말하세요. 소리 내어 말한 뒤 '정답 보기'를 누르고 스스로 채점해도 됩니다.</p>
<p>말을 글로 바꾸는 기능은 가끔 잘못 알아듣습니다. 맞게 말했는데 틀렸다고 나오면 '맞은 것으로 바꾸기'를 누르세요. 발음의 좋고 나쁨은 채점하지 않습니다.</p>
<p>쓰기 문제는 철자까지 맞아야 맞은 것으로 기록합니다. 대문자와 문장부호는 보지 않습니다. 자주 쓰는 다른 표현은 정답으로 받지만 모두 받지는 못합니다. 뜻이 같은 다른 문장을 썼다면 '맞은 것으로 바꾸기'를 누르세요.</p>
<p>들리는 소리는 컴퓨터가 만든 미국식 발음이고, 인터넷이 끊기면 기기에 든 목소리로 읽습니다. 녹음한 목소리는 이 화면에만 있다가 다음 문장으로 가면 사라집니다. 푼 기록은 이 브라우저에만 저장되며 다른 기기와 나누지 않습니다.</p>
<p>문장과 '영상 풀이' 표시가 있는 설명은 영상에 나온 것이고, 나머지 표현 설명과 다른 정답은 이 연습장을 만들며 덧붙였습니다.</p></details>
<div class="row" id="reset"><button type="button" class="txt" data-do="reset">기록 모두 지우기</button></div>`;
}

/* ---------- 편 화면 ---------- */
const parts = ids => Array.from({length: Math.ceil(ids.length / 10)}, (_, p) => [p + 1, `${p * 10 + 1}~${Math.min(p * 10 + 10, ids.length)}`]);
const chosen = n => { const {ids} = E[n], p = mem.pref.part; return p && (p - 1) * 10 < ids.length ? ids.slice(p * 10 - 10, p * 10) : ids; };
function episode(n) {
  const {ids, id, title} = E[n], p = mem.pref.part, k = p && (p - 1) * 10 < ids.length ? p : 0;
  app.innerHTML = `<div class="top"><b></b><button type="button" data-do="home">나가기</button></div><h1 tabindex="-1">${n}편</h1>
<p class="dim">문장 ${ids.length}개. <a href="https://youtu.be/${id}" target="_blank" rel="noopener">${esc(title)}</a></p>
<div class="row"><button type="button" data-note="${n}">문장 모아 보기</button></div>
<div class="row">${seg('part', k, [[0, '전체'], ...parts(ids)], '문장 범위')}${seg('mix', mem.pref.mix, [[false, '차례대로'], [true, '섞어서']], '순서')}</div>
${GROUPS.map(([g, ms]) => `<h2>${g}</h2>${ms.map(m => { const [t, d] = MODES[m], w = wrong(m, ids).length, c = mem.n[`${n}${m}`];
  return `<section class="mode"><h3>${t}</h3><p class="dim">${d}</p>${cells(m, ids)}
<div class="row"><button type="button" class="go" data-start="${m}" data-from="${n}">시작</button>${w ? `<button type="button" data-start="${m}" data-from="${n}" data-only="1">틀린 ${w}문장만</button>` : ''}${c ? `<span class="dim">${c}번 끝까지 풀었습니다</span>` : ''}</div></section>`; }).join('')}`).join('')}
<p class="dim">칸 하나가 문장 하나입니다. 초록은 맞은 문장, 빨강은 다시 볼 문장입니다.</p>`;
}

/* ---------- 문제 ---------- */
let ui = {}, drawn = 0;
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// 지금 문장의 맞고 틀림을 기록과 복습 날짜에 적는다
function settle(c) {
  const i = c.q[c.i], ok = c.steps.every(Boolean);
  c.ok.push(ok ? 1 : 0); (mem.last[c.m] ??= {})[i] = ok ? 1 : 0; plan(c.m, i, ok);
}
function start(m, q, from, label, swap) {
  if (!q.length) return;
  const old = mem.cur; // 채점만 하고 '다음'을 누르지 않은 문장. 문장 늘리기는 다 했거나 틀린 단계가 있을 때만 적는다
  if (old && typeof old.first === 'boolean') { old.steps.push(old.first); if (old.m !== 'grow' || old.steps.length > D[old.q[old.i]].last || old.steps.includes(false)) settle(old); }
  mem.cur = {m, q, from, name: label, i: 0, k: 0, steps: [], ok: []}; save(); ui = {}; go('play', swap);
}
const at = () => { const c = mem.cur, i = c.q[c.i], last = D[i].last; return {c, i, k: c.m === 'grow' ? Math.min(c.k, last) : last, last}; };
const bare = w => { const t = w.replace(/[.,?!]/g, ''); return /^(I|I'\w+|[A-Z]{2,}|Mr|Mrs|Ms|Dr)$/.test(t) || PROPER.has(t) ? t : t.toLowerCase(); };
// 문장 가운데에서도 대문자로 쓴 낱말은 이름으로 보고 대문자를 남긴다
const PROPER = new Set(IDS.flatMap(i => full(i).split(' ').filter((w, j, a) => j && !/[.?!]$/.test(a[j - 1]) && /^[A-Z][a-z]/.test(w)).map(w => w.replace(/[.,?!]/g, ''))));

function play1() {
  const {c, i, k, last} = at(), [title] = MODES[c.m];
  if (typeof c.first === 'boolean') ui.first = c.first;
  const pct = (c.i + (c.m === 'grow' ? k / (last + 1) : 0)) / c.q.length * 100;
  app.innerHTML = `<div class="top"><b tabindex="-1" id="qh">${title}</b><span class="dim">${c.i + 1} / ${c.q.length}</span><button type="button" data-do="leave">나가기</button></div>
<div class="bar"><i style="width:${pct}%"></i></div><p class="dim">${name(i)}</p><div id="q"></div><div id="a"></div>`;
  ({grow: askSay, speak: askSay, write: askSay, dict: askSay, order: askOrder, blank: askBlank, shadow: askShadow})[c.m]();
  pre.src = clip(i, k).src; // 누르자마자 들리도록 미리 받아 둔다
}
const tellRow = `<div class="row"><button type="button" class="go" data-do="grade">채점하기</button><button type="button" data-do="hint">힌트</button><button type="button" data-do="reveal">정답 보기</button></div>`;
const NOMIC = LOCAL ? `내려받은 파일로 열면 이 화면의 마이크를 쓸 수 없습니다. <a href="${SITE}">사이트 주소</a>로 열거나, 글 상자를 누르고 키보드의 마이크(영어)로 말하세요.`
  : '이 브라우저는 말을 글로 바꾸지 못합니다. 키보드의 마이크(영어)로 말하거나, 소리 내어 말한 뒤 정답 보기를 누르세요.';

function askSay() {
  const {c, i, k, last} = at(), pen = PEN(c.m), talk = !pen && SR;
  const ask = c.m === 'grow' ? `<p class="dim">${esc(D[i].ko)}</p><p><b>${k + 1}단계</b> / ${last + 1}단계${k ? '. 앞에서 말한 데에 밑줄 친 조각을 붙여 처음부터 말하세요.' : '. 영어로 말해 보세요.'}</p><p class="kc">${kcHTML(i, k, 1)}</p>`
    : c.m === 'dict' ? `<p class="dim">듣고 들리는 대로 쓰세요. 몇 번이든 다시 들어도 됩니다.</p>${voices(i, last)}<p class="live snd" role="status"></p>`
    : `<p class="dim">${pen ? '영어 문장으로 쓰세요.' : '영어로 한 번에 말해 보세요.'}</p><p class="kc">${esc(D[i].ko)}</p>`;
  $('#q').innerHTML = `${ask}${talk ? `<div class="row big"><button type="button" class="mic" data-do="mic">${ICON.mic}말하기</button></div>` : ''}
<textarea id="say" lang="en" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" aria-label="${pen ? '내가 쓴 영어' : '내가 말한 영어'}" placeholder="${pen ? '여기에 영어로 쓰세요.' : '말하면 여기에 적힙니다. 직접 써도 됩니다.'}"></textarea>
<p class="live" role="status" id="msg">${pen || talk ? '' : NOMIC}</p>
<p class="hint" id="hint" lang="en" role="status" hidden></p>${tellRow}`;
  if (c.m === 'dict') play([clip(i, last)], {btn: $(`[data-clip="${i}/${last}"]`), note: (_, s) => quiet($('#q'), s)});
}
function mic() {
  const {i, k} = at(), b = $('[data-do=mic]'), box = $('#say'), msg = $('#msg'), here = ui;
  if (ear) { b.innerHTML = `${ICON.stop}말한 내용을 적고 있습니다`; ear.halt(); return; }
  const idle = t => { b.classList.remove('on'); b.innerHTML = `${ICON.mic}${t}`; };
  ui.now = false; b.classList.add('on'); b.innerHTML = `${ICON.stop}듣고 있습니다. 다 말했으면 누르세요`; msg.textContent = '';
  listen(box, s => best(i, k, s).score, err => {
    if (here !== ui || !b.isConnected) return;
    const g = best(i, k, box.value);
    idle(box.value ? '이어서 말하기' : '말하기');
    if (err === 'aborted') return;
    if (ui.now && box.value) return judge();
    ui.now = false;
    if (err) { msg.textContent = MICERR[err] || '마이크를 시작하지 못했습니다. 다시 눌러 보세요.'; return; }
    if (box.value && (g.enough || g.score === 1)) return judge();
    msg.textContent = box.value ? '중간에 끊겼으면 이어서 말하기를, 다 말했으면 채점하기를 누르세요.' : MICERR['no-speech'];
  });
}
const heads = t => t.split(' ').map(w => w[0] + '…').join(' ');
const firsts = t => t.split(' ').map(w => { const l = w.replace(/[^A-Za-z0-9']/g, ''); return l ? l[0] + '_'.repeat(l.length - 1) : w; }).join(' ');
function hint() {
  const {c, i, k} = at();
  if (c.m === 'order') { const w = words(i), n = ui.put.findIndex((t, j) => w[t] !== w[j]);
    if (n >= 0) ui.put = ui.put.slice(0, n); // 처음 틀린 자리부터 비우고 맞는 낱말 하나를 놓는다
    const t = w.map((_, j) => j).find(j => !ui.put.includes(j) && w[j] === w[ui.put.length]); if (t !== undefined) ui.put.push(t); tiles(); return; }
  const h = $('#hint'); h.hidden = false;
  h.textContent = c.m === 'blank' ? D[i].x.map(([s], n) => `${n + 1}번 ${firsts(s)}`).join(', ') : firsts(step(i, k));
}

const words = i => full(i).split(' ').map(bare);
function askOrder() {
  const {i} = at(), w = words(i);
  if (!ui.tiles) { do ui.tiles = shuffle(w.map((_, j) => j)); while (ui.tiles.every((t, j) => w[t] === w[j])); ui.put = []; }
  $('#q').innerHTML = `<p class="dim">낱말을 눌러 영어 어순대로 놓으세요. 놓은 낱말을 누르면 되돌아갑니다.</p><p class="kc">${kcHTML(i, D[i].last)}</p>
<div class="tiles put" id="put" lang="en" role="group" aria-label="내가 만든 문장"></div><div class="tiles" id="pool" lang="en" role="group" aria-label="남은 낱말"></div>${tellRow}`;
  tiles();
}
function tiles() {
  const w = words(at().i), f = document.activeElement?.dataset?.t;
  $('#put').innerHTML = ui.put.map(t => `<button type="button" data-t="${t}">${esc(w[t])}</button>`).join('') || '<span class="dim" lang="ko">여기에 문장이 만들어집니다</span>';
  $('#pool').innerHTML = ui.tiles.filter(t => !ui.put.includes(t)).map(t => `<button type="button" data-t="${t}">${esc(w[t])}</button>`).join('');
  $('[data-do=grade]').disabled = ui.put.length < w.length;
  if (f !== undefined) ($('#pool button') || $('[data-do=grade]')).focus();
}

function gapHTML(i, f) {
  const t = full(i); let h = '', p = 0;
  D[i].x.forEach(([s], n) => { const a = t.indexOf(s, p); h += esc(t.slice(p, a)) + f(s, n); p = a + s.length; });
  return h + esc(t.slice(p));
}
function askBlank() {
  const {i} = at();
  $('#q').innerHTML = `<p class="dim">빈칸에 들어갈 표현을 쓰세요. 흐린 글자는 각 낱말의 첫 글자입니다.</p><p class="kc">${esc(D[i].ko)}</p>
<p class="en gap">${gapHTML(i, (s, n) => `<input id="g${n}" lang="en" autocapitalize="off" autocorrect="off" autocomplete="off" spellcheck="false" style="--n:${s.length}" placeholder="${esc(heads(s))}" aria-label="빈칸 ${n + 1}, ${s.split(' ').length}단어, 첫 글자 ${esc(heads(s))}">`)}</p><p class="hint" id="hint" lang="en" role="status" hidden></p>${tellRow}`;
}

function askShadow() {
  const {i, last} = at();
  mine = null;
  $('#q').innerHTML = `<p class="dim">${esc(D[i].ko)}</p><p class="en" id="sh">${enHTML(i, last)}</p>
<div class="row"><button type="button" class="go" data-do="loop">${ICON.play}듣고 따라 말하기</button><button type="button" data-do="veil" aria-pressed="false">영어 가리기</button></div>
<div class="row">${seg('rep', mem.pref.rep, [[1, '1번'], [3, '3번'], [5, '5번']], '반복 횟수')}${seg('rate', mem.pref.rate, RATES, '듣는 속도')}</div>
<p class="live" role="status" id="msg">한 번 들려준 뒤 따라 말할 틈을 줍니다. 여자와 남자 목소리가 번갈아 나옵니다.</p>
<div class="box">${canRec() ? `<b>내 목소리와 비교하기</b><div class="row"><button type="button" class="mic" data-do="rec">${ICON.mic}녹음하기</button><span id="cmp" class="row" style="margin:0" hidden><button type="button" data-do="cmp">${ICON.play}예시 다음 나</button><button type="button" data-do="me">${ICON.play}내 목소리만</button></span></div><p class="live" role="status" id="rmsg"></p>`
    : '이 화면에서는 녹음할 수 없습니다. 휴대폰의 녹음 앱을 쓰거나 크롬에서 사이트 주소로 열어 주세요.'}</div>
${tips(i)}<p>${videoLink(i)}</p>
<p><b>이 문장, 막힘없이 따라 말했나요?</b></p><div class="row big"><button type="button" data-do="self0">더 연습할래요</button><button type="button" class="go" data-do="self1">잘 말했어요</button></div>`;
}
function loop(b) {
  if (b.classList.contains('playing')) { hush(); return; }
  const {i, last} = at(), n = mem.pref.rep;
  play(Array.from({length: n}, (_, j) => clip(i, j % 2 ? 'm' : last)), {gap: 1.3, btn: b, note: (j, s) => {
    if (!b.isConnected) return;
    $('#msg').textContent = s === 'hear' ? `${n}번 중 ${j + 1}번째, 잘 들으세요` : s === 'say' ? `${n}번 중 ${j + 1}번째, 지금 따라 말하세요` : s === 'cut' ? '멈췄습니다.' : s === 'fail' ? noSound() : '끝났습니다. 한 번 더 들어도 됩니다.';
    b.innerHTML = j < 0 ? `${ICON.play}듣고 따라 말하기` : `${ICON.stop}멈추기`;
  }});
}
function rec(b) {
  if (tape) { tape.rec.stop(); return; }
  const reset = () => { b.classList.remove('on'); b.innerHTML = `${ICON.mic}${mine ? '다시 녹음하기' : '녹음하기'}`; };
  b.disabled = true;
  record(r => {
    if (!b.isConnected) return;
    b.disabled = false;
    if (r === 'on') { b.classList.add('on'); b.innerHTML = `${ICON.stop}녹음 끝내기`; $('#rmsg').textContent = '녹음하고 있습니다. 문장을 말하세요.'; return; }
    reset(); $('#cmp').hidden = !mine;
    if (r === 'drop') { $('#rmsg').textContent = '녹음을 멈췄습니다. 다시 녹음해 주세요.'; return; }
    $('#rmsg').textContent = r ? '녹음했습니다. 들어 보세요.' : '마이크를 쓸 수 없습니다. 마이크를 허용했는지 확인해 주세요.';
  });
}

/* ---------- 채점 결과 ---------- */
// 문제 방식마다 {ok, body: 정답 표시, mine: 내 답 설명, title?, cls?}를 돌려준다. 아직 채점할 답이 없으면 null
function checkOrder(i) {
  const w = words(i), ok = ui.put.length === w.length && ui.put.every((t, j) => w[t] === w[j]);
  return {ok, mine: ok ? '' : `<p>내 답: <span lang="en">${ui.put.map((t, j) => w[t] === w[j] ? esc(w[t]) : `<u>${esc(w[t])}</u>`).join(' ')}</span></p><p class="dim">밑줄 친 낱말의 자리가 다릅니다.</p>`};
}
function checkBlank(i) {
  const v = $$('.gap input').map(e => e.value.trim()), fits = (a, b) => grade(a, b, [], true).score === 1;
  if (!v.some(Boolean)) { $('#g0').focus(); return null; }
  // everyday(일상적인)는 every day(매일)와 다른 말이라 빈칸에서는 틀린 답이다
  const hit = D[i].x.map(([s, , , , alt], n) => /everyday/i.test(v[n]) === /everyday/i.test(s) && [s, ...alt].some(a => fits(a, v[n])));
  return {ok: hit.every(Boolean), body: gapHTML(i, (s, n) => `<span class="c ${hit[n] ? 'c2' : 'c3'}">${esc(s)}</span>`),
    mine: hit.map((h, n) => h && fits(D[i].x[n][0], v[n]) ? '' : `<p>빈칸 ${n + 1}에 쓴 답: <span lang="en">${esc(v[n]) || '(비움)'}</span>${h ? ' (이렇게 말해도 됩니다)' : ''}</p>`).join('')};
}
function checkSay(i, k, pen) {
  const said = $('#say').value.trim();
  if (!norm(said).length) {
    $('#msg').textContent = said ? '영어로 적힌 말이 없습니다. 영어로 써 보세요.' : pen ? '먼저 써 보세요. 모르겠으면 힌트나 정답 보기를 누르세요.' : '먼저 말하거나 써 보세요. 소리 내어 말했으면 정답 보기를 눌러도 됩니다.';
    $('#say').focus(); return null;
  }
  const g = best(i, k, said, pen), close = g.score >= PASS && !g.anti, ok = pen ? g.score === 1 : close, w = g.t.split(' ');
  const off = [...g.miss].map(j => w[j]).join(' ');
  return {ok, body: enHTML(i, k, g.alt ? new Set() : g.miss),
    title: close && g.score < 1 ? (pen ? '아깝습니다' : '거의 맞았어요') : '', cls: close && g.score < 1 ? 'a' : '',
    mine: `<p>내 답: <span lang="en">${esc(said)}</span></p>${g.alt && g.score === 1 ? '<p>영상 문장과 표현이 다르지만 이렇게 말해도 됩니다.</p>' : ''}${g.anti && g.score >= PASS ? '<p><b>not, never처럼 부정하는 말이 정답과 달라 뜻이 반대가 됩니다.</b></p>' : ''}${g.score < 1 ? `<p class="dim">낱말 일치 ${Math.round(g.score * 100)}%.${off ? ` 빠졌거나 다르게 쓴 낱말${g.alt ? '' : '(물결 밑줄)'}: <span lang="en">${esc(off)}</span>` : ''}${g.extra.length ? ` 정답에 없는 말: <span lang="en">${esc([...new Set(g.extra)].join(', '))}</span>` : ''}</p>` : ''}`};
}
function judge(shown) {
  const {c, i, k, last} = at(), pen = PEN(c.m), say = c.m === 'grow' || c.m === 'speak';
  stopMic(); hush();
  const r = shown ? {ok: false, body: c.m === 'blank' ? gapHTML(i, s => `<span class="c c2">${esc(s)}</span>`) : ''} : c.m === 'order' ? checkOrder(i) : c.m === 'blank' ? checkBlank(i) : checkSay(i, k, pen);
  if (!r) return;
  const again = ui.first !== undefined;
  if (!shown && !again) { c.first = ui.first = r.ok; save(); }
  const title = r.title || (shown ? (say ? '정답입니다. 맞게 말했나요?' : '정답입니다. 알고 있었나요?') : r.ok ? '정확해요' : '다시 볼 문장이에요');
  const cls = r.cls || (shown ? 'a' : r.ok ? 'y' : 'n');
  $('#q').querySelectorAll('button,textarea,input').forEach(e => { e.disabled = true; });
  $$('#q .row,#q .live,#q .hint,#q textarea,#q .tiles,#q .gap').forEach(e => { e.hidden = true; });
  $('#a').innerHTML = `<section class="ans ${cls}"><h2 tabindex="-1">${title}</h2>${c.m === 'dict' ? `<p>${esc(D[i].ko)}</p>` : ''}<p class="en" lang="en">${r.body || enHTML(i, k)}</p>${r.mine || ''}${again && !shown ? '<p class="dim">다시 한 답은 연습이라 기록은 첫 채점대로 남습니다.</p>' : ''}
${voices(i, k)}<p class="live snd" role="status"></p>
${ui.first === undefined ? `<div class="row big"><button type="button" data-do="self0">${say ? '틀렸어요' : '다시 볼래요'}</button><button type="button" class="go" data-do="self1">${say ? '맞게 말했어요' : '알고 있었어요'}</button></div>`
    : `<div class="row big"><button type="button" data-do="again">${say ? '한 번 더 말하기' : '한 번 더 풀기'}</button><button type="button" class="go" data-do="next">${k < last && c.m === 'grow' ? '다음 조각 붙이기' : '다음 문장'}</button></div><div class="row"><button type="button" class="txt" data-do="flip"></button>${starBtn(i)}</div>`}${c.m !== 'grow' || k === last ? tips(i) + `<p>${videoLink(i)}</p>` : ''}</section>`;
  drawn = performance.now(); flipText(); live(title);
  ($('[data-do=next]') || $('.ans h2')).focus({preventScroll: true});
  $('#a').scrollIntoView({block: 'nearest'});
  play([clip(i, k)], {btn: $(`#a [data-clip="${i}/${k}"]`), note: (_, s) => quiet($('#a'), s)});
}
function flipText() { const b = $('[data-do=flip]'); if (b) b.textContent = ui.first ? '기록: 맞음. 틀린 것으로 바꾸기' : '기록: 틀림. 맞은 것으로 바꾸기'; }
function next() {
  const {c, k, last} = at();
  delete c.first; c.steps.push(!!ui.first);
  if (k < last) { c.k = k + 1; ui = {}; save(); return show(); }
  settle(c);
  Object.assign(c, {k: 0, steps: [], i: c.i + 1}); ui = {};
  if (c.i < c.q.length) { save(); return show(); }
  mem.res = {m: c.m, q: c.q, ok: c.ok, from: c.from, name: c.name};
  if (E[c.from]?.ids.length === c.q.length) mem.n[`${c.from}${c.m}`] = (mem.n[`${c.from}${c.m}`] || 0) + 1;
  mem.cur = null; save(); go('done', true);
}

/* ---------- 결과와 목록 ---------- */
function done() {
  const {m, q, ok, from} = mem.res, bad = q.filter((_, n) => !ok[n]), y = q.length - bad.length;
  app.innerHTML = `<h1 tabindex="-1">${q.length}문장 중 ${y}문장 맞음</h1><p>${esc(mem.res.name)} ${MODES[m][0]}을 끝까지 풀었습니다.${bad.length ? ' 틀린 문장은 내일 복습에 다시 나옵니다.' : ' 전부 맞았습니다.'}</p>
<div class="row big">${bad.length ? `<button type="button" class="go" data-do="retry">틀린 ${bad.length}문장 다시</button>` : ''}<button type="button" data-do="redo"${bad.length ? '' : ' class="go"'}>처음부터 다시</button><button type="button" data-do="${E[from] ? 'back' : 'home'}">다른 문제 고르기</button></div>
${bad.length ? `<h2>다시 볼 문장</h2><div class="row">${speed()}</div>${bad.map(sent).join('')}` : ''}`;
}
const VEIL = () => `<div class="row">${seg('veil', '', [['', '모두 보기'], ['hide-en', '영어 가리기'], ['hide-ko', '우리말 가리기']], '가리기')}</div><p class="dim">가린 문장은 누르면 보입니다.</p>`;
function list(title, ids, out) {
  app.innerHTML = `<div class="top"><b></b><button type="button" data-do="${out}">나가기</button></div><h1 tabindex="-1">${title}</h1>${VEIL()}
<div class="row"><button type="button" data-ids="speak">이 문장들로 말하기</button><button type="button" data-ids="write">이 문장들로 쓰기</button></div>
${ids.length ? `<div class="row">${speed()}</div>` : ''}<p class="live snd" role="status"></p><div id="list">${ids.map(sent).join('') || '<p>아직 모아 둔 문장이 없습니다. 문장 옆의 별을 누르면 여기에 모입니다.</p>'}</div>`;
  ui.ids = ids; ui.title = title;
}
let query = '';
function find() {
  app.innerHTML = `<div class="top"><b></b><button type="button" data-do="home">나가기</button></div><h1 tabindex="-1">문장 찾기</h1>
<input type="search" id="find" value="${esc(query)}" placeholder="예: look forward to, 병원" aria-label="찾을 말" autocapitalize="off" autocomplete="off" spellcheck="false"><div class="row">${speed()}</div><p class="live snd" role="status"></p><div id="list"></div>`;
  found();
}
function found() {
  const w = query.trim().toLowerCase().replace(/[’‘]/g, "'"), hit = w ? IDS.filter(i => `${full(i)} ${D[i].ko} ${D[i].x.map(x => x[1] + ' ' + x[2]).join(' ')}`.toLowerCase().includes(w)) : [];
  $('.snd').textContent = !w ? '낱말이나 표현을 쓰면 전체 문장에서 찾습니다.' : hit.length > 40 ? `${hit.length}문장 가운데 처음 40문장입니다.` : hit.length ? `${hit.length}문장을 찾았습니다.` : '찾은 문장이 없습니다. 더 짧은 말로 찾아보세요.';
  $('#list').innerHTML = hit.slice(0, 40).map(sent).join('');
}

/* ---------- 화면 옮기기와 누르기 ---------- */
const go = (h, swap) => { if (swap) location.replace('#' + h); else if (location.hash.slice(1) === h) show(); else location.hash = h; };
let day = 0;
function show() {
  stopMic(); hush(); live(''); day = today();
  const h = location.hash.slice(1), n = +h.slice(1);
  if (h === 'play' && mem.cur) play1(); else if (h === 'done' && mem.res) done(); else if (h === 'find') find();
  else if (h === 'stars') list('모아 둔 문장', IDS.filter(i => mem.star[i]), 'home');
  else if (h[0] === 'e' && E[n]) episode(n); else if (h[0] === 'n' && E[n]) list(`${n}편 문장 모아 보기`, E[n].ids, 'back'); else home();
  const w = document.getElementById('warn'); w.hidden = saves; if (!saves) w.textContent = '이 화면에서는 푼 기록이 저장되지 않습니다. 크롬에서 사이트 주소로 열면 저장됩니다.';
  drawn = performance.now(); scrollTo(0, 0); (h ? $('#qh') || $('h1') : null)?.focus({preventScroll: true});
}
// 편에서 시작한 문제는 그 편으로, 섞어 푼 문제는 첫 화면으로 돌아간다
const homeOf = from => E[from] ? 'e' + from : '';
const DO = {
  resume: () => { ui = {}; go('play'); }, home: () => go(''), find: () => go('find'), stars: () => go('stars'),
  leave: () => go(homeOf(mem.cur?.from), true), back: () => { const h = location.hash; go(h[1] === 'n' ? 'e' + h.slice(2) : homeOf(mem.res?.from)); },
  reset: () => { $('#reset').innerHTML = '<span>푼 기록과 모아 둔 문장이 모두 사라집니다.</span><button type="button" data-do="wipe">지우기</button><button type="button" data-do="keep">그대로 두기</button>'; $('[data-do=keep]').focus(); },
  wipe: () => { mem = {...MEM0, last: {}, n: {}, box: {}, star: {}, days: {}, pref: mem.pref}; save(); show(); }, keep: () => { $('#reset').innerHTML = '<button type="button" class="txt" data-do="reset">기록 모두 지우기</button>'; },
  mic, hint, grade: () => { if (ear && !ui.now) { ui.now = true; ear.halt(); } else judge(); }, reveal: () => judge(true), next,
  again: () => { hush(); const f = ui.first; ui = {first: f}; play1(); $('#say')?.focus({preventScroll: true}); },
  flip: () => { mem.cur.first = ui.first = !ui.first; save(); flipText(); },
  self0: () => { ui.first = false; next(); }, self1: () => { ui.first = true; next(); },
  loop, rec, veil: b => { const on = $('#sh').style.filter; $('#sh').style.filter = on ? '' : 'blur(10px)'; b.textContent = on ? '영어 가리기' : '영어 보기'; b.setAttribute('aria-pressed', String(!on)); },
  cmp: b => { const {i, last} = at(); play([clip(i, last), {src: mine, rate: 1}], {btn: b}); }, me: b => play([{src: mine, rate: 1}], {btn: b}),
  retry: () => { const {m, q, ok, from, name: l} = mem.res; start(m, q.filter((_, n) => !ok[n]), from, l, true); },
  redo: () => { const {m, q, from, name: l} = mem.res; start(m, q, from, l, true); },
};
function pickMixed(kind, m) {
  if (kind === 'due') return start(m, due().slice(0, 20), '', '복습');
  start(m, shuffle(IDS).slice(0, 20), '', '섞어 풀기');
}
// 가린 문장은 키보드로도 열 수 있고, 화면 낭독기도 열기 전에는 읽지 않는다
function veil(v) {
  $('#list').className = v;
  $$('#list [data-veil]').forEach(x => { x.style.filter = ''; ['data-veil', 'role', 'tabindex', 'aria-label'].forEach(a => x.removeAttribute(a)); });
  if (v) $$(v === 'hide-en' ? '#list .en,#list .x b' : '#list .kos').forEach(x => { x.dataset.veil = ''; x.tabIndex = 0; x.setAttribute('role', 'button'); x.setAttribute('aria-label', '가린 말 보기'); });
}
function press(b) {
  const d = b.dataset;
  if (d.do) DO[d.do](b);
  else if (d.ep) go('e' + d.ep);
  else if (d.note) go('n' + d.note);
  else if (d.mixed) pickMixed(d.mixed, d.m);
  else if (d.ids) start(d.ids, mem.pref.mix ? shuffle(ui.ids) : ui.ids, D[ui.ids[0]] && location.hash[1] === 'n' ? D[ui.ids[0]].ep : '', location.hash[1] === 'n' ? `${D[ui.ids[0]].ep}편` : ui.title);
  else if (d.start) { const q = d.only ? wrong(d.start, E[d.from].ids) : chosen(+d.from); start(d.start, mem.pref.mix ? shuffle(q) : q, +d.from, `${d.from}편`); }
  else if (d.star) { const i = d.star; if (mem.star[i]) delete mem.star[i]; else mem.star[i] = 1; save(); b.outerHTML = starBtn(i); $(`[data-star="${i}"]`)?.focus({preventScroll: true}); }
  else if (d.clip) { if (b.classList.contains('playing')) hush(); else { const [i, k] = d.clip.split('/'); play([clip(i, k === 'm' ? k : +k)], {btn: b, note: (_, s) => quiet(b, s)}); } }
  else if (d.t !== undefined) { const t = +d.t; ui.put = ui.put.includes(t) ? ui.put.filter(x => x !== t) : [...ui.put, t]; tiles(); }
  else if (d.seg) {
    if (d.seg === 'veil') { veil(d.v); } else { mem.pref[d.seg] = JSON.parse(d.v); save(); }
    $$(`[data-seg=${d.seg}]`).forEach(x => x.setAttribute('aria-pressed', String(x.dataset.v === d.v)));
  }
}
app.addEventListener('click', e => {
  const s = e.target.closest('[data-veil]'); if (s) { const on = !s.style.filter; s.style.filter = on ? 'none' : ''; if (on) s.removeAttribute('aria-label'); else s.setAttribute('aria-label', '가린 말 보기'); return; }
  const b = e.target.closest('button'); if (!b || b.disabled || performance.now() - drawn < 350) return; // 두 번 누른 것이 새 화면의 단추에 닿지 않게
  press(b);
});
app.addEventListener('input', e => { if (e.target.id === 'find') { query = e.target.value; found(); } });
app.addEventListener('keydown', e => {
  if (e.target.matches('[data-veil]') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); return; }
  if (e.key !== 'Enter' || e.isComposing) return;
  if (e.repeat) { e.preventDefault(); return; }
  if (e.target.id === 'say') { e.preventDefault(); DO.grade(); }
  else if (e.target.id === 'find') e.target.blur();
  else if (e.target.matches('.gap input')) { e.preventDefault(); const left = $$('.gap input').find(x => !x.value.trim()); if (left) left.focus(); else judge(); }
});
addEventListener('hashchange', () => { ui = {}; show(); });
// 다른 탭에서 푼 기록을 이 탭의 옛 기록으로 덮어쓰지 않게 다시 읽는다. 이 탭에서 풀던 문제와 결과 화면은 그대로 둔다
const resting = () => /^#?(e\d+)?$/.test(location.hash);
addEventListener('storage', e => {
  if (e.key !== KEY && e.key !== null) return;
  const {cur, res} = mem, h = location.hash; mem = read();
  if (h === '#play') mem.cur = cur; else if (h === '#done') mem.res = res; else if (resting()) show();
});
// 탭을 열어 둔 채 날이 바뀌면 복습할 문장이 달라진다
document.addEventListener('visibilitychange', () => { if (document.hidden) { hush(); stopMic(); } else if (day !== today() && resting()) show(); });
show();
