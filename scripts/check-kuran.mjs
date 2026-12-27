#!/usr/bin/env node
// delta sheet の空欄の言い方の検査（npm test で毎回かかる）。決まりは docs/question-rules.md。
// 当たったら、直すか、読んで問題なければ scripts/kuran-ok.mjs に理由を付けて足す。
import fs from 'fs';
import { kuran, TYPES } from './kuran.mjs';
import { OK, MADA } from './kuran-ok.mjs';

// 直す前に実際にあった文（PR 229〜235）。型 → [必ず当たる文, 直した文（当たってはいけない）]
const REI = {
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
const tameshi = Object.values(REI).flat().length * 2 + 1;

const file = process.argv[2] || new URL('../sheets.html', import.meta.url);
const src = fs.readFileSync(file, 'utf8'), at = src.indexOf('const SHEETS=');
const SHEETS = eval('(' + src.slice(at + 13, src.indexOf('\n};', at) + 2) + ')');
const list = [...OK, ...MADA], used = new Set();
let n = 0;
for (const k in SHEETS) SHEETS[k].secs.forEach((c, q) => {
  const T = c.items.map(x => x.s || x);
  T.forEach((t, i) => {
    n += (t.match(/\[\[/g) || []).length;
    for (const h of kuran(t, [c.h, c.w, ...T.filter((_, j) => j !== i)])) {
      const e = list.find(([s, a, part]) => s === k && a === h.a && t.includes(part));
      if (e) used.add(e);
      else bad.push(`${SHEETS[k].title} ${q + 1}-${i + 1}［${h.a}］${TYPES[h.type]}：${t}`);
    }
  });
});
for (const e of list) {
  if (!e[3]) bad.push(`一覧の行に理由がない：${e.join('／')}`);
  if (!used.has(e)) bad.push(`もう当たらない行が一覧に残っている（scripts/kuran-ok.mjs から消す）：${e.slice(0, 3).join('／')}`);
}
if (bad.length) {
  console.log(`FAIL check-kuran: ${bad.length}件`);
  bad.slice(0, 40).forEach(b => console.log('  ' + b));
  process.exit(1);
}
console.log(`PASS check-kuran: 空欄${n}（読んで通した ${OK.length}・直す予定 ${MADA.length}）、試しの文${tameshi}`);
