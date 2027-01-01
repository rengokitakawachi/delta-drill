// npm test から呼ばれる。トップページ（home.html）の数が、ドリルと sheet の画面の数と食い違わないことを確かめる。
//  1. 索引 data/home.json が、本体・問題・シートの今の中身と一致する
//  2. 仮の記録を作り、ドリル本体の関数（復習の数・今日の数・読んだページ）と sheet の関数（正答・誤答）に通した値と、トップページの値が同じ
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

let seed = 7; const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
function records(now) {   // 手元とクラウドの仮の記録。段階・前回の日付・正誤・読んだページをばらつかせる
  const ymd = (ms) => { const d = new Date(ms - 3 * 3600e3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const local = {}, cloud = {delta_sheet: {}}, marks = {};
  I.books.forEach((b, i) => {
    if (i === 2) return;   // 記録の無い冊
    const mk = () => {
      const o = {p: {}, read: {}, n: rnd(30), t: rnd(2000), day: rnd(4) ? ymd(now) : ymd(now - 864e5)};
      for (const [id] of b.q) if (rnd(3)) o.p[id] = {b: 1 + rnd(4), at: new Date(now - rnd(12 * 24) * 3600e3).toISOString(), h: ['1', '0', '11', '011', '10'][rnd(5)]};
      if (i !== 4 && !b.kw) { o.read[ymd(now - 864e5 * (1 + rnd(3)))] = {p: 1 + rnd(b.end + 20), at: now - rnd(1e8)}; o.read[ymd(now - 864e5 * 5)] = {p: rnd(2) * rnd(b.end), at: now - rnd(1e8)}; }
      return o;
    };
    local[b.key] = JSON.stringify(mk()); cloud[b.field] = mk();
  });
  local.range_01 = '[1,2]';
  for (const s of I.sheets) if (rnd(2)) { marks[s.k] = {}; const c = {}; for (const k of [...s.keys, '消えた語#1']) { if (rnd(2)) marks[s.k][k] = [['1', '01', '0', ''][rnd(4)], now - rnd(1e9)]; if (rnd(2)) c[k] = [['1', '0'][rnd(2)], now - rnd(1e9)]; } cloud.delta_sheet[s.k] = JSON.stringify(c); }
  local.sheetMarks = JSON.stringify(marks);
  return {local, cloud};
}
let n = 0;
const same = (what, a, b) => { n++; if (a !== b) fail(`${what}：画面 ${a} ／ トップページ ${b}`); };
const CALC = home.slice(home.indexOf('/*CALC'), home.indexOf('/*/CALC*/'));
for (const now of [NOW, NOW - 8 * 3600e3]) for (const off of [null, 'type_off_ox']) {   // 昼と、3:00 より前
  const {local, cloud} = records(now); if (off) local[off] = '1';
  const base = () => ({localStorage: {getItem: (k) => local[k] ?? null}, Date: clockAt(now), structuredClone});
  const H = vm.createContext({...base(), I, cloud});
  vm.runInContext(`${CALC};var R={};I.books.forEach(b=>R[b.no]=recOf(b,cloud));var M=marksOf(cloud);`, H);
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
    if (!b.kw) {
      same(`${b.mark}の読んだページ`, d('readMax(no)'), h(`readMax(R['${b.no}'])`));
      same(`${b.mark}の読了`, d('readEnd(no)'), h(`readMax(R['${b.no}'])>0&&readMax(R['${b.no}'])>=${b.end}`));
    }
  }
  const T = vm.createContext({...base(), cloud, KEYS: Object.fromEntries(I.sheets.map((s) => [s.k, s.keys]))});
  vm.runInContext(sheet.slice(sheet.indexOf("const MKEY='sheetMarks'"), sheet.indexOf('const namer=')) + line(sheet, /const tally=.*/)
    + ';mkLoad();for(const t in cloud.delta_sheet)mkMerge({[t]:JSON.parse(cloud.delta_sheet[t])});', T);
  for (const s of I.sheets) same(`シート「${s.n}」の成績`, vm.runInContext(`(c=>c.ok+'/'+c.ng+'/'+c.n)(tally('${s.k}'))`, T), vm.runInContext(`(c=>c.ok+'/'+c.ng+'/'+c.n)(sheetStat(I.sheets.find(s=>s.k==='${s.k}'),M))`, H));
}
console.log(`PASS home: 索引は今の中身と一致。仮の記録で ${n}個の数がドリル・sheet の画面と同じ`);
