// 共有 URL を、本物の Chrome で開く・コピーする（設計書 4.13・4.15・4.16、付録 B.10）。画面の外のことだけを見る。残りは tests/ui/share.test.tsx
// 使い方: npx vite build && npx vite preview --port 4527 --strictPort --host 127.0.0.1 を動かしておき、 node prototypes/phase1/check-share.mjs
// 機械のクリップボードには書かない。できたときは、書く文字を記録するだけのものに替え、断られるときは、Chrome の許可で断らせる
import { launch } from './chrome.mjs';
const url = process.env.URL_OF_PAGE ?? 'http://127.0.0.1:4527/';
const SWITCHING = 'v=1&e=switch-1&n=8&d=0.5&a=30&on=8&t=5&fa=0&k=133&look=zero&fig=pattern&tab=each&unit=sixteenth';
const page = await launch(); let bad = 0, count = 0;
const same = (name, got, wanted) => { count += 1; const [a, b] = [got, wanted].map((each) => JSON.stringify(each)); if (a !== b) { bad += 1; console.log(`✗ ${name}\n   ${a}\n   ${b}`); } else console.log(`✓ ${name}`); };
const run = (code) => page.run(`(async () => { const all = (q) => [...document.querySelectorAll(q)], named = (name) => all('button').find((b) => b.getAttribute('aria-label') === name || b.firstChild?.textContent === name), slider = (name) => all('label').find((l) => l.firstElementChild?.textContent === name && l.querySelector('input')).querySelector('input'), rest = (ms = 60) => new Promise((ok) => setTimeout(ok, ms));
  const seen = () => ({ experiment: document.querySelector('select').value, clock: document.querySelector('.controls > p').textContent, angle: slider('目標の角度').nextElementSibling.textContent, spacing: slider('間隔').nextElementSibling.textContent, figure: named('放射パターン').ariaPressed === 'true' ? 'pattern' : named('矢印の足し算').ariaPressed === 'true' ? 'arrows' : 'wave', hash: location.hash.slice(1), notice: document.querySelector('.notice')?.textContent ?? null, back: named('◀ Step Back').ariaDisabled !== 'true' });
  ${code} })()`);
const visit = async (hash = '') => { await page.open('about:blank'); await page.open(url + hash); };
const FRONT = { experiment: 'front-1', clock: '時刻 0.00 周期', angle: '0°', spacing: '0.50', figure: 'wave', hash: '', notice: null, back: false };
const OPENED = { experiment: 'switch-1', clock: '切り替えから 2.08 周期', angle: '+30°', spacing: '0.50', figure: 'pattern', hash: SWITCHING, notice: null, back: false };
try {
  await page.size(1366, 768); await visit(); await run(`localStorage.setItem('array-lens-language', 'ja')`);
  await visit(`#${SWITCHING}`); same('URL で開く', await run('return seen()'), OPENED);
  await run('location.reload()'); await new Promise((ok) => setTimeout(ok, 500)); same('読み直しても、同じ状態', await run('return seen()'), OPENED);
  same('進めると、`#` が消える。履歴の数は変わらない', await run(`const before = history.length; named('Step ▶').click(); await rest(); return [location.href, history.length - before]`), [url, 0]);
  await run('location.reload()'); await new Promise((ok) => setTimeout(ok, 500)); same('その後の読み直しは、「正面」の初め', await run('return seen()'), FRONT);
  same('動いている間に、`#` の後ろを替える', await run(`named('▶ Run').click(); await rest(300); location.hash = '${SWITCHING}'; await rest(); const one = seen(); await rest(300); return [one, seen().clock, named('▶ Run') !== undefined]`), [OPENED, OPENED.clock, true]);
  same('ブラウザーの「戻る」で、`#` が無い所へ', await run('history.back(); await rest(200); return seen()'), FRONT);
  same('ブラウザーの「進む」で、また開く', await run('history.forward(); await rest(200); return seen()'), OPENED);
  same('読めない URL に替えると、動いたまま知らせる', await run(`named('▶ Run').click(); await rest(300); location.hash = 'v=9'; await rest(); const { notice, figure, experiment } = seen(), one = document.querySelector('.controls > p').textContent; await rest(500); return [notice.includes('新しい版'), figure, experiment, named('⏸ Pause') !== undefined, document.querySelector('.controls > p').textContent !== one]`), [true, 'pattern', 'switch-1', true, true]);
  // 眺める
  same('「眺める」の間に替わると、終えてから開く。奥の画面が、また押せる', await run(`named('⏸ Pause').click(); await rest(); named('波の図').click(); await rest(); named('⛶ 眺める').click(); await rest(200); const isOpen = document.querySelector('dialog:modal') !== null; location.hash = 'v=1&e=steer-30-1&n=8&d=0.5&a=30&on=8&t=0'; await rest(200); const b = named('Step ▶').getBoundingClientRect(), hit = document.elementFromPoint(b.x + 5, b.y + 5); return [isOpen, document.querySelector('dialog') === null, seen().experiment, document.activeElement === named('⛶ 眺める'), hit === named('Step ▶')]`), [true, true, 'steer-30-1', true, true]);
  same('「眺める」の間に、読めない URL に替わっても、終えて知らせる', await run(`named('⛶ 眺める').click(); await rest(200); location.hash = 'v=8'; await rest(200); return [document.querySelector('dialog') === null, seen().experiment, seen().notice.includes('そのまま')]`), [true, 'steer-30-1', true]);
  same('知らせを閉じると、フォーカスが「URL をコピー」に移る', await run(`named('閉じる').click(); await rest(); return [seen().notice, document.activeElement === named('URL をコピー')]`), [null, true]);
  // 本物のマウスで、間隔をドラッグしている間に開く
  await visit(); const at = await run(`const b = slider('間隔').getBoundingClientRect(); return [b.x, b.y + b.height / 2, b.width]`), mouse = (type, part) => page.send('Input.dispatchMouseEvent', { type, x: at[0] + at[2] * part, y: at[1], button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await mouse('mousePressed', 0.3); await mouse('mouseMoved', 0.7); const dragged = await run('await rest(); return seen()');
  same('ドラッグで、間隔が動いている', [dragged.spacing !== '0.50', dragged.back, dragged.hash], [true, true, '']);
  await run(`location.hash = '${SWITCHING}'; await rest()`); await mouse('mouseMoved', 0.9); await mouse('mouseMoved', 0.2); await mouse('mouseReleased', 0.2);
  same('その間に開くと、残りのドラッグは効かない', await run('await rest(); return seen()'), OPENED);
  await mouse('mousePressed', 0.3); await mouse('mouseMoved', 0.6); await mouse('mouseReleased', 0.6); same('押し直せば、また動く。`#` も消える', await run(`await rest(); const { spacing, hash, back } = seen(); return [spacing !== '0.50', hash, back]`), [true, '', true]);
  // コピー
  await visit(`?from=note#${SWITCHING}`);
  same('コピーする文字と、「コピーしました」', await run(`const written = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => void written.push(text) } }); const b = named('URL をコピー'), width = b.getBoundingClientRect().width; b.click(); await rest(); const said = [document.querySelector('header [role=status]').textContent, b.getBoundingClientRect().width === width]; await rest(3200); return [written, ...said, document.querySelector('header [role=status]').textContent, location.href]`), [[`${url}#${SWITCHING}`], 'コピーしました', true, '', `${url}?from=note#${SWITCHING}`]);
  // 集めたまま（版 4、v1.5.0）: 開く、角度を替えてからコピーする、そのコピーを開く
  const NEAR = 'v=4&e=focus-1&n=12&d=0.6&r=8&a=0&on=12&t=0&show=mean&tab=focus', TURNED = NEAR.replace('a=0', 'a=-25');
  await visit(`#${NEAR}`); const spot = `return [slider('集める距離').nextElementSibling.textContent.replaceAll('\\u00a0', ' '), seen().angle, seen().hash, seen().notice]`;
  same('集めた URL を開く', await run(spot), ['8 波長', '0°', NEAR, null]);
  same('集めたまま角度を替えて、コピーする', await run(`const written = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => void written.push(text) } }); const s = slider('目標の角度'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(s, '-25'); s.dispatchEvent(new Event('input', { bubbles: true })); await rest(); named('URL をコピー').click(); await rest(); return written`), [`${url}#${TURNED}`]);
  await visit(`#${TURNED}`); same('コピーした URL を開く', await run(spot), ['8 波長', '−25°', TURNED, null]);
  await visit(); const { origin } = new URL(url); await page.send('Browser.setPermission', { origin, permission: { name: 'clipboard-write' }, setting: 'denied' });
  const denied = await run(`named('URL をコピー').click(); await rest(300); const field = document.querySelector('.notice input'); return field && [field.value, document.activeElement === field, getSelection().toString() === field.value, field.scrollLeft, document.querySelector('.notice p').textContent.length > 0]`);
  same('Chrome が断ると、URL の欄が出て、全部を選んである', denied, [`${url}#v=1&e=front-1&n=8&d=0.5&a=0&on=8&t=0`, true, true, 0, true]);
  if (process.env.SHOT) { await page.shot(`${process.env.SHOT}/share-manual.png`); await run(`location.hash = 'v=9'; await rest(200)`); await page.shot(`${process.env.SHOT}/share-problem.png`); await page.size(360, 740); await visit('#v=9'); await run('await rest(200)'); await page.shot(`${process.env.SHOT}/share-narrow.png`); }
  same('例外は 0', page.errors, []);
  console.log(`${count} 件、違うもの ${bad}`);
} finally { await page.close(); }
