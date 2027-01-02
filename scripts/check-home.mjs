// npm test から呼ばれる。トップページ（home.html）の数が、ドリルと sheet の画面の数と食い違わないことを確かめる。
//  1. 索引 data/home.json が、本体・問題・シートの今の中身と一致する
//  2. 仮の記録を作り、ドリル本体の関数（今日の数・7日間の時間・読んだページ）と sheet の関数（正答・誤答・7日間の時間）に通した値と、トップページの値が同じ
import {existsSync, readFileSync} from 'node:fs';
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
const QB = Object.fromEntries(I.books.map((b) => [b.no, existsSync(`data/q${b.no}.json`) ? JSON.parse(readFileSync(`data/q${b.no}.json`, 'utf8')).q : []]));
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
      for (const {id} of QB[b.no]) if (rnd(3)) o.p[id] = {b: 1 + rnd(4), at: new Date(now - rnd(12 * 24) * 3600e3).toISOString(), h: ['1', '0', '11', '011', '10'][rnd(5)]};
      o.log = {}; for (let d = 0; d < 9; d++) if (rnd(3)) o.log[ymd(now - 864e5 * d)] = rnd(4000);
      if (o.day === ymd(now)) o.log[o.day] = o.t; else delete o.log[ymd(now)];   // 今日の分は、今日開いた記録にだけある
      if (!rnd(4)) o.n = 0;
      if (i !== 4 && !b.kw) { o.read[ymd(now - 864e5 * (1 + rnd(3)))] = {p: 1 + rnd(b.end + 20), at: now - rnd(1e8)}; o.read[ymd(now - 864e5 * 5)] = {p: rnd(2) * rnd(b.end), at: now - rnd(1e8)}; }
      return o;
    };
    local[b.key] = JSON.stringify(mk()); cloud[b.field] = mk();
  });
  local.range_01 = '[1,2]'; local.dd_read_v1 = JSON.stringify({'01': {[ymd(now)]: {p: 99, at: now}, [ymd(now - 864e5 * 5)]: {p: 0, at: 1}}, '05': {[ymd(now)]: {p: 12, at: now}}});   // トップページで入れた分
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
// 3画面の色をそろえる（2027-01-02）。home の :root にある名前を drill・sheet でも使うときは、同じ値にする
const tokens = (t) => Object.fromEntries([...t.slice(t.indexOf(':root{'), t.indexOf('</style>')).split('}')[0].matchAll(/--(\w+):((?:light-dark\([^)]*\)|[^;}])+)/g)].map((m) => [m[1], m[2].trim()]));
{ const base = tokens(home), two = { 'drill': tokens(app), 'sheet': tokens(sheet) };
  for (const [n, k] of Object.entries(two)) for (const c in k) if (c in base && base[c] !== k[c]) fail(`色 --${c} が、home は ${base[c]}、${n} は ${k[c]}`);
  for (const c in two.drill) if (c in two.sheet && two.sheet[c] !== two.drill[c]) fail(`色 --${c} が、drill は ${two.drill[c]}、sheet は ${two.sheet[c]}`); }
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
    const q = QB[b.no].map((x) => ({...x, _b: b.no}));
    const D = vm.createContext({...base(), Q: q, no: b.no, remoteAll: cloud, books: I.books});
    vm.runInContext(['dayD', 'ymd', 'today', 'readMax', 'readEnd', 'stR', 'pb', 'stOf', 'rec', 'box', 'hist', 'daysSince', 'due', 'QS', 'QA', 'QR', 'QD', 'typeOn', 'inRange', 'bookAnswered', 'waitPerfect', 'dueList', 'todayAll', 'loadS', 'normS', 'mergeRemote', 'rollDay1', 'pruneLog', 'nP', 'adoptRead'].map(fn).join('\n')
      + line(app, /const DAY_SHIFT_H=.*/) + '\n' + line(app, /const PERFECT_GAP=\d+;/) + line(app, /const IV=\[[\d,]+\];/) + line(app, /const LOG_KEEP_DAYS=\d+;/)
      + `function fixTodayN1(){}
        var ALL=false,remoteDiag,IDB={},BOOKS=books,answeredBook={},SB={},XR={},BOOK=books.find(b=>b.no===no);
        for(const b of books){const s=normS(loadS(b.key));if(typeof s.t!=='number')s.t=0;rollDay1(s);mergeRemote(s,remoteAll[b.field]||{});if(b.no===no)SB[no]=s;else XR[b.no]={p:s.p,read:s.read}}
        adoptRead();
        var S=SB[no],RANGE=new Set(JSON.parse(localStorage.getItem('range_'+no)||'[]'));`, D);
    const d = (c) => vm.runInContext(c, D), h = (c) => vm.runInContext(c, H);
    same('今日の問題数', d('todayAll().n'), h('I.books.reduce((a,b)=>a+R[b.no].n,0)'));
    same('今日のドリルの時間', d('todayAll().t'), h('I.books.reduce((a,b)=>a+R[b.no].t,0)'));
    for (const t of days) { const v = d(`S.log['${t}']||0`); drill[t] += v; if (t !== days[6]) same(`${b.mark}の ${t} の時間`, v, h(`R['${b.no}'].log['${t}']||0`)); }
    if (!b.kw) {
      same(`${b.mark}の読んだページ`, d('readMax(no)'), h(`readMax(R['${b.no}'])`));
      if (QB[b.no].length) same(`${b.mark}の読了`, d('readEnd(no)'), h(`readMax(R['${b.no}'])>0&&readMax(R['${b.no}'])>=${b.end}`));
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
  for (const s of I.sheets) same(`シート「${s.n}」の成績`, vm.runInContext(`(c=>c.ok+'/'+c.ng+'/'+c.n)(tally('${s.k}'))`, T), vm.runInContext(`(s=>{const e=s.keys.map(k=>((M[s.k]||{})[k]||[''])[0].slice(-1));return e.filter(x=>x==='1').length+'/'+e.filter(x=>x==='0').length+'/'+e.length})(I.sheets.find(s=>s.k==='${s.k}'))`, H));
}
//  3. 「昨日の×」「今日の sheet」「今日学習した範囲」の選び方と、今日やることの4つの行。○×は sheet 本体の mark で付け、時刻を進めて確かめる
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
  const ng = () => plan().ng.map((x) => x.s.k + x.left + '/' + x.keys.length).join(), two = () => plan().two.map((x) => x.s.k + (x.left ? '' : '済み')).join(), range = () => plan().range.map((x) => x.s.k + (x.left ? '' : '済み')).join();
  const E = (no) => I.books.find((b) => b.no === no).end, end = (...b) => b.forEach((no) => page(no, 1, E(no)));
  const list = (b) => I.sheets.filter((x) => x.b === b).map((x) => x.k), S7 = list('07'), S6 = list('06');
  const full = (k, bad = 0) => { put(k, '1', (i) => i >= bad); if (bad) put(k, '0', (i) => i < bad); };   // 全部に○×を付ける。始めの bad 個は×
  const is = (what, got, want) => { n++; if (got !== want) fail(`${what}：出た ${got || 'なし'} ／ 正しくは ${want || 'なし'}`); };

  // 今日の sheet：冊の順・一覧の順に2枚。今日済ませたものを先に数え、3:00 に次へ進む
  const ORDER = vm.runInContext('ORDER', H); is('順に無い冊', I.sheets.filter((x) => !ORDER.includes(x.mark)).map((x) => x.k).join(), '');
  is('冊の順', ORDER.slice(0, 8).join(), '⑦,⑥,⑤,④,③,②,①,横断');
  reset(); W(1, 12); is('記録が無い', two(), ''); end('06', '07'); is('ページを入れた日は、まだ対象にならない', two(), '');
  W(2, 12); is('⑦の頭から2枚', two(), `${S7[0]},${S7[1]}`); full(S7[0], 3); is('1枚済んだ', two(), `${S7[0]}済み,${S7[1]}`); put(S7[4], '1', (i) => i > 0); is('ほかのシートを途中まで解いても替わらない', two(), `${S7[0]}済み,${S7[1]}`); full(S7[4]); is('先のシートを済ませたら、それも1枚に数える', two(), `${S7[0]}済み,${S7[4]}済み`);
  W(3, 2, 59); is('3:00 の前', two(), `${S7[0]}済み,${S7[4]}済み`); W(3, 3, 0); is('1枚だけ済んだ翌日：残りが先頭', two(), `${S7[1]},${S7[2]}`);
  put(S7[1], '0', (i) => i < 2); put(S7[1], '1', (i) => i > 1 && i < 5); is('途中まで', two(), `${S7[1]},${S7[2]}`); W(4, 12); is('途中までの翌日', two(), `${S7[1]},${S7[2]}`);
  { const k = sh(S7[1]).keys; is('翌日は、まだの空欄と×だけ', plan().two[0].keys.join(), [...k.slice(0, 2), ...k.slice(5)].join()); }
  put(S7[1], '1', (i) => i < 2 || i > 4); is('残りを解けば済み', two(), `${S7[1]}済み,${S7[2]}`); full(S7[2], 4);
  W(5, 12); is('×が残っても次へ進む。先に解いた5枚目は飛ばす', two(), `${S7[3]},${S7[5]}`);
  S7.slice(3, -1).forEach((k) => full(k)); W(6, 12); is('⑦の残り1枚の日は⑥の1枚目と2枚', two(), `${S7.at(-1)},${S6[0]}`); full(S7.at(-1)); W(7, 12); is('⑥へ移る', two(), `${S6[0]},${S6[1]}`);
  // 同じ日に、シートが前に足されたり並べ替えられたりしても、済ませた枚数は減らない。足された分は翌日の1枚目
  {
    const at = I.sheets.findIndex((x) => x.k === S7[0]), cut = (i) => I.sheets.splice(i, 1)[0], add = (x) => I.sheets.splice(at, 0, x);
    const day = () => { reset(); W(1, 12); end('07'); W(2, 12); return cut(at); };
    let x = day(); is('足す前', two(), `${S7[1]},${S7[2]}`); full(S7[1], 2); full(S7[2]); is('2枚済んだ', two(), `${S7[1]}済み,${S7[2]}済み`);
    add(x); is('2枚済んだ後に足された', two(), `${S7[1]}済み,${S7[2]}済み`); W(3, 2, 59); is('足された日の 3:00 の前', two(), `${S7[1]}済み,${S7[2]}済み`);
    W(3, 3, 0); is('翌日は足されたシートが1枚目', `${two()} ${ng()}`, `${S7[0]},${S7[3]} ${S7[1]}2/2`);
    x = day(); full(S7[1]); add(x); is('1枚済んだ後に足された', two(), `${S7[1]}済み,${S7[0]}`); full(S7[0]); is('足されたシートも済んだ', two(), `${S7[1]}済み,${S7[0]}済み`.split(',').sort((a, b) => S7.indexOf(a.slice(0, -2)) - S7.indexOf(b.slice(0, -2))).join());
    x = day(); put(S7[1], '1', (i) => i < 2); add(x); is('途中のシートは並びの順', two(), `${S7[0]},${S7[1]}`);
    x = day(); add(x); full(S7[0]); full(S7[1]); add(cut(at + 2)); is('並べ替えられた', two(), `${S7[0]}済み,${S7[1]}済み`); I.sheets.splice(at + 2, 0, cut(at));
    is('並びを戻した', list('07').join(), S7.join());
  }
  // 一回りの始まり：START より前に解いた分は済みに数えない
  reset(); W(0, 12); end('07'); S7.forEach((k) => full(k, 2)); W(1, 2, 59); full(S7[0]); W(1, 12); is('12/31 までに解いた⑦も頭から', two(), `${S7[0]},${S7[1]}`); is('START より前の×は持ち越さない', ng(), '');
  { const k = sh(S7[1]).keys.length; is('START より前の○も解き直す', plan().two[1].keys.length, k); } full(S7[0], 1); W(2, 12); is('START の日に解いた分は済み', two(), `${S7[1]},${S7[2]}`); is('START の日の×は持ち越す', ng(), `${S7[0]}1/1`);
  // 持ち越しの×：○になるまで毎日出る。今日の分母は減らない
  reset(); W(1, 12); end('07'); W(5, 2, 50); full('l_kaiko', 3); is('×を付けた日のうち', ng(), ''); W(5, 3, 0); is('3:00 を過ぎた×', ng(), 'l_kaiko3/3');
  full('l_heikin', 2); is('3:00 の後に付けた×は、その日は出ない', ng(), 'l_kaiko3/3'); W(7, 12); is('×のまま2日休んだ', ng(), 'l_kaiko3/3,l_heikin2/2');
  put('l_kaiko', '1', (i) => i === 0); is('今日○にした', ng(), 'l_kaiko2/3,l_heikin2/2'); put('l_kaiko', '0', (i) => i === 1); is('今日また×', ng(), 'l_heikin2/2,l_kaiko1/3'); put('l_kaiko', '1', (i) => i === 1); put('l_kaiko', '0', (i) => i === 1); is('付け直し', ng(), 'l_heikin2/2,l_kaiko1/3');
  W(8, 2, 59); is('次の日の 3:00 の前', ng(), 'l_heikin2/2,l_kaiko1/3'); W(8, 3, 0); is('次の日：○は消え、×はまた出る', ng(), 'l_kaiko2/2,l_heikin2/2');
  put('l_kaiko', '0', (i) => i === 2); put('l_kaiko', '1', (i) => i === 2); W(9, 12); is('同じ日に×から○', ng(), 'l_heikin2/2,l_kaiko1/1'); put('l_kaiko', '1', (i) => i === 1); put('l_kaiko', '0', (i) => i === 1); W(10, 12); is('同じ日に○から×', ng(), 'l_heikin2/2,l_kaiko1/1');
  // 2枚に入った空欄は、持ち越しにも範囲にも出さない
  reset(); W(1, 12); page('07', 1, E('07')); page('01', 1, 76); W(5, 12); put(S7[0], '0', (i) => i < 3); W(6, 12); is('2枚に入ったシートの持ち越し', `${two()} ${ng()}`, `${S7[0]},${S7[1]} `); put(S7[0], '1', (i) => i < 3); is('解いても④には出ない', ng(), '');
  reset(); W(0, 12); full('rourei'); W(1, 12); S7.slice(0, S7.indexOf('rourei')).forEach((k) => full(k)); page('07', 1, 70); W(5, 12); page('07', 5, 140); is('2枚と範囲の重なり：2枚だけに出す', `${two().split(',')[0]} ${plan().range.some((x) => x.s.k === 'rourei')}`, 'rourei false'); is('範囲のほかのシートは出る', plan().range.length > 0, true);
  reset(); W(1, 12); page('01', 1, 88); W(5, 12); { const a = plan().two.map((x) => x.s.k); page('01', 5, 108); const P = plan(); is('ページを入れても2枚は替わらない', P.two.map((x) => x.s.k).join(), a.join()); }
  // ①の後は横断、⑧。全部済んだら古い順。1枚だけ残った日も、古いシートを足して2枚にする
  const done7 = () => { reset(); W(1, 12); end('01', '02', '03', '04', '05', '06', '07'); ['01', '02', '03', '04', '05', '06', '07'].forEach((b, i) => { W(2 + i, 12); list(b).forEach((k) => full(k)); }); };
  const o = list(''); done7(); W(9, 12); is('①の後は横断', two(), `${o[0]},${o[1]}`); o.slice(0, -1).forEach((k) => full(k)); put('tokubetsu', '1', (i) => i === 0); W(10, 12); is('横断の後に⑧', two(), `${o.at(-1)},tokubetsu`);
  full(o.at(-1)); W(11, 12); is('残りが1枚なら古いシートを足す', two(), 'tokubetsu,l_keiyaku'); full('tokubetsu'); W(12, 12); is('全部済んだ後は古い順', two(), 'l_keiyaku,l_kaiko');
  full('l_keiyaku', 1); is('回して解いた', two(), 'l_keiyaku済み,l_kaiko'); W(13, 12); is('次の日', `${two()} ${ng()}`, `l_kaiko,${list('01')[2]} l_keiyaku1/1`);
  // 読み終えた節だけを出す。済んだシートに空欄が増えたら、増えた分だけを出す
  reset(); W(20, 12); page('01', 19, 50); is('読み終える前のシートは出ない', plan().two.some((x) => x.s.b === '01'), false);
  const k0 = []; sh('l_keiyaku').sec.reduce((i, c) => { const e = Math.max(...c.slice(1).map((x) => x[1])); for (let j = 0; j < c[0]; j++) if (e <= 45) k0.push(i + j); return i + c[0]; }, 0);
  if (!k0.length || k0.length === sh('l_keiyaku').keys.length) fail('読みかけのシートの試しになっていない');
  reset(); W(20, 12); page('01', 19, 45); put('l_keiyaku', '1', (i) => i === k0[0]); W(22, 12); is('読みかけのシート', plan().two[0].keys.length, k0.length - 1); put('l_keiyaku', '1', (i) => k0.includes(i)); is('読み終えた節を全部解いた', two().split(',')[0], 'l_keiyaku済み');
  page('01', 22, 60); W(23, 12); is('増えた空欄だけ', `${plan().two[0].s.k}${plan().two[0].keys.length}`, `l_keiyaku${sh('l_keiyaku').keys.length - k0.length}`);
  // 今日学習した範囲
  reset(); W(20, 12); is('今日の記録が無い', `${plan().read}/${range()}`, 'false/'); page('01', 19, 76); is('きのうの記録だけ', `${plan().read}/${range()}`, 'false/');
  const hit = (b, f, t) => I.sheets.filter((x) => x.b === b && x.sec.some((c) => c.slice(1).some(([p, q]) => q >= f && p <= t))).map((x) => x.k).join();
  page('01', 20, 88); is('今日読んだ範囲', range(), hit('01', 77, 88)); if (!range().includes('l_chingin') || range().includes('l_heikin')) fail(`今日読んだ範囲が違う：${range()}`);
  page('06', 19, 150); page('06', 20, 172); is('2つの冊を読んだ', range(), [hit('01', 77, 88), hit('06', 151, 172)].join());
  put('l_chingin', '1'); is('今日解いた', range().includes('l_chingin済み'), true);
  page('02', 19, 60); page('02', 20, 60); is('進んでいない冊', plan().range.some((x) => x.s.b === '02'), false);
  W(21, 2, 50); is('3:00 の前', range().includes('l_chingin済み'), true); W(21, 3, 10); is('3:00 を過ぎた', `${plan().read}/${range()}`, 'false/');
  // 1日に2回ページを入れても、今日学習した範囲の空欄は減らない（全シート・冊の始めから終わりまで）
  const cover = (k) => new Set((plan().range.find((x) => x.s.k === k) || {keys: []}).keys);
  for (const [k, no, m, t1, t2] of [['l_nenkyu', '01', 171, 176, 178], ['rourei', '07', 70, 92, 110], ['h_shobyo', '06', 116, 155, 156], ['l_kaiko', '01', 76, 78, 88]]) {
    reset(); W(20, 12); page(no, 19, m); page(no, 20, t1); const a = cover(k); page(no, 20, t2); const b = cover(k);
    is(`${k} の範囲（p.${t1} の後に p.${t2}）`, [...a].filter((x) => !b.has(x)).join(), '');
  }

  // ---- 今日やることの4つの行 ----
  let G = null;   // 運用表の今日の範囲
  const todo = () => { plan(); H.G = G; vm.runInContext('var D=todo(R,marksOf(null),G);', H); return vm.runInContext('D', H); };
  const show = (r) => `${r.v || (r.goal == null ? r.now : `${r.now}/${r.goal}`)}${r.done ? '完' : ''}`;
  const row = (i) => todo().rows[i - 1];
  const g = (...a) => { G = []; for (let i = 0; i < a.length; i += 2) G.push({mark: a[i], p: a[i + 1]}); }, T3 = () => show(row(3));
  // テキスト。計画がまだ無い日：目標は出さず、今日のページ − 前の日までの最大ページ。冊をまたぐ分も足す。1ページでも読めば終わり
  reset(); W(20, 12); page('07', 18, 120); page('07', 19, 110); is('今日はまだ', T3() + row(3).s, '0⑦国年法　p.121 から');
  page('07', 20, 121); is('1ページ', T3(), '1完'); page('07', 20, 132); is('読んだ', T3() + row(3).s, '12完⑦国年法　p.133 から'); page('06', 19, 200); page('06', 20, 207); is('2つの冊', T3(), '19完');
  page('07', 20, 0); is('取り消した', T3(), '7完'); page('06', 20, 190); is('前より手前のページ', T3(), '0');
  W(21, 2, 50); page('07', 20, 140); is('3:00 の前', T3(), '20完'); W(21, 3, 0); is('3:00', T3(), '0');
  reset(); W(20, 12); page('07', 17, 50); page('06', 19, 90); is('最後に記録した冊を読んでいる', row(3).s, '⑥健保法　p.91 から'); page('07', 20, 52); is('今日は別の冊を読んだ', row(3).s, '⑦国年法　p.53 から');
  reset(); W(20, 12); page('05', 19, E('05') - 6); page('05', 20, E('05')); is('冊を読み終えた', T3() + row(3).s, '6完⑥健保法　p.1 から'); W(21, 12); is('次の日は次の冊から', T3() + row(3).s, '0⑥健保法　p.1 から');
  const L = I.books.filter((b) => !b.kw), Z = L[L.length - 1], z = Z.mark + Z.ab;
  L.slice(1).forEach((b, i) => { reset(); W(20, 12); page(L[i].no, 19, L[i].end); is(`${L[i].mark}の次の冊`, T3() + row(3).s, `0${b.mark}${b.ab}　p.1 から`); });   // 問題がまだ無い冊も抜かさない
  reset(); W(20, 12); page(Z.no, 19, Z.end - 6); page(Z.no, 20, Z.end); is('最後まで読んだ', T3() + row(3).s, `6完${z}　読了`);
  W(21, 12); is('読む冊が無い日', T3(), 'なし完'); is('読む冊が無い日は、ページを待たない', show(row(4)), 'なし完');
  // 範囲のある日：そのページまで読めば終わり。平日も休日も同じ
  reset(); page('07', 1, 248); for (const d of [20, 23, 24, 11]) { W(d, 12); g('⑦', E('07')); is(`1/${d} の目標`, T3(), `0/${E('07') - 248}`); }
  W(20, 12); page('07', 20, 260); is('途中まで', T3(), `12/${E('07') - 248}`); page('07', 20, E('07') - 1); is('1ページ手前', T3(), `${E('07') - 249}/${E('07') - 248}`);
  page('07', 20, E('07')); is('冊の終わりまでの29ページ', `${row(3).now} ${row(3).done}`, '29 true'); is('次の冊から', row(3).s, '⑧厚年法　p.1 から');
  reset(); W(20, 12); page('08', 19, 90); g('⑧', 97); is('7ページの範囲', T3(), '0/7'); page('08', 20, 96); is('6ページ', T3(), '6/7'); page('08', 20, 97); is('7ページ', `${row(3).now}${row(3).done}`, '7true'); page('08', 20, 105); is('先まで読んだ', `${row(3).now}${row(3).done}`, '15true');
  page('08', 20, 0); page('01', 20, 30); is('別の冊だけ読んだ', T3(), '0/7'); page('08', 20, 97); is('別の冊も読んだ', `${row(3).now}${row(3).done}`, '37true');
  reset(); W(20, 12); page('08', 19, 99); g('⑧', 97); is('前の日に先まで読んであった', T3(), '0/0完'); is('読んであった日は、ページを待たない', show(row(4)).includes('未'), false);
  // 冊をまたぐ日
  reset(); W(20, 12); page('06', 19, E('06') - 5); g('⑦', 12); is('冊をまたぐ', T3(), '0/17'); page('06', 20, E('06')); is('前の冊を読み終えた', T3(), '5/17'); page('07', 20, 12); is('次の冊も', `${row(3).now}${row(3).done}`, '17true');
  page('07', 20, 0); g('⑥', E('06'), '⑦', 12); is('2行に分かれた範囲', T3(), '5/17'); page('07', 20, 12); is('2行とも', `${row(3).now}${row(3).done}`, '17true');
  reset(); W(20, 12); page('08', 19, E('08') - 9); g('⑧', E('08') + 1); is('アプリに入れられる最後のページを超える範囲', T3(), '0/9'); page('08', 20, E('08')); is('冊の終わりまで', row(3).done, true);
  // 範囲の無い日・計画が読めない日
  reset(); W(20, 12); page('07', 19, 100); g(); is('範囲の無い日', T3(), 'なし完'); is('範囲の無い日は、ページを待たない', show(row(4)), 'なし完'); page('07', 20, 110); is('範囲の無い日に読んだ', `${row(3).v}${row(3).now}${row(3).done}`, '10true');
  page('07', 20, 0); g('⑫', 10); is('知らない冊の範囲', T3(), '0'); G = null;
  is('読んだページは、この画面の入力を開く', row(3).form, true);
  // 今日の復習
  const rv = () => { const r = row(4); return `${show(r)}${r.names.length > 1 ? r.names.map((x) => ` ${x.name.slice(2)}${/&ng=1$/.test(x.href) ? '×' : '残'}${x.left}`).join('') : ''}`; };
  const lf = () => row(4).names.reduce((a, x) => a + x.left, 0);   // 残りの空欄の数
  reset(); W(19, 12); page('01', 19, 88); W(20, 12); is('今日のページがまだ・×も無い', `${rv()} ${row(4).s} ${row(4).form}`, '未 今日のページを入れると出ます true');
  page('01', 20, 0); is('取り消しだけ', rv(), '未'); page('01', 20, 88); is('進んでいないページを入れた', rv(), 'なし完');
  const r7 = () => { reset(); W(1, 12); end('07'); W(19, 12); };   // ⑦を出しておき、①のシートが今日の2枚に入らないようにする
  r7(); full('l_kaiko', 4); page('01', 19, 76); W(20, 12); is('持ち越しの×だけ・ページはまだ', `${rv()} ${row(4).s} ${row(4).href}`, '0/1 ① 解雇の制限と予告 sheets.html?t=l_kaiko&ng=1');
  put('l_kaiko', '1', (i) => i === 0); is('×を○にした', `${rv()} ${lf()}`, '0/1 3'); put('l_kaiko', '0', (i) => i === 1); is('×をまた×にした', `${rv()} ${lf()}`, '0/1 2'); put('l_kaiko', '1', (i) => i === 1); is('付け直した', `${rv()} ${lf()}`, '0/1 2');
  put('l_kaiko', '0', (i) => i === 10); is('持ち越しでない空欄を解いた', `${rv()} ${lf()}`, '0/1 2');
  put('l_kaiko', '1', (i) => i < 4); is('持ち越しは全部・ページがまだ', `${rv()} ${row(4).s}`, '1/1 今日のページを入れると出ます');
  page('01', 20, 77); const nk = plan(); is('ページを入れた', row(4).goal, new Set([...nk.ng, ...nk.range].map((x) => x.s.k)).size);
  r7(); full('l_kaiko', 4); page('01', 19, 76); W(20, 12); page('01', 20, 88);
  const P0 = plan(), want = (() => { const u = new Set(); for (const x of [...P0.ng, ...P0.range]) x.keys.forEach((k) => u.add(x.s.k + k)); return u.size; })();
  is('範囲と×を合わせる', `${row(4).now}/${row(4).goal} ${lf()}`, `0/${new Set([...P0.ng, ...P0.range].map((x) => x.s.k)).size} ${want}`); if (row(4).names.length < 2) fail('2枚以上の試しになっていない');
  // 復習から開いたシートに出す節。sheet の側の読み方で、渡した番号の節の空欄を取り出して照らす
  const Q = vm.createContext({}); vm.runInContext(sheet.slice(sheet.indexOf('const SHEETS={'), sheet.indexOf('\n};', sheet.indexOf('const SHEETS={')) + 3) + ['GONE', 'namer', 'KEYS', 'secKeys', 'secArg'].map((w) => line(sheet, new RegExp(`const ${w}=.*`))).join('\n'), Q);
  const opened = (k) => { const x = row(4).names.find((x) => x.href.includes(`?t=${k}&`) || x.href.endsWith(`?t=${k}`)); if (!x) return null; const sec = new URLSearchParams(x.href.split('?')[1]).get('sec'); return {sec, ng: /&ng=1/.test(x.href), keys: vm.runInContext(`(a=>a?secKeys('${k}',a):KEYS['${k}'])(secArg('${k}',${JSON.stringify(sec)}))`, Q)}; };
  for (const x of I.sheets) is(`「${x.n}」の空欄の並び`, vm.runInContext(`KEYS['${x.k}'].join()`, Q), x.keys.join());
  { const so = sh('n_sonota'), ix = so.sec.findIndex((c) => c.slice(1).some(([f]) => f === 265)), from = so.sec.slice(0, ix).reduce((a, c) => a + c[0], 0), nine = so.keys.slice(from, from + so.sec[ix][0]).join();
    const day = () => { reset(); W(1, 12); S7.slice(0, 2).forEach((k) => full(k)); W(2, 12); page('07', 1, 248); page('07', 2, 277); };
    day(); let o = opened('n_sonota'); is('「その他」で出す節', `${o.sec} ${o.keys.join()} ${o.ng}`, `${ix} ${nine} false`);
    put('n_sonota', '1', (i) => i === from); is('1つ解いた後も同じ節', `${opened('n_sonota').sec} ${opened('n_sonota').keys.join()}`, `${ix} ${nine}`);
    put('n_sonota', '0', (i) => i === from); page('07', 2, 282); is('×を付けて先へ読んだ後も、節が残る', opened('n_sonota').keys.join().includes(nine), true);
    // 範囲と持ち越しの×が別の節にある。片方を解き終えても、両方の節が出たまま
    day(); W(1, 12); put('n_sonota', '0', (i) => i === 0); W(2, 12); o = opened('n_sonota'); is('範囲と×が別の節', `${o.sec} ${o.ng}`, `0,${ix} false`);
    put('n_sonota', '1', (i) => i >= from && i < from + so.sec[ix][0]); o = opened('n_sonota'); is('範囲を解き終えた後', `${o.sec} ${o.ng}`, `0,${ix} true`);
    // ×だけのシートは、節を絞らない
    page('07', 2, 248); o = opened('n_sonota'); is('×だけのシート', `${o.sec} ${o.ng}`, 'null true'); }
  // どの冊をどこまで読んだ日でも、対象の空欄はすべて出す節に入り、対象の空欄の無い節は出さない
  for (const b of I.books.filter((x) => !x.kw)) for (let p = 7; p < b.end; p += 23) {
    reset(); W(1, 12); end(b.no === '07' ? '06' : '07'); list(b.no).forEach((k, i) => i % 3 || put(k, '0', (j) => j % 5 === 0)); page(b.no, 1, p); W(2, 12); page(b.no, 2, p + 20);
    const P = plan();
    for (const s of new Set([...P.ng, ...P.range].map((x) => x.s))) {
      const ks = [...P.ng, ...P.range].filter((x) => x.s === s).flatMap((x) => x.keys), o = opened(s.k); n++;
      if (!o) fail(`${s.n} が復習に出ない`);
      if (ks.some((k) => !o.keys.includes(k))) fail(`「${s.n}」で、復習の空欄が出す節に入っていない`);
      if (o.sec) { let i = 0; const S = o.sec.split(','); s.sec.forEach(([c], j) => { const kk = s.keys.slice(i, i += c); if (S.includes(String(j)) !== kk.some((k) => ks.includes(k))) fail(`「${s.n}」の節 ${j + 1} の出し方が違う`); }); }
    }
  }
  is('今日の sheet は全部の節', (() => { reset(); W(1, 12); end('07'); W(2, 12); return todo().rows[0].list.map((x) => x.href).join(); })(), S7.slice(0, 2).map((k) => `sheets.html?t=${k}`).join());
  for (const [v, want] of [[null, 'null'], ['', 'null'], ['99', 'null'], ['a,-1', 'null'], ['9,9,x', '[9]'], [[...sh('n_sonota').sec.keys()].join(), 'null']]) is(`&sec=${v}`, vm.runInContext(`JSON.stringify(secArg('n_sonota',${JSON.stringify(v)}))`, Q), want);
  // 名前の行と読み上げは、シートの名前か枚数だけ。空欄の数を出さない
  vm.runInContext((line(home, /const esc=.*/) + line(home, /const nameRow=.*/)).replace(/const /g, 'var '), H);
  const onlyName = (w) => { for (const r of todo().rows) { const L = r.names || r.list || []; if (!L.length) continue; H.L = L;
    is(`${w}・${r.t}の名前の行`, vm.runInContext('L.map(nameRow).join("|")', H).replace(/<[^>]*>/g, ''), L.map((x) => I.sheets.find((s) => x.href.split(/[=&]/)[1] === s.k)).map((s) => `${s.mark} ${s.n}`).join('|'));
    is(`${w}・${r.t}の読み上げ`, [].concat(r.s).join(), r.names ? (L.length > 1 ? `残り ${L.length}枚` : L[0].name) : L.map((x) => x.name).join()); } };
  // 復習のシートの名前。1枚でも出し、済んだら出さない。3枚までは全部、4枚からは畳む
  for (const k of [0, 1, 3, 4, 6]) {
    r7(); page('01', 19, 88); const a = list('01').slice(0, k); a.forEach((x) => full(x, 2)); W(20, 12); page('01', 20, 88); const r = row(4);
    is(`${k}枚の日の名前`, r.names.map((x) => `${x.name}×${x.left} ${x.href}`).join(), a.map((x) => `① ${sh(x).n}×2 sheets.html?t=${x}&ng=1`).join()); is(`${k}枚の日に畳む`, !!r.list, k > 3); onlyName(`${k}枚の日`);
    a.forEach((x) => put(x, '1', (i) => i < 1)); is(`${k}枚とも途中まで`, `${show(row(4))} ${lf()}`, k ? `0/${k} ${k}` : 'なし完 0');   // 途中までのシートは数えない
    a.forEach((x, j) => { put(x, '1', (i) => i < 2); if (j < k - 1) is(`${k}枚のうち${j + 1}枚済んだ`, `${show(row(4))} ${lf()}`, `${j + 1}/${k} ${k - j - 1}`); });
    is(`${k}枚とも済んだ`, `${show(row(4))} ${row(4).unit} ${row(4).names.length}`, `${k ? `${k}/${k}` : 'なし'}完 枚 0`);
  }
  // 同じ空欄が範囲と持ち越しの×の両方に入る
  r7(); full('l_chingin', 6); page('01', 19, 76); W(20, 12); page('01', 20, 88); const P1 = plan(), rg = P1.range.find((x) => x.s.k === 'l_chingin').keys;
  is('両方に入る空欄は1回だけ', lf(), P1.range.reduce((a, x) => a + x.keys.length, 0) + P1.ng[0].keys.filter((k) => !rg.includes(k)).length);
  if (!P1.ng[0].keys.some((k) => rg.includes(k))) fail('重なりの試しになっていない');
  // 今日の sheet の行
  const r1 = () => { const r = row(1); return `${show(r)} ${[].concat(r.s).join('／')} ${r.list ? r.list.length + '枚から選ぶ' : r.href}`; }, nm = (k) => `⑦ ${sh(k).n}`;
  r7(); is('2枚残り', r1(), `0/2 ${nm(S7[0])}／${nm(S7[1])} 2枚から選ぶ`); full(S7[0]); is('1枚残り', r1(), `1/2 ${nm(S7[1])} sheets.html?t=${S7[1]}`); full(S7[1], 1); is('2枚とも', r1(), '2/2完  sheets.html');
  // 4つの行の終わりと、濃い色になる行
  const all4 = (x) => { plan(); const b = I.books[0], o = JSON.parse(store[b.key]); store[b.key] = JSON.stringify({...o, n: x, t: 0, day: vm.runInContext('today()', H)}); vm.runInContext('var R={};I.books.forEach(b=>R[b.no]=recOf(b,null));var D=todo(R,marksOf(null));', H); const d = vm.runInContext('D', H); return d.rows.map((r) => (r.done ? '完' : '未')).join('') + ` ${d.done}/${d.rows.length} 次${d.next + 1}`; };
  r7(); page('01', 19, 88); full('l_heikin', 2); W(20, 12);
  is('朝', all4(0), '未未未未 0/4 次1'); is('49問', all4(49), '未未未未 0/4 次1'); is('50問', all4(50), '未完未未 1/4 次1');
  const first = plan().two.map((x) => x.s.k); put(first[0], '1'); is('sheet を1枚だけ', all4(10), '未未未未 0/4 次1'); put(first[1], '1'); is('sheet を終えた', all4(10), '完未未未 1/4 次2'); is('sheet と drill', all4(60), '完完未未 2/4 次3');
  page('01', 20, 108); is('テキストも', all4(60), '完完完未 3/4 次4'); for (const x of [...plan().ng, ...plan().range]) put(x.s.k, '0'); is('4つとも', all4(60), '完完完完 4/4 次0');
  W(21, 2, 59); is('3:00 の前は終わったまま', all4(60), '完完完完 4/4 次0'); W(21, 3, 0); is('3:00 で始めに戻る', all4(0), '未未未未 0/4 次1');
  // 前の日の状態を持たない古い記録（1回だけ・何回か）
  reset(); W(20, 12); store.sheetMarks = JSON.stringify({l_kaiko: {[sh('l_kaiko').keys[0]]: ['11', now]}, l_heikin: {[sh('l_heikin').keys[0]]: ['1', now - 864e5]}}); is('前の形の記録', `${two().split(',')[0]} ${ng()}`, 'l_heikin ');
}
// 計画の画面。値はすべて架空。文字として出るか、壊れた中身で止まらないか、今日・今月・読了の印が合うか、出ないときの言葉が合うか
{
  const P = home.slice(home.indexOf('/*PLAN*/'), home.indexOf('/*/PLAN*/')), at = (d, h = 10) => vm.createContext({Date: clockAt(new Date(2027, 0, d, h, 0).getTime()), localStorage: {getItem: () => null}});
  const load = (c) => { vm.runInContext(CALC + line(home, /const esc=.*/) + P, c); return (code, v = {}) => { Object.assign(c, v); return vm.runInContext(code, c); }; };
  const go = load(at(20)), is = (what, a, b) => { if (a !== b) fail(`計画の画面：${what}：${a}（正しくは ${b}）`); n++; }, cnt = (h, re) => (h.match(re) || []).length;
  const html = (list, max = 0, f = go) => f('planHtml(L,()=>X)', {L: list, X: max});
  const bad = '<img src=x onerror=alert(1)>"', every = [{type: 'card', h: bad, note: bad, items: [{t: bad, s: bad}]}, {type: 'table', head: [bad], rows: [[bad]], foot: bad, strong: true}, {type: 'rows', rows: [{k: bad, t: bad, s: bad, tag: bad}]}, {type: 'months', rows: [{k: bad, t: bad, lines: [{k: bad, t: bad, v: bad}]}]}, {type: 'list', items: [bad]}];
  for (const L of [every, [{type: 'fold', h: bad, body: every}]]) { const h = html(L); is('文字として出す', cnt(h, /<img/g), 0); is('値が全部出る', cnt(h, /&lt;img src=x onerror=alert\(1\)&gt;&quot;/g), L === every ? 17 : 18); }
  for (const t of ['card', 'table', 'rows', 'months', 'list', 'fold']) for (const x of [null, 1, 'x', {}, [null], [1], [[null]], [{}]]) html([{type: t, h: x, items: x, rows: x, head: x, lines: x, body: x, note: x, foot: x, goal: x}]);   // 形が違っても止まらない
  is('知らない type', html([{type: 'zzz', h: 'あ'}, {type: 'constructor', h: 'い'}, null, 3]), '');
  const R = [{type: 'rows', rows: [['2027-01-18', '2027-01-20'], ['2027-01-20', '2027-01-22'], ['2027-01-20'], ['2027-01-21', '2027-01-25'], ['2027-01-01', '2027-01-19'], []].map(([from, to]) => ({k: 'k', t: 't', from, to}))}];
  const cur = (h) => h.split('class="i').slice(1).map((x) => +x.startsWith(' cur')).join('');
  is('今日の行', cur(html(R)), '111000'); is('3:00 より前は前の日', cur(html(R, 0, load(at(21, 2)))), '111000'); is('3:00 から次の日', cur(html(R, 0, load(at(21, 3)))), '010100');
  const mo = html([{type: 'months', rows: [{k: '1', from: '2027-01-01', to: '2027-01-31'}, {k: '2', from: '2027-02', to: '2027-03'}]}]); is('今月', cur(mo) + cnt(mo, /今月/g), '101');
  const goal = [{type: 'rows', rows: [{k: 'k', t: 't', tag: '印', goal: {mark: '①', p: 30}}]}];
  is('29ページまで', /印/.test(html(goal, 29)) && !/読了/.test(html(goal, 29)), true); is('30ページまで', /✓ 読了/.test(html(goal, 30)), true); is('ページの無い goal', /読了/.test(html([{type: 'rows', rows: [{goal: {mark: '①'}}]}], 99)), false);
  const gt = (operation, f = go) => JSON.stringify(f('goalsToday(D)', {D: operation && {roadmap: [], plan: [], operation}})), rw = (...rows) => ({type: 'rows', rows}), r20 = {from: '2027-01-20', goal: {mark: '①', p: 30}}, r21 = {from: '2027-01-21', goal: {mark: '①', p: 40}};
  is('計画が無い', gt(null), 'null'); is('今日の行', gt([rw(r20, r21)]), '[{"mark":"①","p":30}]'); is('折りたたみの中の行', gt([{type: 'fold', h: 'x', body: [rw({...r20, to: '2027-01-20'})]}]), '[{"mark":"①","p":30}]');
  is('3:00 の前の範囲', gt([rw(r20, r21)], load(at(21, 2))), '[{"mark":"①","p":30}]'); is('3:00 からの範囲', gt([rw(r20, r21)], load(at(21, 3))), '[{"mark":"①","p":40}]');
  is('今日の行が無い', gt([rw(r21)]), 'null'); is('範囲の無い行', gt([rw({from: '2027-01-20', t: '復習'})]), '[]'); is('範囲の無い行と、ある行', gt([rw({from: '2027-01-20'}, r20)]), '[{"mark":"①","p":30}]'); is('週や月の行は数えない', gt([rw({...r20, from: '2027-01-18', to: '2027-01-24'}, {...r20, from: '2027-01'})]), 'null');
  for (const x of [{}, {mark: '①'}, {mark: 1, p: 2}, {mark: '①', p: '30'}, 5]) is('読めない範囲', gt([rw({...r20, goal: x})]), 'null'); is('壊れた行', gt([null, 1, rw(null, 2), {type: 'fold', body: 3}]), 'null');
  const p = {v: 1, at: new Date(2027, 0, 2, 14, 5).getTime(), json: JSON.stringify({roadmap: [], plan: [], operation: []})}, W = (code, live, kept, busy) => { const v = go('planView(...A)', {A: [code, live, kept, busy]}); return [v.d ? '計画' : '', v.at || '', v.msg, v.ask ? 'ボタン' : ''].join('|'); };
  is('コードなし', W('', null, p, false), '||同期コードを入れると見られます|ボタン');
  is('届いた', W('c', {delta_plan: p}, null, false), '計画|1/2 14:05||');
  is('まだ届いていない', W('c', {}, p, false), '||計画はまだ届いていません|');
  is('電波なし・残した分あり', W('c', null, p, false), '計画|1/2 14:05|通信できません|'); is('電波なし・残した分なし', W('c', null, null, false), '||通信できません|');
  is('接続中・残した分あり', W('c', null, p, true), '計画|1/2 14:05||'); is('接続中・残した分なし', W('c', null, null, true), '||接続中…|');
  for (const x of [{...p, v: 2}, {...p, json: '{'}, {...p, json: '[]'}, {...p, json: 'null'}, {...p, json: '{"plan":1}'}, {...p, json: undefined}, {...p, json: {}}, 5]) is('読めない', W('c', {delta_plan: x}, p, false), '||計画を読めませんでした|');
  is('時刻が無い', W('c', {delta_plan: {...p, at: undefined}}, null, false), '計画|||');
}
// 読んだページの入力。2台と1つのクラウドを作り、home.html の記録と送信をそのまま動かす
{
  let now = new Date(2027, 0, 20, 12).getTime(), doc = {}, net = true, sets = [];
  const copy = (x) => JSON.parse(JSON.stringify(x)), is = (what, got, want) => { n++; if (got !== want) fail(`${what}：出た ${got} ／ 正しくは ${want}`); };
  const merge = (a, b) => { for (const k in b) if (b[k] && typeof b[k] === 'object' && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else a[k] = copy(b[k]); };
  class Clock extends Date { constructor(...a) { a.length ? super(...a) : super(now); } static now() { return now; } }
  const code = home.slice(home.indexOf('const TB=()'), home.indexOf('const rdFill=')) + home.slice(home.indexOf('function rdSave('), home.indexOf("$('rd').addEventListener('submit'")) + home.slice(home.indexOf('const newer='), home.indexOf('const retry='));
  const device = () => {
    const store = {}, el = {rdB: {value: ''}, rdD: {value: ''}};
    const ref = {}, t = {get: async () => ({exists: true, data: () => copy(doc)}), set: (r, o, m) => { if (!m || !m.merge) fail('読んだページを merge なしで書いている'); sets.push(copy(o)); merge(doc, o); }};
    const H = vm.createContext({I, Date: Clock, localStorage: {getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }}, $: (i) => el[i], alert: fail, code: () => 'x', render() {},
      firebase: {firestore: () => ({collection: () => ({doc: () => ref}), runTransaction: async (f) => { if (!net) throw Error('offline'); await f(t); }})}});
    vm.runInContext(`${CALC};var cloud=null,ready=true,sending=false,again=false;${code}`, H);
    const wait = () => new Promise((r) => setTimeout(r, 0));
    return {store, H, sync: async () => { H.cloud = copy(doc); vm.runInContext('send()', H); await wait(); },
      put: async (no, p, back = 0) => { el.rdB.value = no; el.rdD.value = vm.runInContext(`(d=>{d.setDate(d.getDate()-${back});return ymd(d)})(dayD())`, H); vm.runInContext(`rdSave(${p})`, H); await wait(); },
      max: (no) => vm.runInContext(`readMax(recOf(I.books.find(b=>b.no==='${no}'),cloud))`, H)};
  };
  const f7 = I.books.find((b) => b.no === '07').field, at = (d) => (((doc[f7] || {}).read || {})[d] || {}).p;
  doc = {[f7]: {p: {'07-001': {b: 2}}, n: 9, read: {'2027-01-18': {p: 80, at: now - 2 * 864e5}}}, delta_sheet: {a: '1'}, studyplus: {at: 1}};
  const before = copy(doc), A = device(), B = device(); await A.sync(); await B.sync();
  is('前に入れたページが見える', A.max('07'), 80); is('開いただけでは書かない', sets.length, 0);
  await A.put('07', 95); is('入れたページが届く', at('2027-01-20'), 95); is('書くのは、その冊のその日だけ', JSON.stringify(sets), JSON.stringify([{[f7]: {read: {'2027-01-20': {p: 95, at: now}}}}]));
  { const d = copy(doc); delete d[f7].read['2027-01-20']; is('ほかの記録は変わらない', JSON.stringify(d), JSON.stringify(before)); }
  net = false; now += 6e4; await A.put('07', 97); is('電波が無い間は届かない', at('2027-01-20'), 95); is('電波が無くても、この端末では見える', A.max('07'), 97);
  net = true; now += 6e4; await B.sync(); await B.put('07', 99); now += 6e4; await A.sync(); is('古い方で上書きしない', at('2027-01-20'), 99); is('新しい方が見える', A.max('07'), 99);
  net = false; now += 6e4; await A.put('06', 20); net = true; { const k = A.store.dd_read_v1, C = device(); C.store.dd_read_v1 = k; await C.sync(); } is('電波が戻って開き直すと送る', doc[I.books.find((b) => b.no === '06').field].read['2027-01-20'].p, 20);
  B.H.cloud = copy(doc); now += 6e4; await B.put('07', 0); await A.sync(); is('取り消し', `${at('2027-01-20')} ${A.max('07')}`, '0 80');
  doc[f7].read['2027-01-20'] = {p: 90, at: now + 6e5}; await A.sync(); await A.put('07', 91); is('時計の進んだ端末の分も直せる', at('2027-01-20'), 91);
  await A.put('07', 85, 1); is('昨日の分', at('2027-01-19'), 85);
  now = new Date(2027, 0, 21, 2, 59).getTime(); await A.put('05', 30); now = new Date(2027, 0, 21, 3).getTime(); await A.put('05', 40); is('1日の区切りは 3:00', JSON.stringify(Object.entries(doc[I.books.find((b) => b.no === '05').field].read).map(([d, r]) => [d, r.p])), '[["2027-01-20",30],["2027-01-21",40]]');
  const push = fn('pushNow'); if (/read:\s*s\.read/.test(push)) fail('ドリルが読んだページを送っている（トップページで入れた分を古い値で上書きする）');
}
// 試験日までのゲージ。前回の試験日の翌日が0%、試験日だけが100%、過ぎたら出さない。1日の区切りは 3:00
{
  const src = home.slice(home.indexOf('const EXAM='), home.indexOf('/*CALC')), ex = vm.runInNewContext(`${line(home, /const EXAM=.*/)}EXAM`), T0 = (s, add, h) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d + add, h).getTime(); };
  const at = (ms, E = null) => { const c = vm.createContext({Date: clockAt(ms), localStorage: {getItem: () => null}, E}); return vm.runInContext(`${CALC};${src};if(E)Object.assign(EXAM,E);(x=>x?x.pct+'% '+x.left:'なし')(examNow())`, c); };
  const same1 = (w, a, b) => { if (a !== b) fail(`試験日までのゲージ（${w}）：出た ${a} ／ 正しくは ${b}`); }, E = {last: '2026-08-23', d: '2027-08-22'};
  for (const [s, h, v] of [['2026-08-24', 12, '0% 363'], ['2027-01-02', 12, '36% 232'], ['2027-01-03', 2, '36% 232'], ['2027-08-21', 12, '99% 1'], ['2027-08-22', 2, '99% 1'], ['2027-08-22', 3, '100% 0'], ['2027-08-23', 2, '100% 0'], ['2027-08-23', 3, 'なし']]) same1(`${s} ${h}時`, at(T0(s, 0, h), E), v);
  const all = Math.round((T0(ex.d, 0, 12) - T0(ex.last, 1, 12)) / 864e5); if (!(all > 300 && all < 400)) fail(`EXAM の前回と次の試験日の間が ${all}日`);
  same1('今の EXAM の始まり', at(T0(ex.last, 1, 12)), `0% ${all}`); same1('今の EXAM の試験日', at(T0(ex.d, 0, 12)), '100% 0');
}
// 統計・白書の記事（data/news.json）。載せてよい項目だけか、先の日の分を出さないか
{
  const N = JSON.parse(readFileSync('data/news.json', 'utf8')), keys = 'date,theme,title,media,published,url';
  for (const x of N) if (Object.keys(x).join() !== keys || Object.values(x).some((v) => !v) || !/^\d{4}-\d\d-\d\d$/.test(x.date) || !/^\d{4}-\d\d(-\d\d)?$/.test(x.published) || !/^https:\/\//.test(x.url)) fail(`data/news.json の形が違う：${x.date} ${x.title}`);
  if (new Set(N.map((x) => x.url)).size !== N.length) fail('data/news.json に同じ記事が2つある');
  const H = vm.createContext({N}); vm.runInContext(line(home, /const newsOn=.*/).replace('const', 'var'), H);
  for (const d of ['2000-01-01', ...new Set(N.map((x) => x.date)), '2999-01-01']) {
    const {now, old} = H.newsOn(d);
    if (now.some((x) => x.date !== d) || old.some((x, i) => x.date >= d || (i && old[i - 1].date < x.date)) || now.length + old.length !== N.filter((x) => x.date <= d).length) fail(`記事の出し方が違う：${d}`);
  }
}
console.log(`PASS home: 索引は今の中身と一致。仮の記録で ${n}個の数がドリル・sheet の画面と同じ（今日やることの4つの行を含む）`);
