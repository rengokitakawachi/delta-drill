#!/usr/bin/env node
// delta sheet と drill の選択式の、空欄の言い方の検査（npm test で毎回かかる）。決まりは docs/question-rules.md。
// 当たったら、直すか、読んで問題なければ scripts/kuran-ok.mjs に理由を付けて足す。
import fs from 'fs';
import { kuran, mieru, TYPES } from './kuran.mjs';
import { OK, MADA, KASANARI } from './kuran-ok.mjs';
import { gyou, kasanaru } from './kasanari.mjs';

// 直す前に実際にあった文（PR 229〜235）。型 → [必ず当たる文, 直した文（当たってはいけない）]
const REI = {
  narabi: [
    ['死亡の当時胎児だった子が生まれたら、[[将来に向かって]][[生計を維持]]されていたとみなす', '死亡の当時胎児だった子が生まれたら、死亡した者に[[生計を維持]]されていたとみなす。その効力が生じるのは[[将来に向かって]]（将来に向かって／死亡の時にさかのぼって）'],
    ['[[厚生労働大臣]]の[[認可]]があった日に成立する', '成立する日：[[厚生労働大臣の認可]]があった日'],
  ],
  bangou: [
    ['2行目の加入員となった日に、辞退の申出をしたと[[みなす]]', '[[国民年金基金]]の加入員（加入員となった日に、辞退の申出をしたと[[みなす]]）'],
    ['3つ目の条件に、過去の求職活動の結果を待っている場合：[[含む]]（含む／含まない）', '過去の求職活動の結果を待っていただけの者：完全失業者に[[含む]]（含む／含まない）'],
  ],
  yokoku: [
    ['振替加算は繰下げ受給から行われるが、[[増額されない]]', '振替加算は繰下げ受給から行われる。その額は[[増額されない]]（増額される／増額されない）'],
    ['生計を維持する配偶者や子がいても、加算は[[行われない]]', '生計を維持する配偶者や子がいる場合の加算：[[行われない]]（行われる／行われない）'],
    ['配偶者と離婚しても、支給停止[[されない]]', '配偶者と離婚した場合：[[支給停止されない]]（支給停止される／支給停止されない）'],
    ['妻が遺族基礎年金を受けたことがあっても支給[[される]]', '遺族基礎年金を受けたことがある妻：[[支給される]]（支給される／支給されない）'],
    ['付加保険料を納めていても加算[[されない]]', '納めた付加保険料の分：[[加算されない]]（加算される／加算されない）'],
    ['厚年の脱退一時金を受けられる者も、要件を満たせば[[請求できる]]', '厚年の脱退一時金を受けられる者による、国年の脱退一時金の請求：[[できる]]（できる／できない）'],
    ['[[加給年金額]]は調整の対象外。ただし全部停止なら[[支給されない]]', '[[加給年金額]]は調整の対象外'],
    ['妻が旧姓に戻って実家に復籍しても[[失権しない]]', '妻が旧姓に戻って実家に復籍した場合：[[失権しない]]（失権する／失権しない）'],
    ['労務可能でも、現実に労務に就かなければ[[支給]]', '労務可能だが、現実に労務に就いていない場合：[[支給される]]（支給される／支給されない）'],
    ['請求は[[65]]歳に達した日[[以後でもできる]]。', '65歳に達した日以後の請求：[[できる]]（できる／できない）。'],
    ['出産が予定日より遅れたら、遅れた期間も[[支給]]。', '予定日より10日遅れて出産した場合（単胎）、産前の支給は[[52]]日。'],
    ['平成[[19]]年4月1日以後の離婚等が対象（それ前の婚姻期間も[[含む]]）', '平成[[19]]年4月1日以後の離婚等が対象。それ前の婚姻期間は[[含む]]（含む／含まない）'],
  ],
  chishiki: [
    ['受給権を得た[[後]]に子を持っても加算される（増額改定）', '受給権を取得した後に子を有するに至った場合、その子の分は[[加算される]]（加算される／加算されない）'],
    ['基本年金額＝[[780,900]]円×改定率（期間の長短に[[かかわらず]]定額）', '基本年金額＝[[780,900]]円×改定率（期間の長短にかかわらず定額）'],
    ['被保険者期間の長短に[[かかわらず定額]]', '被保険者期間の長短にかかわらず定額'],
    ['障害認定日の属する月[[後]]の期間は計算に入れない', '年金額の計算に入れる期間は、[[障害認定日の属する月]]まで'],
  ],
  kiten: [
    ['申出をした月の[[翌月]]から支給', '申出をした[[月の翌月]]から支給'],
    ['65歳に達した日の[[前日]]に', '65歳に達した[[日の前日]]に'],
    ['初診日の属する月の[[前々月]]までの被保険者期間', '初診日の属する[[月の前々月]]までの被保険者期間'],
    ['任意脱退は、認可があった日の[[翌日]]に消滅', '任意脱退は、認可があった[[日の翌日]]に消滅'],
  ],
};
const HOKA = ['休業1日につき[[給付基礎日額]]の100分の[[60]]', ['休業特別支給金（給付基礎日額の100分の[[20]]）']];

const bad = [];
for (const type in REI) for (const [mae, ato] of REI[type]) {
  if (!kuran(mae).some(h => h.type === type)) bad.push(`検査の試し：当たるはずの文に当たらない（${TYPES[type]}）：${mae}`);
  const h = kuran(ato); if (h.length) bad.push(`検査の試し：直した文に当たる（${TYPES[h[0].type]}）：${ato}`);
}
if (!kuran(...HOKA).some(h => h.type === 'hoka')) bad.push('検査の試し：ほかの行に見えている答えに当たらない');
// 答えが文の残りに見えている型（drill の選択式と共通の部品）。□ が調べる空欄
const MIERU = [
  ['6期', '児童手当は、毎年2月、4月、6月、8月、10月及び12月の□に支払う', true],
  ['65', '□歳以上の者と、40歳以上65歳未満の者', true],
  ['市町村', '□に置く。委員は、市町村長が任命する', true],
  ['申請のあった日', '申請のあった日から30日以内に、□にさかのぼる', true],
  ['都道府県', '□は、当該都道府県内の事業を行う', true],
  ['10円', '5円以上10円未満は□に切上げ', true],
  ['65', '□歳以上の者と、40歳以上の者', false],
  ['3回', '毎年2月及び8月の□', false],
];
for (const [a, t, ataru] of MIERU) if ((mieru(a, t).length > 0) !== ataru) bad.push(`検査の試し：${ataru ? '当たるはずの文に当たらない' : '当たらないはずの文に当たる'}（答え「${a}」）：${t}`);
// 名詞の後ろの「が、」は主語なので当てない。逆接の「が、」には当てる
const GA = [
  ['賃金の額が、100分の80以上であるときは[[支給されない]]', false],
  ['被保険者が、故意に事故を起こしたときは[[行わない]]', false],
  ['加算は繰下げ受給から行われるが、[[増額されない]]', true],
  ['請求はできるが、加算は[[行われない]]', true],
  ['受給権はあったが、支給は[[されない]]', true],
];
for (const [t, ataru] of GA) if (kuran(t).some(h => h.type === 'yokoku') !== ataru) bad.push(`検査の試し：${ataru ? '当たるはずの文に当たらない' : '当たらないはずの文に当たる'}：${t}`);
// 別のシートとの重なり。当たる組と、論点が違うので当てない組
const KASA = [
  ['[[同一の保険者]]から、受けられるはずだった期間', '[[同一の保険者]]から、受けられるはずだった期間', true],
  ['大学等の設置者で、その学生の申請をする者：[[学生納付特例事務法人]]。できるのは申請だけで、保険料の納付はできない', '学生納付特例の申請を代わりにする者：[[学生納付特例事務法人]]（大学等の設置者）。できるのは申請だけで、保険料の納付はできない', true],
  ['死亡の当時、死亡した者に[[生計を維持]]されていた配偶者又は子', '離婚の届出をした日から[[2年]]以内に請求する', false],
  ['老齢基礎年金を繰り上げても、振替加算は[[65]]歳から', '老齢基礎年金を繰り上げても、振替加算は[[増額]]されない', false],
];
for (const [a, b, ataru] of KASA) if (kasanaru(gyou(a), gyou(b)) !== ataru) bad.push(`検査の試し：${ataru ? '当たるはずの組に当たらない' : '当たらないはずの組に当たる'}（重なり）：${a}`);
const tameshi = Object.values(REI).flat().length * 2 + 1 + MIERU.length + GA.length + KASA.length;

const file = process.argv[2] || new URL('../sheets.html', import.meta.url);
const src = fs.readFileSync(file, 'utf8'), at = src.indexOf('const SHEETS=');
const SHEETS = eval('(' + src.slice(at + 13, src.indexOf('\n};', at) + 2) + ')');
// 節のグラフの題・背景・出所。答えが見えていないかを、行と同じように見る
const fa = src.indexOf('const FIGS=');
const FIGS = fa < 0 ? {} : eval('(' + src.slice(fa + 11, src.indexOf('\n};', fa) + 2) + ')');
const list = [...OK, ...MADA], used = new Set();
let n = 0;
for (const k in SHEETS) SHEETS[k].secs.forEach((c, q) => {
  const T = c.items.map(x => x.s || x), f = FIGS[c.fig];
  if (c.fig && !f) bad.push(`${SHEETS[k].title} ${q + 1}：グラフ ${c.fig} が無い`);
  const zu = f ? [f.t, f.u, ...f.bg, f.src] : [];
  T.forEach((t, i) => {
    n += (t.match(/\[\[/g) || []).length;
    for (const h of kuran(t, [c.h, c.w, ...zu, ...T.filter((_, j) => j !== i)])) {
      const e = list.find(([s, a, part]) => s === k && a === h.a && t.includes(part));
      if (e) used.add(e);
      else bad.push(`${SHEETS[k].title} ${q + 1}-${i + 1}［${h.a}］${TYPES[h.type]}：${t}`);
    }
  });
});
// 語呂は空欄の名前（答えの語#何回目か）で持つ。答えの語を替えて、行き先が無くなっていないか
const cutTo = (h, e) => { const i = src.indexOf(h); return src.slice(i, src.indexOf(e, i) + e.length); };
const namer = eval(`(()=>{${cutTo('const GONE=', 'return k}};')}return namer})()`), GORO = eval(`(()=>{${cutTo('const GORO=', '\n};')}return GORO})()`);
for (const k in GORO) {
  const nm = namer(k), K = (SHEETS[k]?.secs || []).flatMap(c => c.items.flatMap(x => [...(x.s || x).matchAll(/\[\[(.+?)\]\]/g)].map(m => nm(m[1]))));
  for (const a in GORO[k]) if (!K.includes(a)) bad.push(`語呂の行き先の空欄が無い：${k} ${a}`);
}
// 同じ冊の別のシートとの重なり（横断は、比べるために同じ値を並べるので外す）
const ba = src.indexOf('const BOOKS='), BOOKS = eval(src.slice(ba + 12, src.indexOf('\n];', ba) + 2));
const usedK = new Set(), moji = t => t.replace(/\[\[|\]\]/g, '');
for (const b of BOOKS.filter(b => /^\d+$/.test(b.k))) {
  const R = b.items.flatMap(([k]) => (SHEETS[k]?.secs || []).flatMap((c, q) => c.items.map((x, i) => ({ k, w: `${SHEETS[k].title} ${q + 1}-${i + 1}`, ...gyou(x.s || x) }))));
  R.forEach((x, i) => R.slice(i + 1).forEach(y => {
    if (x.k === y.k || !kasanaru(x, y)) return;
    const e = KASANARI.find(([ks, go]) => [x.k, y.k].every(k => ks.split(' ').includes(k)) && [x, y].every(r => moji(r.t).includes(go)));
    if (e) usedK.add(e);
    else bad.push(`重なり（どちらかのシートにまとめる）：${x.w}「${x.t}」と ${y.w}「${y.t}」`);
  }));
}
for (const e of KASANARI) {
  if (!e[2]) bad.push(`重なりの一覧の行に理由がない：${e.join('／')}`);
  if (!usedK.has(e)) bad.push(`もう重ならない行が一覧に残っている（scripts/kuran-ok.mjs から消す）：${e.slice(0, 2).join('／')}`);
}
// drill の選択式（控えも）。答えがほかの所に見えている型は、一緒に空ける組まで見る check-questions.mjs がかける。
// 空欄が並ぶ型は、アプリが並んだ2つを同時に空けないので当てない（shaichi-ch1-2.html の senNg）。
// ⑪キーワードは用語を1つ答える形で、言い方の型が無いので外す
let d = 0;
const dir = new URL('../data/', import.meta.url);
for (const f of process.argv[2] ? [] : fs.readdirSync(dir).filter(f => /^q\d+\.json$/.test(f) && f !== 'q11.json').sort()) {
  for (const q of JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')).q) if (q.t === 'sen') {
    const t = q.text.replace(/【(.+?)】/g, (_, x) => `[[${x.split('|')[0]}]]`);
    d += (t.match(/\[\[/g) || []).length;
    for (const h of kuran(t).filter(h => h.type !== 'hoka' && h.type !== 'narabi')) {
      const e = list.find(([s, a, part]) => s === q.no && a === h.a && t.includes(part));
      if (e) used.add(e);
      else bad.push(`${q.no}［${h.a}］${TYPES[h.type]}：${t}`);
    }
  }
}
for (const e of list) {
  if (!e[3]) bad.push(`一覧の行に理由がない：${e.join('／')}`);
  if (!used.has(e) && !(process.argv[2] && /^\d/.test(e[0]))) bad.push(`もう当たらない行が一覧に残っている（scripts/kuran-ok.mjs から消す）：${e.slice(0, 3).join('／')}`);
}
if (bad.length) {
  console.log(`FAIL check-kuran: ${bad.length}件`);
  bad.slice(0, 40).forEach(b => console.log('  ' + b));
  process.exit(1);
}
console.log(`PASS check-kuran: シートの空欄${n}・選択式の空欄${d}（読んで通した ${OK.length}・直す予定 ${MADA.length}）、重なりを残す組${KASANARI.length}、試しの文${tameshi}`);
