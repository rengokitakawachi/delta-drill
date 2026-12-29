// 設問文の壊れを検出する。npm test から呼ばれる。
//
// 背景: 〇×のランダム化（#20）で、正解版 q と誤り版 qx を w/r の置き換えで作っている。
// w と r の文字が重なると、置き換え後に語が二重になる。実際に2件起きた。
//   o176 「支給することができる」→「支給する」で「支給支給する」
//   o160 「翌日」→「その日」で「そのその日」
// 目視では見つからないので機械で止める。
import fs from 'node:fs';
import { mieru } from './kuran.mjs';

const FILE = 'shaichi-ch1-2.html';
const html = fs.readFileSync(FILE, 'utf8');

// 問題は冊ごとの data/q<冊番号>.json（2026-10-15〜）。全冊をまとめて検査する。
// 名札（id）は全冊で重ならないこと。①〜⑨は「冊番号-」で始めること（⑩は旧来の名札のまま。2027年版で付け直す）。
// 問題番号（no）は「冊番号-3桁」。
const DATA = 'data';
const books = fs.readdirSync(DATA).filter((f) => /^q\d{2}\.json$/.test(f)).sort();
const Q = [];
const errs = [];
for (const f of books) {
  const bno = f.slice(1, 3);
  const d = JSON.parse(fs.readFileSync(`${DATA}/${f}`, 'utf8'));
  if (!Array.isArray(d.q) || !Array.isArray(d.chs)) { errs.push(`${f} に q（問題）か chs（章の一覧）が無い`); continue; }
  const chs = new Set(d.chs.map((c) => c.n));
  const yks = d.yks || {};
  // 横断の比較：問題の yk は yks にあり、yks は {t, r:[[制度, 内容],…]} の形で、使われていない論点を置かない
  for (const [k, v] of Object.entries(yks)) {
    if (!v || typeof v.t !== 'string' || !Array.isArray(v.r) || !v.r.length || !v.r.every((x) => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === 'string' && y))) errs.push(`${f} の横断の比較「${k}」の形が正しくない`);
    if (!d.q.some((q) => q.yk === k)) errs.push(`${f} の横断の比較「${k}」を使う問題が無い`);
  }
  for (const q of d.q) {
    if (q.yk && !yks[q.yk]) errs.push(`${f} の ${q.id} の横断の比較「${q.yk}」が yks に無い`);
    // 横断の比較は、横断の印（sc.y・加点）が無い問題にも付けてよい（2026-11-03）
    if (bno !== '10' && !String(q.id).startsWith(`${bno}-`)) errs.push(`${f} の ${q.id} の名札に冊番号「${bno}-」が無い`);
    if (!new RegExp(`^${bno}-\\d{3}$`).test(q.no || '')) errs.push(`${f} の ${q.id} の問題番号「${q.no}」が「${bno}-3桁」でない`);
    if (!chs.has(q.ch)) errs.push(`${f} の ${q.id} の章 ${q.ch} が章の一覧に無い`);
    Q.push(q);
  }
}
// ⑪キーワードは、2027年版の冊がそろうたびに、その冊の用語を足す（2026-12-19 木下氏。⑦を出したとき⑪を落とした）。
// 出している2027年版の冊（ready・kw でない）ごとに、sb がその冊の用語が1つ以上あること。
{
  const ready = [...html.matchAll(/\{no:'(\d{2})'[^}\n]*?ed:'2027',ready:true(?!,kw)/g)].map((m) => m[1]);
  const sb = new Set(Q.filter((q) => String(q.id).startsWith('11-')).map((q) => q.sb));
  for (const no of ready) if (!sb.has(no)) errs.push(`⑪キーワードに ${no} の冊の用語が無い（冊を出したら、その冊の用語を q11/build-q11.mjs に足す）`);
}
const seenId = new Set(), seenNo = new Set();
for (const q of Q) {
  if (seenId.has(q.id)) errs.push(`名札 ${q.id} が重なっている`);
  if (seenNo.has(q.no)) errs.push(`問題番号 ${q.no} が重なっている`);
  seenId.add(q.id); seenNo.add(q.no);
}
// ×を何通りも持つ問題（2026-11-10 案A）：2つ目からの×は xs:[{qx,w,r,wa}]。
// ×ごとに1問として以下の検査をすべてかけるため、×を差し替えた写しを Q に足す（数の表示からは除く）
const NQ = Q.length, NOX = Q.filter((q) => q.t === 'ox').length, NSEN = Q.filter((q) => q.t === 'sen').length;
for (const q of Q.slice(0, NQ)) {
  if (q.xs === undefined) continue;
  if (q.t !== 'ox' || !q.qx || !Array.isArray(q.xs) || !q.xs.length) { errs.push(`${q.id} の xs は、誤り版 qx を持つ○×問題に、1つ以上の×の配列で付ける`); continue; }
  const seen = new Set([q.qx]);
  q.xs.forEach((x, i) => {
    const tag = `${q.id}（×${i + 2}）`;
    if (!x || typeof x.qx !== 'string' || typeof x.w !== 'string' || typeof x.r !== 'string' || (x.wa !== undefined && !Array.isArray(x.wa))) { errs.push(`${tag} の形が正しくない（qx・w・r は文字列、wa は配列）`); return; }
    if (seen.has(x.qx)) errs.push(`${tag} の誤り版が、ほかの×と同じ`);
    seen.add(x.qx);
    const c = { ...q, id: tag, qx: x.qx, w: x.w, r: x.r };
    delete c.xs; delete c.wa; if (x.wa) c.wa = x.wa;
    delete c.ts; if (x.ts) c.ts = x.ts;
    Q.push(c);
  });
}

// 誤り箇所タップは本体の spotChunks が節に切れたときだけ出る。
// 切れないと機能が黙って消えるので、本体からそのまま取り出して全問で確かめる。
// eslint-disable-next-line no-eval
const spotChunks = eval(`(${html.match(/function spotChunks\(text,w\)\{[\s\S]*?\n\}/)[0].replace('function spotChunks', 'function')})`);

// 国の機関には所在地がない。「主たる事務所の所在地の厚生労働大臣」のように、
// 場所の修飾が付いたまま国の機関に差し替えると日本語として成り立たなくなる。
const PLACE_ORGAN = /(所在地|区域内|管轄|所轄)の(厚生労働大臣|国|内閣総理大臣)/;

// 法令上、実際に繰り返す表記。これらは誤りではない
const ALLOW = [
  '国民健康保険保険給付費等交付金',
  '医療、介護、介護予防',
];

// exp が「…」で名指しした語は正解版 q に現れるはず、という検査の除外。
// o150 は exp が両当事者の語尾（「できる」「しなければならない」）を対比しているだけで、
// 設問文そのものの語を名指ししていない。
const EXP_QUOTE_SKIP = new Set(['o150']);

// w と r の助詞の形が食い違っていても文が壊れない、と目で確かめたもの。
// o044「その損害額の全額について」→「その給付の価額の限度で」、
// o149「実施に支障がある場合であっても」→「実施に支障がない場合には」。
const PARTICLE_SKIP = new Set(['o044', 'o149']);

function dup(text) {
  const out = [];
  for (let n = 2; n <= 6; n += 1) {
    const re = new RegExp(`(.{${n}})\\1`, 'g');
    let m;
    while ((m = re.exec(text)) !== null) {
      const g = m.group ?? m[1];
      if (/^[、。0-9０-９\s]+$/.test(g)) continue;
      const ctx = text.slice(Math.max(0, m.index - 20), m.index + g.length * 2 + 10);
      if (ALLOW.some((a) => ctx.includes(a) || text.includes(a))) continue;
      out.push({ g, ctx });
    }
  }
  return out;
}

for (const q of Q) {
  for (const f of ['q', 'qx', 'text']) {
    // 選択式の text は、選択肢の並び（「再就職手当|就職手当」など）を除き、答えを入れた本文で見る
    const t = f === 'text' && q[f] ? q[f].replace(/【(.+?)】/g, (m, g) => g.split('|')[0]) : q[f];
    if (!t) continue;
    for (const d of dup(t)) {
      errs.push(`${q.id} の ${f} に語の重複「${d.g}」: …${d.ctx}…`);
    }
  }
  if (q.t === 'ox') {
    // ×を作らない問題（2026-11-15）：誤解が自然な一文で書けない控えの問題は、nox に理由を書けば qx なしでよい（アプリは○の文だけを出す）。出題セットでは許さない。
    if (!q.qx) { if (!(q.stock && typeof q.nox === 'string' && q.nox)) errs.push(`${q.id} に誤り版 qx が無い` + (q.nox ? '（nox は控えの問題だけ）' : '')); }
    else {
      if (q.q === q.qx) errs.push(`${q.id} の正解版と誤り版が同一`);
      if (!q.w || !q.r) errs.push(`${q.id} に w / r が無い`);
      else {
        // w は spotChunks で誤り箇所を特定するのに使うため、誤り版で一意である必要がある
        if (q.qx.split(q.w).length - 1 !== 1) errs.push(`${q.id} の誤り版に w「${q.w}」が1回でない`);
        // wa（別解の誤り箇所）は誤り版に1回だけ現れ、w とは別の節にあること
        for (const x of q.wa || []) {
          if (q.qx.split(x).length - 1 !== 1) errs.push(`${q.id} の誤り版に wa「${x}」が1回でない`);
          const ch = spotChunks(q.qx, q.w);
          if (ch && !ch.some(c => !c.hit && c.t.includes(x))) errs.push(`${q.id} の wa「${x}」が w と別の節に収まっていない`);
        }
        // ts（答えの画面に出す [誤りの語, 正しくは]）は、替えた語 w とは別の、別解 wa に入っている語を直す形であること。
        // w・r は「×の文の w を r に戻すと正しい文」のまま持つので、下の置き換えの検査は緩めない
        if (q.ts !== undefined) {
          if (!Array.isArray(q.ts) || q.ts.length !== 2 || !q.ts.every(x => typeof x === 'string' && x) || q.ts[0] === q.ts[1]) errs.push(`${q.id} の ts は [誤りの語, 正しくは] の2つの違う文字列で書く`);
          else {
            if (q.qx.split(q.ts[0]).length - 1 !== 1) errs.push(`${q.id} の誤り版に ts「${q.ts[0]}」が1回でない`);
            if (!(q.wa || []).includes(q.ts[0])) errs.push(`${q.id} の ts「${q.ts[0]}」が wa に無い（誤り箇所として選べない）`);
            if (q.qx.replace(q.ts[0], q.ts[1]) === q.q) errs.push(`${q.id} の ts は w・r と同じ直し方なので要らない`);
          }
        }
        // sj（論点の主語の節）は誤り版に1回だけ現れ、w とも wa とも別の節にあること
        for (const x of q.sj || []) {
          if (q.qx.split(x).length - 1 !== 1) errs.push(`${q.id} の誤り版に sj「${x}」が1回でない`);
          const ch = spotChunks(q.qx, q.w);
          const c = ch && ch.find(c => c.t.includes(x));
          if (ch && (!c || c.hit)) errs.push(`${q.id} の sj「${x}」が w と別の節に収まっていない`);
          if (c && (q.wa || []).some(y => c.t.includes(y))) errs.push(`${q.id} の sj「${x}」が wa と同じ節にある`);
        }
        if (q.qx.replace(q.w, q.r) !== q.q) errs.push(`${q.id} は w→r の置き換えで正解版に一致しない`);
        // r が正解版に複数回出るのは、入れ替え型を単純置換で作って片方の語が消えた徴候。
        // 実際に o006（「次いで年金」）と o099（「都道府県を交付する」）がこれで壊れていた。
        if (q.q.split(q.r).length - 1 !== 1) errs.push(`${q.id} の正解版に r「${q.r}」が1回でない（入れ替え型の取りこぼしの疑い）`);
        // w が助詞で終わるのに r が終わらない（またはその逆）と、置き換えた側の文の
        // 係り受けが壊れる。o111 は「国が政令で定めるところにより」→「都道府県」で
        // 正解版が「納付金は、都道府県、市町村から年度ごとに徴収する」になっていた。
        const PARTICLE = /(が|を|に|で|は|と|より|から)$/;
        if (!PARTICLE_SKIP.has(q.id) && PARTICLE.test(q.w) !== PARTICLE.test(q.r)) {
          errs.push(`${q.id} は w「${q.w}」と r「${q.r}」で助詞の形が食い違う（置き換え後に係り受けが壊れる疑い）`);
        }
        // w の切り方が短すぎると、置き換えの外に修飾語が取り残されて正解版が矛盾する。
        // o036 は w を「法定必須給付」だけに取ったため、正解版が
        // 「必ず行わなければならない任意給付に分類される」になっていた。
        // 「必ず〜」と「任意/できる/努める」が近接して同居していたら、その徴候とみなす。
        for (const f of ['q', 'qx']) {
          const t = q[f];
          for (const m of t.matchAll(/必ず|しなければならない|なければならない/g)) {
            const win = t.slice(m.index, m.index + 28);
            if (/任意給付|することができる|行うことができる|努め/.test(win)) {
              errs.push(`${q.id} の ${f} で「必須」と「任意」が同居している（w の切り方が短い疑い）: ${win}`);
            }
          }
        }
        // exp が「…」で正しい語を名指ししているのに、その語が正解版に無い＝ r が別物にすり替わっている。
        // o105 は w「所得の額」に対し r が「6年」になっていて、正解版が
        // 「所得の少ない者の6年に応じて」という日本語にならない文になっていた。
        // 置換の整合（w→r で q に一致）は取れてしまうため、上の検査では止まらない。
        if (!EXP_QUOTE_SKIP.has(q.id)) {
          for (const m of (q.exp || '').matchAll(/「([^」]{1,20})」/g)) {
            const term = m[1];
            if (!q.q.includes(term) && !q.w.includes(term)) {
              errs.push(`${q.id} の exp が「${term}」を正しい語として挙げているが正解版に無い（r「${q.r}」がすり替わっている疑い）`);
            }
          }
        }
      }
    }
  } else if (q.t === 'sen') {
    const gs = [...q.text.matchAll(/【(.+?)】/g)];
    if (!gs.length) errs.push(`${q.id} に空欄が無い`);
    for (const g of gs) {
      const opts = g[1].split('|');
      if (opts.length < 2) errs.push(`${q.id} の選択肢が1つしかない`);
      if (new Set(opts).size !== opts.length) errs.push(`${q.id} の選択肢に重複がある`);
    }
  }
}

// 空欄の答えが、問題文の残りから分かってしまう穴埋めを止める。
// 穴埋めを空欄形式（自分で思い出して自己申告）にしたことで露呈した。
// s272 は「毎年2月、4月、6月、8月、10月及び12月の【6期】」で、列挙された月を数えれば答えが出る。
// 6期は覚える対象ではなく、列挙から導ける派生情報にすぎなかった（問うべきは「前月までの分」や支払期月そのもの）。
// 同じ型で、s235「【65】歳以上…40歳以上65歳未満」、s236「【市町村】に置く…市町村長が任命」、
// s237「申請のあった日から…【申請のあった日】にさかのぼる」、s021「【都道府県】は、当該都道府県内の…」も漏れていた。
// 複数空欄の問題は出題時に1つだけ抜き、残りは正解で埋めるので、埋めた後の文で判定する。
// 穴は1つの文に5つまで持て、出題のたびに最大3つを空ける（2026-10-13）。
// 本文（穴でない部分）から答えが分かるのは常に漏れ。ほかの穴の正解から分かるのは、
// q.ng.hint に [その穴, ヒントになる穴] として登録してあれば、アプリが一緒に空けるので漏れにしない。
function leakMsgs(text, i, filled) {
  const gs = [...text.matchAll(/【(.+?)】/g)];
  const ans = gs[i][1].split('|')[0];
  let k = 0;
  const rest = text.replace(/【(.+?)】/g, (mm, x) => {
    const n = k++;
    return n === i ? '□' : filled.includes(n) ? x.split('|')[0] : '■';
  });
  return mieru(ans, rest);
}
function senLeaks(text, ng) {
  const out = [];
  const n = [...text.matchAll(/【(.+?)】/g)].length;
  const hint = (ng && ng.hint) || [];
  for (let i = 0; i < n; i += 1) {
    const base = leakMsgs(text, i, []);
    for (const m of base) out.push(`穴${i}: ${m}（本文から）`);
    if (base.length) continue;
    for (let j = 0; j < n; j += 1) {
      if (j === i) continue;
      const ms = leakMsgs(text, i, [j]);
      if (!ms.length) continue;
      if (hint.some(([a, b]) => a === i && b === j)) continue;
      for (const m of ms) out.push(`穴${i}: ${m}（穴${j}の正解から。一緒に空けるなら ng.hint に [${i},${j}] を登録する）`);
    }
  }
  return out;
}

for (const q of Q) {
  if (q.t !== 'sen') continue;
  for (const msg of senLeaks(q.text, q.ng)) errs.push(`${q.id} の空欄の答えが文中から分かる: ${msg}`);
  const n = [...q.text.matchAll(/【(.+?)】/g)].length;
  // 穴の数の上限（2026-10-13）は外した（2026-11-15 木下氏：試験に出る語をすべて空欄にでき、アプリが文の長さで1回に1〜3個だけ空ける）
  for (const c of [...((q.ng && q.ng.both) || []), ...((q.ng && q.ng.hint) || [])]) {
    if (!Array.isArray(c) || c.some((x) => !Number.isInteger(x) || x < 0 || x >= n)) errs.push(`${q.id} の ng に範囲外の穴の番号がある`);
  }
  // アプリは、並んだ穴（間に何も無いか「の」だけ）を同時に空けない（senNg）。「一緒に空ける」組が並んでいると、その穴は一度も空かない
  const at = [...q.text.matchAll(/【(.+?)】/g)];
  for (const [i, j] of (q.ng && q.ng.hint) || []) {
    const [a, b] = [Math.min(i, j), Math.max(i, j)];
    if (b === a + 1 && at[b] && /^の?$/.test(q.text.slice(at[a].index + at[a][0].length, at[b].index).replace(/<[^>]*>/g, ''))) errs.push(`${q.id} の ng.hint [${i},${j}] は並んだ穴なので、穴${i}が一度も空かない（文を直す）`);
  }
}

// 受動態で義務や権限を問うのに、誰からの求めかが書かれていないと答えようがない。
// o150 は法27条4項の「❶から❸の規定により」という限定を落としていて、
// 保険者からの求めなのか誰からでもよいのかが読み取れなかった。
const PASSIVE = /(求められた|委託を受けた|通知を受けた|申請を受けた|請求を受けた)/;

for (const q of Q) {
  const body = q.q || q.text || '';
  const pm = body.match(PASSIVE);
  if (pm && !/から|より/.test(body.slice(0, pm.index))) {
    errs.push(`${q.id} は「${pm[1]}」の行為者が書かれていない（誰からの求めかで結論が変わる）`);
  }
  for (const f of ['q', 'qx', 'text']) {
    const m = (q[f] || '').match(PLACE_ORGAN);
    if (m) errs.push(`${q.id} の ${f} に「${m[0]}」（国の機関に所在地の修飾が付いている）`);
  }
  if (q.t === 'ox' && q.qx && q.w && !spotChunks(q.qx, q.w)) {
    errs.push(`${q.id} は誤り箇所タップが出ない（spotChunks が節に切れない）`);
  }
}

if (errs.length) {
  console.error(`FAIL check-questions: ${errs.length}件`);
  errs.forEach((e) => console.error('  ' + e));
  process.exit(1);
}
console.log(`PASS check-questions: ${books.length}冊・${NQ}問（○×${NOX}・選択式${NSEN}、×の2つ目から ${Q.length - NQ}）`);
