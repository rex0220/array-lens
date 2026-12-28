// 波の図の点滅を数える（設計書 付録 D）。WCAG 2.3.1 の「1 秒に 3 回まで」と比べる。
// 1 回の点滅 = 相対輝度が 0.1 以上 上がって下がる（または逆の）組。暗い側が 0.8 より下のとき。
import { launch } from './chrome.mjs';
const page = await launch(); await page.open(new URL('./layout.html', import.meta.url).href);
const out = await page.run(`(() => {
  const W = 540, H = 400, p = painterOf(W, H), lin = [...Array(256)].map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const lum = (d, i) => 0.2126 * lin[d[i]] + 0.7152 * lin[d[i + 1]] + 0.0722 * lin[d[i + 2]], rows = [];
  for (const [i, x] of E.EXPERIMENTS.entries()) for (const show of ['wave', 'mean']) {
    let s = E.openSession(x.state); const at = []; for (let r = 5; r < H; r += 10) for (let c = 5; c < W; c += 10) at.push((r * W + c) * 4);
    const low = at.map(() => 9), high = at.map(() => -9), dir = at.map(() => 0), n = at.map(() => 0);
    for (let k = 0; k <= 256; k += 2) { const { data } = p.paint(E.currentOf(s), { show, crest: true }); at.forEach((o, j) => { const v = lum(data, o); 
        if (dir[j] >= 0) { high[j] = Math.max(high[j], v); if (high[j] - v >= 0.1) { dir[j] = -1; n[j] += 1; low[j] = v; } }
        if (dir[j] <= 0) { low[j] = Math.min(low[j], v); if (v - low[j] >= 0.1) { dir[j] = 1; n[j] += 1; high[j] = v; } } }); s = E.play(s, 2, 1); }
    const per = n.map((v) => v / 2 / 4); const share = (hz) => (100 * per.filter((v) => v * hz > 3).length / per.length).toFixed(1) + '%';
    rows.push([x.id, show, '1 周期の点滅の最大 ' + Math.max(...per).toFixed(2), '平均 ' + (per.reduce((a, b) => a + b) / per.length).toFixed(2), '3 回を超える点の割合: 毎秒 1 周期 ' + share(1), '1.5 周期 ' + share(1.5), '2 周期 ' + share(2)].join(' / '));
  }
  return rows;
})()`); console.log(out.join('\n'), page.errors); await page.close();
