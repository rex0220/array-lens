// 製品の画面の、1 コマの時間（PRF-01、設計書 4.16、付録 B.12）。ビルドしたものを、公開する形（/array-lens/ の下）で配り、測る仕掛けを足す。
// ブラウザーで開くと、ひとりでに動いて測り、結果を画面とここに出す。1 回に 30 秒ほど。触らずに、窓を前に出したままにする。
// 使い方: VITE_BASE_PATH=/array-lens/ npx vite build --outDir <フォルダー>/array-lens のあと
//   node prototypes/phase1/time-frames.mjs <フォルダー>             配って待つ。出てくる URL を、測りたいブラウザーで開く（Ctrl+C で終わる）
//   node prototypes/phase1/time-frames.mjs <フォルダー> --lan       同じ Wi-Fi のスマートフォンからも開ける
//   node prototypes/phase1/time-frames.mjs <フォルダー> --chrome    画面なしの Chrome で測って終わる（DPR 1 と 2）
//   node prototypes/phase1/time-frames.mjs <フォルダー> --firefox <実行ファイル>   画面なしの Firefox で測って終わる
//   node prototypes/phase1/time-frames.mjs <フォルダー> --serve     仕掛けを足さずに配る（check-urls.mjs などに使う）
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { join, normalize } from 'node:path';
const [folder, mode, program] = process.argv.slice(2), PORT = Number(process.env.PORT ?? 4528), isPlain = mode === '--serve';
/**
 * 測る側。製品より先に動き、描き替えの頼みを包んで、仕事の時間を控える。画面は日本語で開く。
 * ドラッグは、本物と同じに、押してから離すまでを行う。押さえている間は、変えた分が記録の 1 件にまとまり、計算の量が違うため（1I-04）。
 * 仕事の時間は、描き替えと、その前に入力を受け取った時間の和。入力は、描き替えの外で受け取る
 */
function measure() {
  try { localStorage.setItem('array-lens-language', 'ja'); } catch { /* 保存できなければ、ブラウザーの言語のまま */ }
  let typed = 0; const typing = [], jobs = [], gaps = [], real = window.requestAnimationFrame.bind(window); let last = 0, wasHidden = document.hidden;
  document.addEventListener('visibilitychange', () => { wasHidden ||= document.hidden; });
  // React の描き直しは、直後のマイクロタスクで動くので、その後まで測る
  window.requestAnimationFrame = (f) => real((t) => { const a = performance.now(); f(t); queueMicrotask(() => queueMicrotask(() => { jobs.push(performance.now() - a + typed); typing.push(typed); typed = 0; if (last && t > last) gaps.push(t - last); last = t; })); });
  const rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), $ = (q) => [...document.querySelectorAll(q)];
  const put = (input, v) => { const a = performance.now(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(v)); input.dispatchEvent(new Event('input', { bubbles: true })); queueMicrotask(() => queueMicrotask(() => { typed += performance.now() - a; })); };
  const point = (input, type) => input.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, isPrimary: true }));
  const slider = (name) => $('label').find((l) => l.firstElementChild?.textContent === name && l.querySelector('input')).querySelector('input'), button = (name) => $('button').find((b) => b.firstChild?.textContent === name);
  const swing = (ms, each) => new Promise((ok) => { const end = performance.now() + ms; let n = 0; const go = () => { each(n); n += 1; if (performance.now() < end) real(go); else ok(); }; go(); });
  const at = (list, p) => { const s = [...list].sort((a, b) => a - b); return Math.round((s[Math.floor((s.length - 1) * p)] ?? 0) * 10) / 10; };
  const back = (n, low, high) => { const w = high - low; return low + Math.abs(((n + w) % (2 * w)) - w); }; // 行ったり来たり
  async function go() {
    await rest(500);
    const usual = []; await new Promise((ok) => { let before = 0; const step = (t) => { if (before) usual.push(t - before); before = t; if (usual.length < 40) real(step); else ok(); }; real(step); });
    wasHidden = document.hidden; // 描き替えが来たので、いまは見えている。ここから後に隠れたかを見る
    const pace = at(usual, 0.5), rows = [], take = (name) => { const [j, g] = [jobs.slice(5), gaps.slice(5)]; rows.push({ name, count: j.length, middle: at(j, 0.5), high: at(j, 0.95), most: at(j, 1), mean: Math.round((j.reduce((a, b) => a + b, 0) / j.length) * 100) / 100, typing: at(typing.slice(5), 0.5), gap: at(g, 0.5), late: g.filter((each) => each > pace * 1.5).length }); }, clear = () => { typing.length = jobs.length = gaps.length = 0; typed = last = 0; };
    const drag = async (name, each) => { const input = slider(name); point(input, 'pointerdown'); clear(); await swing(3500, (n) => put(input, each(n))); take(`${name}のドラッグ`); point(input, 'pointerup'); await rest(50); };
    const more = $('.controls button[aria-expanded=false]')[0]; if (more?.getClientRects().length > 0) { more.click(); await rest(100); } // 狭い窓の「ほかの操作」
    put(slider('素子の数'), 12); await rest(100);
    button('▶ Run').click(); await rest(200); clear(); await rest(2500); take('動いているだけ');
    await drag('位相差', (n) => back(n, -90, 90));
    await drag('間隔', (n) => Math.round(back(n, 25, 150)) / 100);
    put(slider('間隔'), 0.45); put(slider('目標の角度'), 45); button('周波数').click(); await rest(100);
    await drag('周波数', (n) => back(n, -20, 20));
    button('0% に戻す').click(); await rest(100);
    button('強さ').click(); await rest(100);
    await drag('端の強さ', (n) => back(n, 20, 100));
    button('100% に戻す').click(); await rest(100);
    button('集める').click(); put(slider('目標の角度'), 0); put(slider('間隔'), 0.6); await rest(100);
    await drag('集める距離', (n) => back(n, 4, 21));
    put(slider('集める距離'), 8); await rest(100);
    const near = async (name, each) => { await drag(name, each); rows.at(-1).name = `集めたまま、${name}のドラッグ`; };
    await near('目標の角度', (n) => back(n, -60, 60));
    await near('間隔', (n) => Math.round(back(n, 25, 150)) / 100);
    button('遠くに戻す').click(); await rest(100);
    put(slider('間隔'), 0.5); put(slider('位相差'), 0); await rest(100);
    button('切り替え').click(); await rest(100); button('切り替えて動かす').click(); await rest(50); clear(); await rest(5000); take('切り替えの途中');
    button('⏸ Pause')?.click(); // 窓が隠れると、製品が先に止めている。そのときは「途中で隠れた」と出る
    const report = { agent: navigator.userAgent, size: `${innerWidth}×${innerHeight}`, dpr: devicePixelRatio, pace, wasHidden, isFront: document.hasFocus(), clock: document.querySelector('.controls > p').textContent, rows };
    const sent = await fetch('/result', { method: 'POST', body: JSON.stringify(report) }).then((r) => r.ok, () => false);
    const box = document.createElement('pre'); box.style.cssText = 'position:fixed;inset:auto 0 0 0;margin:0;padding:12px;background:#fff;color:#000;font:14px/1.5 monospace;white-space:pre-wrap;z-index:9'; box.textContent = `測り終えました。${wasHidden ? '途中で窓が隠れたので、この結果は使えません。前に出したまま、読み直してください。' : ''}${sent ? '結果を送ったので、閉じてかまいません。' : ''}\n${rows.map((r) => `${r.name}: 中央 ${r.middle}・95% ${r.high}・最大 ${r.most} ms、遅れ ${r.late}/${r.count}`).join('\n')}`; document.body.append(box);
  }
  // Safari の stack には、理由の文が入らないので、別に送る
  window.addEventListener('load', () => void go().catch((error) => fetch('/result', { method: 'POST', body: JSON.stringify({ agent: navigator.userAgent, error: `${error} / ${error?.stack} / 隠れた: ${wasHidden} / 今のボタン: ${$('button').map((b) => b.firstChild?.textContent).join('、')}` }) })));
}
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8' };
const nameOf = (agent) => /Firefox\/[\d.]+/.exec(agent)?.[0] ?? /(?:Headless)?Chrome\/[\d.]+/.exec(agent)?.[0] ?? `Safari/${/Version\/([\d.]+)/.exec(agent)?.[1]}`;
let arrived = () => {};
const server = http.createServer(async (request, response) => {
  if (request.method === 'POST' && request.url === '/result') {
    let body = ''; for await (const each of request) body += each; response.end();
    const r = JSON.parse(body);
    if (r.error) console.log(`\n${nameOf(r.agent)}: 測れない ${r.error}`);
    else console.log(`\n${nameOf(r.agent)} ${r.size}、DPR ${r.dpr}、何もしないときのコマの間隔 ${r.pace} ms、負荷 ${os.loadavg()[0].toFixed(1)}${r.isFront ? '' : '、**前に出ていない**'}${r.wasHidden ? '、**途中で隠れた**' : ''}（終わりは ${r.clock}）\n${r.rows.map((e) => `  ${e.name}: 中央 ${e.middle}・95% ${e.high}・最大 ${e.most}・平均 ${e.mean} ms（うち入力の中央 ${e.typing}）／ コマの間隔 ${e.gap} ms、遅れ ${e.late}/${e.count}`).join('\n')}`);
    arrived(); return;
  }
  const path = normalize(new URL(request.url, 'http://x').pathname);
  if (!path.startsWith('/array-lens/')) { response.writeHead(404).end(); return; }
  try {
    const file = path.endsWith('/') ? `${path}index.html` : path; let data = readFileSync(join(folder, file));
    if (file.endsWith('/index.html') && !isPlain) data = data.toString().replace('<head>', `<head><script>(${measure})()</script>`);
    response.writeHead(200, { 'content-type': TYPES[file.split('.').at(-1)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
  } catch { response.writeHead(404).end(); }
});
await new Promise((ok) => server.listen(PORT, mode === '--lan' ? '0.0.0.0' : '127.0.0.1', ok));
const url = `http://127.0.0.1:${PORT}/array-lens/`, next = () => new Promise((ok, no) => { arrived = ok; setTimeout(() => no(new Error('90 秒待っても、結果が届かない')), 90_000).unref(); });
if (mode === '--chrome') {
  const { launch } = await import('./chrome.mjs'), page = await launch();
  try { for (const deviceScaleFactor of [1, 2]) { await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor, mobile: false }); const done = next(); await page.open(url); await done; } console.log(page.errors); } finally { await page.close(); }
  process.exit(0);
}
if (mode === '--firefox') {
  const profile = mkdtempSync(join(os.tmpdir(), 'al-firefox-')), child = spawn(program, ['--headless', '--no-remote', '--profile', profile, '--window-size', '1440,900', url], { stdio: 'ignore' });
  try { await next(); } finally { child.kill(); await new Promise((ok) => child.once('exit', ok)); rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  process.exit(0);
}
console.log(url, ...(mode === '--lan' ? Object.values(os.networkInterfaces()).flat().filter((each) => each.family === 'IPv4' && !each.internal).map(({ address }) => `http://${address}:${PORT}/array-lens/`) : []));
