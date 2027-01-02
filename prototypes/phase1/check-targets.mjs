// 指で使う機械として画面を開き、触れる所が、どれも縦横 24 ピクセル以上かを調べる（UI-13、設計書 4.5・4.16、付録 B.12）。その間に、ほかのサイトと通信しないことも見る（GEN-03）
// 使い方: npx vite build && npx vite preview --port 4527 --strictPort --host 127.0.0.1 を動かしておき、 node prototypes/phase1/check-targets.mjs [何組目] [組の数]
// 見るもの: 2 つの言語、3 つの図、値の欄の 6 つ、切り替えの中で図が見せるもの、URL が読めないときの知らせ、手でコピーする欄、眺める画面、案内のすべての見出し
// 道具そのものを確かめるには、BREAK に CSS を書く。例: '[role=group]>button{line-height:1.2rem!important}'
import { launch } from './chrome.mjs';
const SITE = process.env.SITE ?? 'http://127.0.0.1:4527/', LEAST = 24;
const PHONES = [[430, 932], [390, 844], [844, 390], [360, 740], [740, 360], [320, 568], [568, 320], [767, 700], [1024, 543]];
process.env.TOUCH = '1'; const page = await launch(); let total = 0, bad = 0;
const probe = `(async () => {
  const all = (s, from = document) => [...from.querySelectorAll(s)].filter((e) => e.getClientRects().length > 0), rest = () => new Promise((ok) => setTimeout(ok, 40)), small = {}; let count = 0;
  const look = (scene) => { for (const e of all('button, select, input, a, [role=tab]', document.querySelector('dialog[open]') ?? document)) {
    const { width, height } = e.getBoundingClientRect(); count += 1;
    if (width < ${LEAST} - 0.01 || height < ${LEAST} - 0.01) small[(e.closest('label')?.firstElementChild ?? e).textContent.slice(0, 24) + ' ' + width.toFixed(1) + '×' + height.toFixed(1)] ??= scene; } };
  const each = async (find, then) => { for (let i = 0; i < find().length; i += 1) { if (find()[i].disabled) continue; find()[i].click(); await rest(); await then(i); } };
  const fold = all('.controls button[aria-expanded=false]')[0]; look('開いたとき'); const scenes = all('.notice').map(() => '知らせ'); if (fold) { fold.click(); await rest(); }
  if (!matchMedia('(pointer: coarse)').matches) return { count: 0, small: { '指で使う機械として開けていない': '' }, scenes: [] };
  const groups = (area) => all(area + ' [role=group]'), buttons = (area, n) => () => all('button', groups(area)[n]);
  await each(buttons('.figure', 0), async (i) => { look('図 ' + i); scenes.push('図'); if (groups('.figure').length > 1) await each(buttons('.figure', 1), (k) => { look('図 ' + i + ' の中 ' + k); scenes.push('図の中'); }); });
  await each(buttons('.values', 0), (i) => { look('値 ' + i); scenes.push('値'); });
  // コピーできなかったときの、手でコピーする欄。クリップボードには書かず、断られたことにする
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true });
  all('button').find((e) => e.nextElementSibling?.getAttribute('role') === 'status').click(); await rest(); look('手でコピー'); scenes.push(...all('.notice input').map(() => '手でコピー'));
  buttons('.figure', 0)()[0].click(); await rest(); const wide = all('button[aria-haspopup=dialog]');
  for (const n of wide.keys()) { all('button[aria-haspopup=dialog]')[n].click(); await rest(); look('窓 ' + n); scenes.push('窓'); await each(() => all('dialog[open] [role=tab]'), (i) => { look('案内 ' + i); scenes.push('案内'); }); document.querySelector('dialog[open]')?.close(); await rest(); }
  return { count, small, scenes };
})()`;
const [part, parts] = [process.argv[2] ?? 0, process.argv[3] ?? 1].map(Number), WANT = { 知らせ: 1, 図: 3, 図の中: 8, 値: 6, 手でコピー: 1, 窓: 2, 案内: 6 };
try { for (const [w, h] of PHONES.filter((_, i) => i % parts === part)) for (const language of ['ja', 'en']) {
  await page.size(w, h); await page.open(SITE); await page.run(`localStorage.setItem('array-lens-language', '${language}')`);
  await page.open('about:blank'); await page.open(`${SITE}#v=9`);
  if (process.env.BREAK) await page.run(`document.head.appendChild(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(process.env.BREAK)} })) && 0`);
  const { count, small, scenes } = await page.run(probe), found = Object.entries(small); total += count; bad += found.length;
  const tally = {}; for (const s of scenes) tally[s] = (tally[s] ?? 0) + 1;
  if (JSON.stringify(tally) !== JSON.stringify(WANT)) { bad += 1; console.log(`   場面の数が違う（あるはず: ${JSON.stringify(WANT)}）`); }
  console.log(`${w}×${h} ${language}: のべ ${count}、場面 ${JSON.stringify(tally)}`); for (const [what, where] of found) console.log(`   小さい: ${what}（${where}）`);
} const away = [...page.sites].filter((each) => each !== new URL(SITE).origin); bad += away.length;
  console.log(`のべ ${total}、小さいもの・違うもの ${bad}、読んだサイト ${[...page.sites].join('、')}`, page.errors); } finally { await page.close(); }
process.exitCode = bad + page.errors.length === 0 && total > 0 && page.sites.size > 0 ? 0 : 1;
