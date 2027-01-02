// 同じ冊の別のシートに、同じ論点の空欄の行があるかを見る部品（check-kuran.mjs が使う）。決まりは docs/question-rules.md の「delta sheet だけ」。
// 文を2文字ずつに分け、短い方の7割以上が相手にもあり、短い方の答えの語が全部相手にもあるとき、重なりとする。
const hadaka = s => s.replace(/（[^（）]*／[^（）]*）/g, '').replace(/\[\[|\]\]|[、。：・「」（）\s｜]/g, '');
const kumi = s => { const r = new Set(), t = hadaka(s); for (let i = 0; i < t.length - 1; i++) r.add(t.slice(i, i + 2)); return r; };
const kotae = s => [...s.matchAll(/\[\[(.+?)\]\]/g)].map(m => m[1]);

export const gyou = t => ({ t, a: kotae(t), g: kumi(t) });
export function kasanaru(x, y) {
  const [s, l] = x.g.size <= y.g.size ? [x, y] : [y, x];
  if (s.g.size < 8 || !s.a.length || !s.a.every(a => l.a.includes(a))) return false;
  return [...s.g].filter(b => l.g.has(b)).length >= s.g.size * .7;
}
