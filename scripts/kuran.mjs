// 空欄の言い方の検査（決まりは docs/question-rules.md）。
// 見つけるのは、言い方の形で拾える型だけ。何を答えるのか分からない空欄・論点でない空欄は、人が読んで確かめる。

// 「される／されない」のように、2つに1つを答える空欄
const HANTEI = /(する|しない|される|されない|できる|できない|なる|ならない|止まる|止まらない|ない|ある|よい|行う|行わない|行われる|行われない|含む|含まない|含める|含めない|要る|要らない|受ける|受けない|不要|必要)$|^(支給|不支給|対象|対象外)$/;
// 前の文と逆か同じかを、言い方が予告する語
const YOKOKU = /(が、|も$|も、|ても|でも|たら|なら$|なら、|なければ|ただし|しか|限り|にかかわらず)/;
const SHOW = /^[^［]*?（[^（）]*／[^（）]*）/;   // 選択肢を空欄の外に見せている

export const TYPES = {
  yokoku: '言い方から答えが分かる（決まり3）',
  chishiki: '知識がなくても入る（決まり2）',
  kiten: '時期の起点が空欄の外にある（決まり5）',
  hoka: '答えが同じ節のほかの所に見えている（決まり3）',
};

/** 1行（[[答え]] を含む文）の当たりを返す。rows は同じ節のほかの行と問いの文 */
export function kuran(line, rows = []) {
  const hits = [];
  const hide = t => t.replace(/\[\[.*?\]\]/g, '＿');
  for (const m of line.matchAll(/\[\[(.*?)\]\]/g)) {
    const a = m[1], before = hide(line.slice(0, m.index)), after = hide(line.slice(m.index + m[0].length));
    const bun = before.split('。').slice(before.endsWith('。') ? -2 : -1).join('。');   // 空欄のある文
    const add = type => hits.push({ type, a, line });
    if (!SHOW.test(after) && (HANTEI.test(a) && YOKOKU.test(bun) || /[てで]も./.test(a))) add('yokoku');   // 後ろは、答えの中に「でも」がある形
    if (/^(前|後|以前|以後|かかわらず.*|問わず|限らず)$/.test(a)) add('chishiki');
    if (/[たる][日月]の$/.test(before) && /^(翌|前)々?[日月]$/.test(a)) add('kiten');
    // 数字と「される／されない」は、偶然の重なりが多いので人が読む
    const seen = t => a.length > 2 && !/[\d,]/.test(a) && !HANTEI.test(a) && t.includes(a);
    const self = before + '＿' + after.replace(/（[^（）]*／[^（）]*）/g, '');
    if ([self, ...rows.map(hide)].some(seen)) add('hoka');
  }
  return hits;
}
