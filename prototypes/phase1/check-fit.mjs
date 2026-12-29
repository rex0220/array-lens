// 狭い窓で、解説と大きい図が一度に入るか（UI-01、設計書 4.5、付録 B.12）を、窓の大きさを細かく変えて、2 つの言語と 3 つの図で調べる。全部の場面は check-screen.mjs
// 使い方: check-screen.mjs と同じように配っておき、 node prototypes/phase1/check-fit.mjs。TOUCH=1 を付けると、指で使う機械として開く
import { launch } from './chrome.mjs';
const page = await launch(), out = {}; let n = 0, least = 1e9;
const W = [320, 328, 336, 344, 351, 352, 353, 360, 375, 390, 414, 430, 460, 479, 480, 520, 568, 640, 700, 767], H = [272, 300, 320, 360, 390, 430, 480, 520, 543, 544, 556, 568, 600, 640, 667, 700, 740, 800, 844, 932];
try { for (const lang of ['ja', 'en']) { await page.size(390, 844); await page.open('http://127.0.0.1:4527/'); await page.run(`document.querySelector('button[lang=${lang}]').click()`);
  for (const figure of [0, 1, 2]) { await page.run(`document.querySelectorAll('.figure [role=group]')[0].children[${figure}].click()`);
    for (const w of W) for (const h of H) { if (!((w >= 480 && h >= 272) || h >= 544)) continue; await page.size(w, h);
      const d = await page.run(`new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => { const a = document.querySelector('.story').getBoundingClientRect(), b = document.querySelector('.figure').getBoundingClientRect(); ok(innerHeight - (Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top))); })))`);
      n += 1; least = Math.min(least, d); if (d < 0) (out[`${lang} 図${figure}`] ??= []).push(`${w}×${h}:${d.toFixed(0)}`); } } }
  console.log(`${n} 通り、入らないもの ${Object.values(out).flat().length}、いちばん少ない余り ${least.toFixed(1)}`, JSON.stringify(out)); } finally { await page.close(); }
process.exitCode = n > 0 && Object.keys(out).length + page.errors.length === 0 ? 0 : 1;
