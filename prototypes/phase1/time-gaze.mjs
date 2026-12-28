// 「眺める」の 1 コマの時間（設計書 付録 D）。12 素子、切り替えの途中。画面なしの Chrome
import { launch } from './chrome.mjs';
const page = await launch(); await page.size(1440, 900);
for (const dots of ['540x400', '810x600', '1080x800']) {
  await page.open(`${new URL('./layout.html', import.meta.url).href}?dots=${dots}`);
  console.log(dots, await page.run(`(() => { gazeStart(330); gazing = false; const all = []; for (let i = 0; i < 240; i += 1) { const a = performance.now(); gazePlay(1); all.push(performance.now() - a); } all.sort((a, b) => a - b); return '中央 ' + all[120].toFixed(1) + ' ms、95% ' + all[228].toFixed(1) + ' ms、最大 ' + all[239].toFixed(1) + ' ms'; })()`));
}
console.log(page.errors); await page.close();
