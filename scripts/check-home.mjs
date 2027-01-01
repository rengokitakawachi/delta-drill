// npm test から呼ばれる。トップページ（home.html）の数が、ドリルと sheet の画面の数と食い違わないことを確かめる。
//  1. 索引 data/home.json が、本体・問題・シートの今の中身と一致する
//  2. 仮の記録を作り、ドリル本体の関数（復習の数・今日の数・7日間の時間・読んだページ）と sheet の関数（正答・誤答・7日間の時間）に通した値と、トップページの値が同じ
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {buildIndex, OUT} from './home-index.mjs';

const fail = (m) => { console.error(`FAIL home: ${m}`); process.exit(1); };
if (readFileSync(OUT, 'utf8') !== buildIndex()) fail(`${OUT} が今の中身と一致しない。\`npm run version:fix\` を実行してコミットすること`);
const I = JSON.parse(readFileSync(OUT, 'utf8'));
const app = readFileSync('shaichi-ch1-2.html', 'utf8'), home = readFileSync('home.html', 'utf8'), sheet = readFileSync('sheets.html', 'utf8');
const fn = (name) => {   // 本体から関数を1つ抜き出す
  const i = app.indexOf(`function ${name}(`); if (i < 0) fail(`本体に ${name} が無い`);
  let j = app.indexOf('{', i), d = 0;
  for (; j < app.length; j++) { if (app[j] === '{') d++; else if (app[j] === '}' && --d === 0) break; }
  return app.slice(i, j + 1);
};
const line = (s, re) => (s.match(re) || fail(`${re} が見つからない`))[0];
const NOW = new Date(2027, 0, 20, 10, 0).getTime();
const clockAt = (ms) => class extends Date { constructor(...a) { a.length ? super(...a) : super(ms); } static now() { return ms; } };

let seed = 7; const rnd = (n) => { let t = (seed = (seed + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % n; };
function records(now) {   // 手元とクラウドの仮の記録。段階・前回の日付・正誤・読んだページをばらつかせる
  const ymd = (ms) => { const d = new Date(ms - 3 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const local = {}, cloud = {delta_sheet: {}}, marks = {};
  I.books.forEach((b, i) => {
    if (i === 2) return;   // 記録の無い冊
    const mk = () => {
      const o = {p: {}, read: {}, n: rnd(30), t: rnd(2000), day: rnd(4) ? ymd(now) : ymd(now - 864e5)};
      for (const [id] of b.q) if (rnd(3)) o.p[id] = {b: 1 + rnd(4), at: new Date(now - rnd(12 * 24) * 3600e3).toISOString(), h: ['1', '0', '11', '011', '10'][rnd(5)]};
      o.log = {}; for (let d = 0; d < 9; d++) if (rnd(3)) o.log[ymd(now - 864e5 * d)] = rnd(4000);
      if (o.day === ymd(now)) o.log[o.day] = o.t; else delete o.log[ymd(now)];   // 今日の分は、今日開いた記録にだけある
      if (!rnd(4)) o.n = 0;
      if (i !== 4 && !b.kw) { o.read[ymd(now - 864e5 * (1 + rnd(3)))] = {p: 1 + rnd(b.end + 20), at: now - rnd(1e8)}; o.read[ymd(now - 864e5 * 5)] = {p: rnd(2) * rnd(b.end), at: now - rnd(1e8)}; }
      return o;
    };
    local[b.key] = JSON.stringify(mk()); cloud[b.field] = mk();
  });
  local.range_01 = '[1,2]';
  for (const s of I.sheets) if (rnd(2)) { marks[s.k] = {}; const c = {}; for (const k of [...s.keys, '消えた語#1']) { if (rnd(2)) marks[s.k][k] = [['1', '01', '0', ''][rnd(4)], now - rnd(1e9)]; if (rnd(2)) c[k] = [['1', '0'][rnd(2)], now - rnd(1e9)]; } cloud.delta_sheet[s.k] = JSON.stringify(c); }
  local.sheetMarks = JSON.stringify(marks);
  const secs = () => { const o = {}; for (let d = 0; d < 9; d++) if (rnd(3)) o[ymd(now - 864e5 * d)] = rnd(4000); return o; };
  local.sheetDevice = 'd1'; local.sheetLog = JSON.stringify(secs()); cloud.delta_sheet_log = {d1: secs(), d2: secs(), d3: secs()};
  const days = {}; for (let d = 0; d < 8; d++) if (d !== 3) days[ymd(now - 864e5 * d)] = d === 2 ? 0 : 10 + rnd(100);
  cloud.studyplus = {at: now - 36e5, days};
  return {local, cloud};
}
let n = 0;
const same = (what, a, b) => { n++; if (a !== b) fail(`${what}：画面 ${a} ／ トップページ ${b}`); };
for (const [f, t] of [['home.html', home], ['sheets.html', sheet]]) for (const [, c] of t.matchAll(/<script>([\s\S]*?)<\/script>/g)) try { new vm.Script(c); } catch (e) { fail(`${f} のスクリプトが動かない：${e.message}`); }
const CALC = home.slice(home.indexOf('/*CALC'), home.indexOf('/*/CALC*/'));
for (const now of [NOW, NOW - 8 * 3600e3]) for (const off of [null, 'type_off_ox']) {   // 昼と、3:00 より前
  const {local, cloud} = records(now); if (off) local[off] = '1';
  const base = () => ({localStorage: {getItem: (k) => local[k] ?? null}, Date: clockAt(now), structuredClone});
  const H = vm.createContext({...base(), I, cloud});
  vm.runInContext(`${CALC};var R={};I.books.forEach(b=>R[b.no]=recOf(b,cloud));var M=marksOf(cloud),W=week(R,cloud);`, H);
  const days = vm.runInContext('W.map(w=>w.d)', H), drill = Object.fromEntries(days.map((d) => [d, 0]));
  if (!vm.runInContext('W[6].a&&W[6].b&&W[6].sp&&W.some(w=>w.sp===null)&&W.some(w=>w.sp===0)&&I.books.some(b=>R[b.no].n)', H)) fail('仮の記録が偏っていて、今日の値が 0 になっている');
  for (const b of I.books) {
    const q = JSON.parse(readFileSync(`data/q${b.no}.json`, 'utf8')).q.map((x) => ({...x, _b: b.no}));
    const D = vm.createContext({...base(), Q: q, no: b.no, remoteAll: cloud, books: I.books});
    vm.runInContext(['dayD', 'ymd', 'today', 'readMax', 'readEnd', 'stR', 'pb', 'stOf', 'rec', 'box', 'hist', 'daysSince', 'due', 'QS', 'QA', 'QR', 'QD', 'typeOn', 'inRange', 'bookAnswered', 'waitPerfect', 'dueList', 'todayAll', 'loadS', 'normS', 'mergeRemote', 'rollDay1', 'pruneLog', 'nP'].map(fn).join('\n')
      + line(app, /const DAY_SHIFT_H=.*/) + '\n' + line(app, /const PERFECT_GAP=\d+;/) + line(app, /const IV=\[[\d,]+\];/) + line(app, /const LOG_KEEP_DAYS=\d+;/)
      + `function fixTodayN1(){}
        var ALL=false,remoteDiag,IDB={},BOOKS=books,answeredBook={},SB={},XR={},BOOK=books.find(b=>b.no===no);
        for(const b of books){const s=normS(loadS(b.key));if(typeof s.t!=='number')s.t=0;rollDay1(s);mergeRemote(s,remoteAll[b.field]||{});if(b.no===no)SB[no]=s;else XR[b.no]={p:s.p,read:s.read}}
        var S=SB[no],RANGE=new Set(JSON.parse(localStorage.getItem('range_'+no)||'[]'));`, D);
    const d = (c) => vm.runInContext(c, D), h = (c) => vm.runInContext(c, H);
    same(`${b.mark}の復習の数`, d('dueList().length'), h(`dueCount(I.books.find(b=>b.no==='${b.no}'),R)`));
    same('今日の問題数', d('todayAll().n'), h('I.books.reduce((a,b)=>a+R[b.no].n,0)'));
    same('今日のドリルの時間', d('todayAll().t'), h('I.books.reduce((a,b)=>a+R[b.no].t,0)'));
    for (const t of days) { const v = d(`S.log['${t}']||0`); drill[t] += v; if (t !== days[6]) same(`${b.mark}の ${t} の時間`, v, h(`R['${b.no}'].log['${t}']||0`)); }
    if (!b.kw) {
      same(`${b.mark}の読んだページ`, d('readMax(no)'), h(`readMax(R['${b.no}'])`));
      same(`${b.mark}の読了`, d('readEnd(no)'), h(`readMax(R['${b.no}'])>0&&readMax(R['${b.no}'])>=${b.end}`));
    }
  }
  const T = vm.createContext({...base(), cloud, KEYS: Object.fromEntries(I.sheets.map((s) => [s.k, s.keys]))});
  vm.runInContext(sheet.slice(sheet.indexOf("const MKEY='sheetMarks'"), sheet.indexOf('const namer=')) + line(sheet, /const tally=.*/)
    + ';mkLoad();for(const t in cloud.delta_sheet)mkMerge({[t]:JSON.parse(cloud.delta_sheet[t])});', T);
  const L = vm.createContext({...base(), cloud, days});
  vm.runInContext(line(sheet, /const logMax=.*/) + line(sheet, /const dayOf=.*/) + `var T={id:'d1',mine:JSON.parse(localStorage.getItem('sheetLog')),others:{}},Y={},lg={...cloud.delta_sheet_log};` + line(sheet, /Y\.log=lg\[T\.id\].*?logMax\(T\.mine,Y\.log\);/), L);
  days.forEach((t, i) => {
    const sec = vm.runInContext(`(T.mine['${t}']||0)+Object.values(T.others).reduce((a,o)=>a+(o['${t}']||0),0)`, L), sp = cloud.studyplus.days[t] ?? null;
    same(`${t} の sheet の時間`, sec, vm.runInContext(`sheetSec(cloud,'${t}')`, H));
    same(`${t} の棒`, [Math.floor(drill[t] / 60), Math.floor(sec / 60), sp, Math.floor(drill[t] / 60) + Math.floor(sec / 60) + (sp || 0)].join('/'), vm.runInContext(`(w=>[w.a,w.b,w.sp===null?'':w.sp,w.all].join('/'))(W[${i}])`, H));
  });
  for (const s of I.sheets) same(`シート「${s.n}」の成績`, vm.runInContext(`(c=>c.ok+'/'+c.ng+'/'+c.n)(tally('${s.k}'))`, T), vm.runInContext(`(c=>c.ok+'/'+c.ng+'/'+c.n)(sheetStat(I.sheets.find(s=>s.k==='${s.k}'),M))`, H));
}
//  3. 「昨日の×」「今日の1枚」「今日学習した範囲」の選び方。○×は sheet 本体の mark で付け、時刻を進めて確かめる
{
  let now = 0, M0, read; const store = {}, W = (d, h, m = 0) => { now = new Date(2027, 0, d, h, m).getTime(); };
  class Clock extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }
  const env = {localStorage: {getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }}, Date: Clock};
  const mk = sheet.slice(sheet.indexOf('const mark=(b,v)=>'), sheet.indexOf('const marked='));
  const T = vm.createContext({...env, KEYS: {}, S: {t: ''}, drawMk() {}});
  vm.runInContext(sheet.slice(sheet.indexOf("const MKEY='sheetMarks'"), sheet.indexOf('const namer=')) + line(sheet, /const dayOf=.*/) + mk
    + ';const put=(t,k,v)=>{S.t=t;mark({dataset:{k,base:mkHist(t,k)},classList:{remove(){},add(){}},setAttribute(){}},v)};', T);
  const H = vm.createContext({...env, I}); vm.runInContext(CALC, H);
  const sh = (k) => I.sheets.find((x) => x.k === k);
  const put = (k, v, pick = () => true) => { sh(k).keys.filter((_, i) => pick(i)).forEach((key) => vm.runInContext(`put(${JSON.stringify(k)},${JSON.stringify(key)},'${v}')`, T)); vm.runInContext('mkSave()', T); };
  const reset = () => { vm.runInContext('M.d={}', T); delete store.sheetMarks; read = {}; };
  const page = (no, d, p) => { (read[no] ||= {})[`2027-01-${String(d).padStart(2, '0')}`] = {p, at: now}; };
  const plan = () => { for (const b of I.books) store[b.key] = JSON.stringify({p: {}, read: read[b.no] || {}}); vm.runInContext('var R={};I.books.forEach(b=>R[b.no]=recOf(b,null));var P=plan(R,marksOf(null));', H); return vm.runInContext('P', H); };
  const ng = () => plan().ng.map((x) => x.s.k + x.n).join(), one = () => { const o = plan().one; return o ? o.s.k + (o.done ? '済み' : '') : 'なし'; }, range = () => plan().range.map((x) => x.s.k + (x.done ? '済み' : '')).join();
  const is = (what, got, want) => { n++; if (got !== want) fail(`${what}：出た ${got || 'なし'} ／ 正しくは ${want || 'なし'}`); };

  // 昨日の×：3:00 の前後
  reset(); W(20, 2, 50); put('l_kaiko', '0', (i) => i < 3); is('×を付けた日のうち', ng(), '');
  W(20, 3, 10); is('3:00 を過ぎた×', ng(), 'l_kaiko3'); put('l_heikin', '0', (i) => i < 2); is('3:00 の後に付けた×は、その日は出ない', ng(), 'l_kaiko3');
  put('l_kaiko', '1', (i) => i === 0); is('翌日に○にした', ng(), 'l_kaiko2'); put('l_kaiko', '0', (i) => i === 1); is('翌日にまた×', ng(), 'l_kaiko1');
  W(21, 2, 59); is('次の日の 3:00 の前', ng(), 'l_kaiko1'); W(21, 3, 0); is('次の日の 3:00', ng(), 'l_heikin2,l_kaiko1');
  W(22, 12); is('おとといの×', ng(), '');
  // 今日の1枚：古い順。ほかの欄で解いても替わらず、全部解いたら済みで、次へ進まない
  reset(); is('記録が無い', one(), 'なし');
  W(10, 12); put('l_kaiko', '1'); W(11, 12); put('o_jikou', '1'); W(12, 12); put('tokubetsu', '1'); W(13, 12); put('l_heikin', '0');
  W(20, 12); is('最後に解いた日が古い', one(), 'l_kaiko'); put('l_kaiko', '0', (i) => i < 4); is('一部だけ解いた', one(), 'l_kaiko'); put('o_jikou', '1'); is('ほかのシートを解いた', one(), 'l_kaiko');
  put('l_kaiko', '1'); is('全部解いた', one(), 'l_kaiko済み'); W(21, 2, 50); is('3:00 の前は替わらない', one(), 'l_kaiko済み');
  W(21, 3, 10); is('次の日', one(), 'tokubetsu'); put('tokubetsu', '1'); W(22, 12); is('その次の日', one(), 'l_heikin');
  put('l_heikin', '1'); W(23, 12); is('一回りした後', one(), 'o_jikou');
  // 読み終えたのに解いていないシートが先。今日読んだ分では替わらない。横断・⑧⑨は、解いていなければ出ない
  page('01', 22, 76); is('読み終えた範囲でまだ解いていない', one(), 'l_keiyaku'); page('01', 23, 143); is('今日読んだ分', one(), 'l_keiyaku');
  put('l_keiyaku', '1'); is('まだだったシートを解いた', one(), 'l_keiyaku済み'); W(24, 12); is('次の日は、きのう読んだ分から', one(), 'l_chingin');
  reset(); W(20, 12); page('01', 19, 50); is('読み終える前のシート', one(), 'なし');
  page('01', 19, 60); put('l_keiyaku', '1'); W(21, 12); put('l_kaiko', '1', (i) => i === 0); W(25, 12); is('読み終えた節だけ', one(), 'l_keiyaku');
  reset(); W(20, 12); page('01', 19, 45); const k0 = []; sh('l_keiyaku').sec.reduce((i, c) => { const e = Math.max(...c.slice(1).map((x) => x[1])); for (let j = 0; j < c[0]; j++) if (e <= 45) k0.push(i + j); return i + c[0]; }, 0);
  if (!k0.length || k0.length === sh('l_keiyaku').keys.length) fail('読みかけのシートの試しになっていない');
  put('l_keiyaku', '1', (i) => i === k0[0]); W(22, 12); is('読みかけのシート', one(), 'l_keiyaku'); put('l_keiyaku', '1', (i) => k0.includes(i)); is('読み終えた節を全部解いた', one(), 'l_keiyaku済み');
  // 今日学習した範囲
  reset(); W(20, 12); is('今日の記録が無い', `${plan().read}/${range()}`, 'false/'); page('01', 19, 76); is('きのうの記録だけ', `${plan().read}/${range()}`, 'false/');
  const hit = (b, f, t) => I.sheets.filter((x) => x.b === b && x.sec.some((c) => c.slice(1).some(([p, q]) => q >= f && p <= t))).map((x) => x.k).join();
  page('01', 20, 88); is('今日読んだ範囲', range(), hit('01', 77, 88)); if (!range().includes('l_chingin') || range().includes('l_heikin')) fail(`今日読んだ範囲が違う：${range()}`);
  page('06', 19, 150); page('06', 20, 172); is('2つの冊を読んだ', range(), [hit('01', 77, 88), hit('06', 151, 172)].join());
  put('l_chingin', '1'); is('今日解いた', range().includes('l_chingin済み'), true);
  page('02', 19, 60); page('02', 20, 60); is('進んでいない冊', plan().range.some((x) => x.s.b === '02'), false);
  W(21, 2, 50); is('3:00 の前', range().includes('l_chingin済み'), true); W(21, 3, 10); is('3:00 を過ぎた', `${plan().read}/${range()}`, 'false/');
  // 前の日の状態を持たない古い記録（1回だけ・何回か）
  reset(); W(20, 12); store.sheetMarks = JSON.stringify({l_kaiko: {[sh('l_kaiko').keys[0]]: ['11', now]}, l_heikin: {[sh('l_heikin').keys[0]]: ['1', now - 864e5]}}); is('前の形の記録', one(), 'l_heikin');
}
console.log(`PASS home: 索引は今の中身と一致。仮の記録で ${n}個の数がドリル・sheet の画面と同じ（シートの3つの欄の選び方を含む）`);
