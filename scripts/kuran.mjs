// 空欄の言い方の検査（決まりは docs/question-rules.md）。
// 見つけるのは、言い方の形で拾える型だけ。何を答えるのか分からない空欄・論点でない空欄は、人が読んで確かめる。

// 「される／されない」のように、2つに1つを答える空欄
const HANTEI = /(する|しない|される|されない|できる|できない|なる|ならない|止まる|止まらない|ない|ある|よい|行う|行わない|行われる|行われない|含む|含まない|含める|含めない|要る|要らない|受ける|受けない|不要|必要)$|^(支給|不支給|対象|対象外)$/;
// 前の文と逆か同じかを、言い方が予告する語。「額が、」「者が、」のような名詞の後ろの「が、」は主語なので外す
const YOKOKU = /([るたいうくすむつだ]が、|も$|も、|ても|でも|たら|なら$|なら、|なければ|ただし|しか|限り|にかかわらず)/;
const SHOW = /^[^［]*?（[^（）]*／[^（）]*）/;   // 選択肢を空欄の外に見せている

export const TYPES = {
  narabi: '空欄が並んでいて、何を答えるのか分からない（決まり1）',
  bangou: 'ほかの行を番号で指していて、何のことか分からない（決まり1）',
  yokoku: '言い方から答えが分かる（決まり3）',
  chishiki: '知識がなくても入る（決まり2）',
  kiten: '時期の起点が空欄の外にある（決まり5）',
  hoka: '答えが同じ節のほかの所に見えている（決まり3）',
};

/**
 * 答えが、文の残りに見えているかを調べる。drill（check-questions.mjs）とシート（下の kuran）の両方が使う。
 * rest は、調べる空欄を □、ほかの空欄を ■ にした文
 */
export function mieru(ans, rest) {
  const out = [];
  const after = rest.slice(rest.indexOf('□') + 1);
  const restNo = rest.replace('□', '');
  if (/^\d+$/.test(ans)) {
    // 数字だけの答えは、直後の単位とあわせて文中に再登場したら漏れ（「65歳以上」と「65歳未満」）
    const unit = (after.match(/^[^\d、。（(■]/) || [''])[0];
    if (unit && restNo.includes(ans + unit)) out.push(`答え「${ans}${unit}」が文中にもある`);
  } else if (ans.length >= 2) {
    // 主体名などは部分一致でも漏れる（「市町村」と「市町村長」、「都道府県」と「当該都道府県内」）
    if (restNo.includes(ans)) out.push(`答え「${ans}」が文中にもある`);
  }
  // 「N期／N回」は、列挙された項目を数えれば答えが出る
  const cm = ans.match(/^(\d+)(期|回)$/);
  if (cm) {
    for (const m of restNo.matchAll(/(?:[^、。]{1,8}、)+[^、。]{1,8}?及び[^、。の]{1,8}/g)) {
      // 「児童手当は、毎年2月、4月…及び12月」の先頭の「児童手当は」のような別物を数えないよう、
      // 末尾の項目と同じ字で終わる項目だけを、後ろから数える
      const items = m[0].split(/、|及び/);
      const tail = items[items.length - 1].slice(-1);
      let n = 0;
      for (let j = items.length - 1; j >= 0 && items[j].endsWith(tail); j -= 1) n += 1;
      if (n === Number(cm[1])) out.push(`「${ans}」は列挙（${m[0]}）を数えれば分かる`);
    }
  }
  return out;
}

/** 1行（[[答え]] を含む文）の当たりを返す。rows は同じ節のほかの行と問いの文 */
export function kuran(line, rows = []) {
  const hits = [];
  const hide = t => t.replace(/\[\[.*?\]\]/g, '＿');
  for (const m of line.matchAll(/\[\[(.*?)\]\]/g)) {
    const a = m[1], before = hide(line.slice(0, m.index)), after = hide(line.slice(m.index + m[0].length));
    const bun = before.split('。').slice(before.endsWith('。') ? -2 : -1).join('。');   // 空欄のある文
    const add = type => hits.push({ type, a, line });
    if (/^の?\[\[/.test(line.slice(m.index + m[0].length).replace(/^(<[^>]*>)+/, ''))) add('narabi');   // 次の空欄との間に何も無いか、「の」だけ
    if (/[0-9０-９一二三四五六七八九十]+(行目|つ目の(条件|要件|行|場合|者))/.test(line)) add('bangou');
    if (!SHOW.test(after) && (HANTEI.test(a) && YOKOKU.test(bun) || /[てで]も./.test(a))) add('yokoku');   // 後ろは、答えの中に「でも」がある形
    if (/^(前|後|以前|以後|かかわらず.*|問わず|限らず)$/.test(a)) add('chishiki');
    if (/[たる][日月]の$/.test(before) && /^(翌|前)々?[日月]$/.test(a)) add('kiten');
    // 同じ文の中は drill と同じ部品で、ほかの文・行は3字以上の答えだけを見る（短い答えと数字は偶然の重なりが多い）
    const mask = s => s.replace(/\[\[.*?\]\]/g, '■').replace(/（[^（）]*／[^（）]*）/g, '');
    const mae = mask(line.slice(0, m.index)).split('。').pop(), ato = mask(line.slice(m.index + m[0].length)).split('。')[0];
    const far = a.length > 2 && !/[\d,]/.test(a) && !HANTEI.test(a);
    if (mieru(a, mae + '□' + ato).length || far && [mask(line), ...rows.map(mask)].some(t => t.includes(a))) add('hoka');
  }
  return hits;
}
