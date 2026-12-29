// スマートフォンの条件（mobile、DPR 3、指）で、公開する形の画面を開き、指だけで操作する（設計書 4.16、付録 B.12）。本物のスマートフォンの代わりにはならない。
// 使い方: time-frames.mjs --serve で配っておき、 node prototypes/phase1/check-touch.mjs
import { launch } from './chrome.mjs';
const SITE = process.env.SITE ?? 'http://127.0.0.1:4528/array-lens/', page = await launch(), q = JSON.stringify; let good = 0, bad = 0;
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
const same = (what, now, want) => { if (q(now) === q(want)) good += 1; else { bad += 1; console.log(`✗ ${what}: ${q(now)}（あるはず: ${q(want)}）`); } };
const see = (code) => page.run(`(() => { const name = (e) => (e.getAttribute('aria-label') ?? e.firstChild?.textContent ?? '').trim(), all = (s) => [...document.querySelectorAll(s)], named = (n) => all('button').find((b) => (b.firstChild?.textContent === n || b.getAttribute('aria-label') === n) && b.getClientRects().length > 0), slider = (n) => all('label').find((l) => l.firstElementChild?.textContent === n && l.querySelector('input'))?.querySelector('input'), value = (n) => slider(n).nextElementSibling.textContent, middle = (e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }; ${code} })()`);
const touch = async (type, points) => { await page.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) }); await rest(16); };
const tap = async ([x, y]) => { await touch('touchStart', [[x, y]]); await touch('touchEnd', []); await rest(90); };
const drag = async ([x, y], [dx, dy], steps = 12) => { await touch('touchStart', [[x, y]]); for (let i = 1; i <= steps; i += 1) await touch('touchMove', [[x + (dx * i) / steps, y + (dy * i) / steps]]); await touch('touchEnd', []); await rest(250); };
/** 見える所まで送ってから、触れる */
const press = async (name) => { const at = await see(`const b = named(${q(name)}); if (!b) return null; b.scrollIntoView({ block: 'center' }); return middle(b)`); if (at === null) throw new Error(`無い: ${name}`); await rest(30); await tap(at); };
try {
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  for (const [width, height] of [[390, 844], [844, 390], [360, 740]]) {
    const at = `${width}×${height}`; await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 3, mobile: true });
    await page.open('about:blank'); await page.open(SITE); await see(`localStorage.setItem('array-lens-language', 'ja'); location.reload()`); await rest(700);
    same(`${at} 幅は端末の幅。横にはみ出さず、縮めて出ない`, await see(`return [innerWidth, document.documentElement.scrollWidth <= innerWidth, visualViewport.scale]`), [width, true, 1]);
    await see(`const b = all('.controls button[aria-expanded=false]')[0]; if (b?.getClientRects().length > 0) b.click()`); await rest(60);
    // 指で触れる所の大きさは、約束していないので、数えて出すだけ。24×24 より小さく、中心に置いた直径 24 の円が、ほかの的（小さければ、その円）に掛かるもの（WCAG 2.5.8 の数え方）
    const near = await see(`const t = all('button, select, input, a').filter((e) => e.getClientRects().length > 0).map((e) => { const b = e.getBoundingClientRect(); return { n: e.closest('label')?.firstElementChild?.textContent ?? name(e), small: b.width < 24 || b.height < 24, x: b.left + b.width / 2, y: b.top + b.height / 2, b }; }); return t.filter((e) => e.small && t.some((o) => o !== e && (Math.hypot(Math.max(o.b.left - e.x, 0, e.x - o.b.right), Math.max(o.b.top - e.y, 0, e.y - o.b.bottom)) < 12 || (o.small && Math.hypot(e.x - o.x, e.y - o.y) < 24)))).map((e) => e.n)`);
    console.log(`${at} 小さくて、隣に近い的: ${near.join('、') || '無し'}`);
    // つまみを、指で動かす。戻すのは 1 回
    const from = await see(`const i = slider('目標の角度'); i.scrollIntoView({ block: 'center' }); return middle(i)`); await rest(50);
    await drag(from, [40, 0]); const angle = parseInt(await see(`return value('目標の角度')`));
    same(`${at} つまみが、指に付いてくる`, angle > 5 && angle <= 60, true); await press('◀ Step Back'); same(`${at} 1 回で戻る`, await see(`return value('目標の角度')`), '0°');
    // 波の図。軽く触れると向きが替わる。縦に動かすとページが送られ、向きは替わらない
    const wave = await see(`const f = all('.figure [role=img], .figure')[0]; scrollTo(0, 0); return middle(f)`); await rest(60);
    const look = () => see(`return value('見る向き')`), before = await look();
    const canScroll = await see(`return document.documentElement.scrollHeight > innerHeight + 60`);
    await drag(wave, [0, -120]); same(`${at} 図の上で縦に動かすと、ページだけが送られる`, [await look(), !canScroll || (await see('return scrollY')) > 20], [before, true]);
    await see('scrollTo(0, 0)'); await rest(60); const box = await see(`const f = all('.figure [role=img], .figure canvas')[0].getBoundingClientRect(); return [f.left + f.width * 0.75, Math.min(f.top + f.height * 0.4, innerHeight - 8)]`); await tap(box);
    same(`${at} 図に触れると、見る向きが替わる`, (await look()) !== before, true);
    // 動かす、止める、眺める、戻る、案内
    await press('▶ Run'); await rest(400); await press('⏸ Pause'); same(`${at} 動いて、止まる`, await see(`return document.querySelector('.controls > p').textContent !== '時刻 0.00 周期' && named('▶ Run') !== undefined`), true);
    await press('⛶ 眺める'); await rest(200); same(`${at} 眺めるは、窓いっぱい`, await see(`const r = document.querySelector('dialog').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]`), [width, height]);
    await rest(3300); const out = await see(`const b = all('dialog button')[0]; return middle(b)`); await tap(out); same(`${at} 消えている「戻る」に触れると、初めは出すだけ`, await see(`return document.querySelector('dialog') !== null`), true); await tap(out); same(`${at} もう 1 回で、戻る`, await see(`return document.querySelector('dialog') === null`), true);
    await press('使い方'); const scrolled = await see(`const p = document.querySelector('[role=tabpanel]'); return middle(p)`); await drag(scrolled, [0, -100]); same(`${at} 案内の中身を、指で送れる`, await see(`return document.querySelector('[role=tabpanel]').scrollTop > 20`), true);
    await press('閉じる'); same(`${at} 案内が閉じる`, await see(`return document.querySelector('dialog') === null`), true);
    console.log(`${at} まで: 合ったもの ${good}、違ったもの ${bad}`);
  }
  console.log(page.errors);
} finally { await page.close(); }
process.exitCode = bad + page.errors.length === 0 ? 0 : 1;
