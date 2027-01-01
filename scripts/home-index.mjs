// トップページ（home.html）が使う索引 data/home.json を作る。
// 問題のファイル（全部で数MB）とシートの本体を読まずに、復習の数と×の残りを数えられるようにする。
// 正本は shaichi-ch1-2.html・data/q*.json・sheets.html。`npm run version:fix` が書き直し、`npm test` が一致を確かめる。
import {readFileSync, writeFileSync} from 'node:fs';
import vm from 'node:vm';

export const OUT = 'data/home.json';
const cut = (s, from, to) => { const i = s.indexOf(from); if (i < 0) throw new Error(`${from} が見つかりません`); return s.slice(i, s.indexOf(to, i) + to.length); };
const ev = (code, name) => vm.runInNewContext(`${code};${name}`);

export function buildIndex() {
  const app = readFileSync('shaichi-ch1-2.html', 'utf8'), sh = readFileSync('sheets.html', 'utf8');
  const B = ev(cut(app, 'const BOOKS=[', '}));'), 'BOOKS').filter((b) => b.ready);
  const goal = +app.match(/const GOAL=(\d+);/)[1];
  const books = B.map((b) => {
    const q = JSON.parse(readFileSync(`data/q${b.no}.json`, 'utf8')).q;
    return {no: b.no, mark: b.mark, ab: b.ab, key: b.key, field: b.field, ...(b.kw ? {kw: 1} : {}),
      end: Math.max(0, ...q.map((x) => +x.page || 0)),
      // 出題セットの問題だけ：[id, ページ, 章, 選択式なら1, ⑪が従う冊]
      q: q.filter((x) => !x.stock).map((x) => [x.id, x.page, x.ch, x.t === 'ox' ? 0 : 1, ...(x.sb ? [x.sb] : [])])};
  });
  const SHEETS = ev(cut(sh, 'const SHEETS={', '\n};'), 'SHEETS'), SB = ev(cut(sh, 'const BOOKS=[', '\n];'), 'BOOKS');
  const sheets = SB.flatMap((b) => b.items.filter(([k]) => SHEETS[k]).map(([k, n]) => {
    const secs = SHEETS[k].secs, c = {};
    const keys = secs.flatMap((x) => x.items.flatMap((i) => [...(typeof i === 'string' ? i : i.s).matchAll(/\[\[(.+?)\]\]/g)]
      .map(([, a]) => a + '#' + (c[a] = (c[a] || 0) + 1))));
    // 節ごとの [空欄の数, [始めのページ, 終わりのページ], …]。横断は冊がまたがるので、ページを持たせない
    const one = /^\d+$/.test(b.k);
    const sec = secs.map((x) => [x.items.reduce((a, i) => a + ((typeof i === 'string' ? i : i.s).match(/\[\[.+?\]\]/g) || []).length, 0),
      ...(one ? (String(x.p).match(/p\.[\d〜・、]+/g) || []).flatMap((p) => p.slice(2).split(/[・、]/).filter(Boolean).map((r) => { const [f, t] = r.split('〜').map(Number); return [f, t || f]; })) : [])]);
    return {k, n, b: one ? b.k.padStart(2, '0') : '', mark: b.n.slice(0, one ? 1 : 2), sec, keys};
  }));
  const rows = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
  return `{"goal":${goal},\n"books":${rows(books)},\n"sheets":${rows(sheets)}}\n`;
}
if (process.argv[1]?.endsWith('home-index.mjs')) {
  writeFileSync(OUT, buildIndex(), 'utf8');
  console.log(`${OUT} を書き直しました`);
}
