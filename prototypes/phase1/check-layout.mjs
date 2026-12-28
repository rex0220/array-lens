// 並びの見本（layout.html）を、窓 39 通りで調べる（設計書 付録 D）。Acoustic Lens の同じ道具から写して直した。
// 使い方: node prototypes/phase1/check-layout.mjs [何組目] [組の数] [文字の大きさ %]。6 組に分けて並べると早い
import { launch } from './chrome.mjs';
const SIZES = [[1920,1080],[1680,1050],[1440,900],[1366,768],[1366,650],[1280,800],[1280,720],[1280,600],[1200,600],[1199,680],[1180,820],[1024,768],[1024,680],[900,700],[820,1180],[768,1024],[768,680],[767,544],[767,543],[844,390],[740,360],[667,375],[640,360],[568,320],[480,544],[480,543],[480,320],[480,272],[479,544],[430,932],[390,844],[390,667],[390,544],[360,740],[320,568],[320,544],[390,500],[360,480],[320,480]];
const [part = 0, parts = 1, percent = 100] = process.argv.slice(2).map(Number);
const probe = `(() => {
  const NEED = { always: ['run', 'back', 'step', 'units', 's-angle', 's-phase', 'scene', 'figs', 'shows', 'big', 'story', 'tabs', 'vb', 'meters', 'clock'], more: ['speeds', 'reset', 's-spacing', 's-elements', 's-active', 's-look'], wide: ['m1', 'm2'] };
  const out = {}; let count = 0; const heights = {}; const big = ${percent > 100};
  const add = (what, where) => { (out[what] ??= []).push(where); }; const box = (e) => e.getBoundingClientRect();
  const promised = !big && (innerWidth >= 1200 ? innerHeight >= 600 : innerWidth >= 768 && innerHeight >= 680);
  const hit = (a, b, m = 1) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
  const SCENES = [[0, 'beam', {}], [1, 'null', { active: 3, unit: 'element' }], [2, 'side', {}], [3, 'beam', {}], [4, 'beam', { elapsed: 777 }], [4, 45, { wide: true }]];
  for (const lang of ['ja', 'en']) for (const [i, seen, more] of SCENES) for (const f of ['wave', 'pattern', 'arrows']) for (const now of ['values', 'each', 'change']) {
    open(i); look = seen; if (more.unit) unit = more.unit; if (more.active) session = E.changeActive(session, more.active); if (more.elapsed) session = E.play(session, more.elapsed, 1); if (more.wide) session = E.openSession({ setting: { elements: 12, spacing: 1.5, steer: { by: 'phase', phase: -179 } }, active: 12, tick: 63, switching: { from: { by: 'angle', angle: -59 }, elapsed: 1800 } });
    L = lang; fig = f; tab = now; draw(); count += 1; const at = [lang, i, more.wide ? 'wide' : '', f, now].join(' ');
    if (document.documentElement.scrollWidth > innerWidth) add('横にはみ出す ' + (document.documentElement.scrollWidth - innerWidth), at);
    const panels = [...document.querySelectorAll('header, #ops, .story, .figure, .minis > section, .metersp, .values')].filter((e) => box(e).width > 0);
    panels.forEach((a, k) => panels.slice(k + 1).forEach((b) => { if (hit(box(a), box(b))) add('欄が重なる ' + a.className + ' / ' + b.className, at); }));
    for (const e of [...panels, document.querySelector('#vb'), document.querySelector('#story')]) if (e.scrollWidth > e.clientWidth + 1) add('中身が横にはみ出す ' + (e.id || e.className) + ' ' + (e.scrollWidth - e.clientWidth), at);
    for (const e of document.querySelectorAll('.meters dd, .meters dt')) if (e.scrollWidth > e.clientWidth + 1) add('計測が切れる', at + ' ' + e.textContent);
    // 要る物が、見えているか。大きさがあり、横が窓の中にあること。狭い窓では「ほかの操作」を開いて、もう一度見る
    const wide = matchMedia('(min-width: 48rem)').matches, seenAll = (ids, what) => { for (const id of ids) { const b = box(document.getElementById(id)); if (b.width < 8 || b.height < 8 || b.left < -1 || b.right > innerWidth + 1) add(what + id, at); } };
    seenAll([...NEED.always, ...(wide ? [...NEED.more, ...NEED.wide] : ['more'])], '見えない ');
    if (!wide) { document.querySelector('#ops').classList.remove('closed'); seenAll(NEED.more, '開いても見えない '); const o = document.querySelector('#ops'); if (o.scrollWidth > o.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth) add('開くと横にはみ出す', at); document.querySelector('#ops').classList.add('closed'); }
    const m = document.querySelector('.metersp'); if (m.scrollHeight > m.clientHeight + 1) add('計測が縦に切れる', at);
    if (innerWidth < 768 && !big && ((innerWidth >= 480 && innerHeight >= 272) || innerHeight >= 544)) { const [a, b] = [box(document.querySelector('.story')), box(document.querySelector('.figure'))]; const d = Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top); if (d > innerHeight) add('解説と図が一度に入らない ' + Math.round(d - innerHeight), at); }
    if (box(document.querySelector('#big')).height < 110) add('図が小さすぎる ' + Math.round(box(document.querySelector('#big')).height), at);
    if (innerWidth >= 1200 && !big && box(document.querySelector('#ops')).height > 70) add('操作が 3 段になる', at);
    if (document.querySelector('.story').clientHeight < 60) add('解説がつぶれる', at);
    if (promised) { if (document.documentElement.scrollHeight > innerHeight + 1) add('約束した高さで送る ' + (document.documentElement.scrollHeight - innerHeight), at); for (const e of panels) if (box(e).bottom > innerHeight + 1) add('窓の外 ' + (e.id || e.className), at); }
    for (const svg of document.querySelectorAll('.box svg')) { const r = box(svg); if (r.width === 0) continue; const texts = [...svg.querySelectorAll('text')], boxes = texts.map(box);
      boxes.forEach((b, k) => { if (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 2) add('図の文字がはみ出す ' + svg.parentNode.id, at + ' ' + texts[k].textContent); boxes.slice(k + 1).forEach((c, j) => { if (hit(b, c, 2.5)) add('図の文字が重なる ' + svg.parentNode.id, at + ' ' + texts[k].textContent + ' × ' + texts[k + 1 + j].textContent); }); }); }
    if (i === 0 && f === 'wave' && now === 'values' && lang === 'ja') { const c = box(document.querySelector('#big canvas')); Object.assign(heights, { page: document.documentElement.scrollHeight, 波の図: Math.round(c.width) + '×' + Math.round(c.height), 小さい図: Math.round(box(document.querySelector('#m1')).height), 値: Math.round(box(document.querySelector('#vb')).height), 操作: Math.round(box(document.querySelector('#ops')).height) }); }
  }
  return { count, heights, out: Object.entries(out).map(([k, v]) => [k, v.length, v.slice(0, 3)]) };
})()`;
const page = await launch({ text: (16 * percent) / 100 }); let total = 0, bad = 0;
for (const [i, [w, h]] of SIZES.entries()) {
  if (i % parts !== part) continue;
  await page.size(w, h); await page.open(new URL('./layout.html', import.meta.url).href);
  const { count, heights, out } = await page.run(probe); total += count; console.log(`${w}×${h} ${JSON.stringify(heights)}`);
  for (const [k, n, v] of out) { bad += n; console.log(`   ${k}: ${n} 例 ${v.join(' | ')}`); }
}
console.log(`${total} 通り、見つかったもの ${bad}`, page.errors); await page.close();
