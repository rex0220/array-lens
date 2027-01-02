// 使い方の案内を、本物の Chrome で、キーと、マウスと、指で使う（HLP-01〜04、REL-04、設計書 4.14・5.4・5.5、付録 B.11・B.16）。並びは check-help.mjs。
// 1. 開く・閉じる・タブ・後ろ。2. 「はじめに」の 10 の手順を、案内の文から押すものの名前を読み、Tab と Enter と矢印のキーだけで通す。3. 8 つの実験の見どころを、画面から読み、書いてあるとおりに、キーだけで操作する。4. 「使われる所」の、9 つの「試す実験」も、同じように操作する。
// 使い方: check-screen.mjs と同じように配っておき、 node prototypes/phase1/check-guide.mjs [ja / en] [幅] [高さ]。つまみが畳まれる狭い窓（390 844）でも動かす
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { launch } from './chrome.mjs';
registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && existsSync(new URL(`${name}.ts`, context.parentURL)) ? `${name}.ts` : name, context) }); // src/ は、拡張子を省いて書いてある
const { TEXTS } = await import('../../src/text/index.ts');
const { HELP_TEXTS } = await import('../../src/text/help.ts');
const { GUIDES, FRONT_RUNNING, LACKS } = await import('../../tests/guides.ts'); // 設計書の文の写し
const [only, width = 1366, height = 768] = process.argv.slice(2), url = process.env.URL_OF_PAGE ?? 'http://127.0.0.1:4527/', q = JSON.stringify;
const page = await launch(); let bad = 0, good = 0;
const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
const same = (what, now, want) => { if (q(now) === q(want)) good += 1; else { bad += 1; console.log(`✗ ${what}: ${q(now)}（あるはず: ${q(want)}）`); } };
const KEYS = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
async function key(name, { shift = false, ms = 25 } = {}) {
  const code = name === ' ' ? 'Space' : name, text = name === 'Enter' ? '\r' : KEYS[name] === undefined || name === ' ' ? name : undefined;
  const event = { key: name, code, modifiers: shift ? 8 : 0, windowsVirtualKeyCode: KEYS[name] ?? 0 };
  await page.send('Input.dispatchKeyEvent', { type: text === undefined ? 'rawKeyDown' : 'keyDown', text, ...event });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', ...event }); await rest(ms);
}
const mouse = async (type, [x, y], more = {}) => { await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...more }); await rest(20); };
const drag = async (from, to) => { await mouse('mousePressed', from); await mouse('mouseMoved', to); await mouse('mouseReleased', to); await rest(50); };
/** ページの中で使う小さな道具 */
const TOOLS = `const seen = (e) => e.getBoundingClientRect().width > 0 && e.checkVisibility({ visibilityProperty: true }), name = (e) => (e.getAttribute('aria-label') ?? e.textContent).trim();
const mark = document.querySelector('header [aria-haspopup=dialog]'), dialog = document.querySelector('dialog'), panel = dialog?.querySelector('[role=tabpanel]');
const all = () => (document.body.innerText + ' ' + [...document.querySelectorAll('[aria-valuetext]')].map((e) => e.getAttribute('aria-valuetext')).join(' ')).replaceAll('\\u00a0', ' ');`;
const see = (code) => page.run(`(() => { ${TOOLS} ${code} })()`);
/** Tab だけで、その名前のものへ行く */
async function reach(name, inside = 'body') {
  for (let count = 0; count < 90; count += 1) {
    if (await see(`const e = document.activeElement; return e.closest(${q(inside)}) !== null && e !== document.body && (name(e) === ${q(name)} || e.firstChild?.textContent === ${q(name)} || (e.closest('label')?.textContent ?? '').startsWith(${q(name)}))`)) return;
    await key('Tab', { ms: 4 });
  }
  throw new Error(`Tab で行けない: ${name}`);
}
const press = async (name) => { await reach(name); if (await see(`return document.activeElement.getAttribute('aria-disabled') === 'true' || document.activeElement.disabled === true`)) throw new Error(`押せない: ${name}`); await key('Enter', { ms: 60 }); };
/** 実験を選ぶ。欄の上で、名前の初めの字を打つ。同じ字で始まる実験がほかにもあるときは、着くまで、tries 回まで打つ */
const choose = async (label, name, tries = 1) => { await reach(label, 'header'); let now; for (let i = 0; i < tries && now !== name; i += 1) { await key(name[0], { ms: 120 }); now = await see(`return document.activeElement.selectedOptions?.[0].textContent`); } if (now !== name) throw new Error(`選べない: ${name}（いま ${now}）`); };
const isOpen = () => see(`return dialog !== null && dialog.open`), reading = () => see(`return dialog === null ? null : [dialog.querySelector('[aria-selected=true]').textContent, Math.round(panel.scrollTop)]`), focused = () => see(`return document.activeElement === mark ? '?' : name(document.activeElement)`);
const clock = () => see(`return document.querySelector('.controls > p').textContent`);
/** 案内のほかの画面の文字と、つまみ */
const behind = () => see(`const root = document.body.cloneNode(true); root.querySelector('dialog')?.remove(); return root.textContent + [...document.querySelectorAll('input')].map((e) => e.value).join()`);
async function start(language) { await page.size(Number(width), Number(height)); await page.open('about:blank'); await page.open(url); await see(`document.querySelector('button[lang=${language}]').click(); Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } })`); /* 道具の間違いで「URL をコピー」を押しても、クリップボードに書かない */ await rest(100); await see(`document.activeElement.blur()`); }

async function useGuide(language) {
  const open = language === 'ja' ? '使い方' : await see(`return name(mark)`);
  await start(language);
  await reach(open);
  const first = await behind();
  await key('Enter', { ms: 80 });
  same('Enter で開く', await isOpen(), true);
  const tabs = await see(`return [...dialog.querySelectorAll('[role=tab]')].map(name)`);
  same('はじめのタブにフォーカス。枠が見える', [await focused(), await see(`return document.activeElement.matches(':focus-visible') && getComputedStyle(document.activeElement).outlineStyle !== 'none'`)], [tabs[0], true]);
  // Tab を続けて押しても、後ろへは行かない（ブラウザー自身の欄に出たときは、body になる）
  for (const shift of [false, true]) {
    const stops = []; for (let i = 0; i < 14; i += 1) { await key('Tab', { shift, ms: 5 }); stops.push(await see(`const e = document.activeElement; return e === document.body || e === dialog ? '-' : dialog.contains(e) ? (e.getAttribute('role') ?? e.tagName) : '後ろ ' + name(e)`)); }
    same('Tab で、案内の中だけを回る', [stops.some((each) => each.startsWith('後ろ')), [...new Set(stops)].filter((each) => each !== '-').sort()], [false, ['A', 'BUTTON', 'tab', 'tabpanel']]);
  }
  await reach(tabs[0], 'dialog');
  const visited = []; for (const each of ['ArrowRight', 'ArrowRight', 'End', 'ArrowRight', 'ArrowLeft']) { await key(each); visited.push(await focused()); }
  same('← → End で、タブが替わる', visited, [1, 2, 5, 0, 5].map((i) => tabs[i]));
  await key('Tab'); await key('PageDown', { ms: 400 });
  const at = await reading();
  same('中身を、キーで送れる', at[0] === tabs[5] && at[1] > 100, true);
  same('案内を使っても、後ろは変わらない', await behind(), first);
  await key('Escape', { ms: 60 });
  same('Esc で閉じ、? に戻る', [await isOpen(), await focused()], [false, '?']);
  await key(' ', { ms: 80 });
  same('Space で開くと、続きから', [await isOpen(), await reading(), await focused()], [true, at, tabs[5]]);
  await reach(await see(`return name([...dialog.querySelectorAll('button')].at(-1))`), 'dialog'); await key('Enter', { ms: 60 });
  same('「閉じる」で閉じ、? に戻る', [await isOpen(), await focused()], [false, '?']);

  // マウスと指。案内の外は、後ろの操作のボタンの上を選ぶ
  const spots = await see(`mark.click(); return null`) ?? await (async () => { await rest(80); return see(`const r = dialog.getBoundingClientRect(), inside = [r.left + r.width / 2, r.top + r.height / 2]; const over = [...document.querySelectorAll('button')].filter((e) => !dialog.contains(e) && seen(e)).map((e) => e.getBoundingClientRect()).map((b) => [b.left + b.width / 2, b.top + b.height / 2]).filter(([x, y]) => y > 0 && y < innerHeight && x > 0 && x < innerWidth && (x < r.left - 1 || x > r.right + 1 || y < r.top - 1 || y > r.bottom + 1)); return { inside, over, corner: [2, 2] }`); })();
  const outside = spots.over[0] ?? spots.corner;
  await drag(spots.inside, outside); same('中で押して外で離しても、閉じない', await isOpen(), true);
  await drag(outside, spots.inside); same('外で押して中で離しても、閉じない', await isOpen(), true);
  await drag(spots.inside, [spots.inside[0] + 60, spots.inside[1]]); same('中で文字を選んでも、閉じない', await isOpen(), true);
  for (const point of [outside, spots.corner]) { await drag(point, point); same('外を押すと閉じ、後ろのボタンは押されない', [await isOpen(), await behind(), await focused()], [false, first, '?']); await see(`mark.click()`); await rest(60); }
  const touch = async (from, to) => { await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from[0], y: from[1] }] }); await rest(30); if (from !== to) await page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: to[0], y: to[1] }] }); await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await rest(120); };
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await touch(spots.inside, spots.inside); same('指で中に触れても、閉じない', await isOpen(), true);
  await touch(outside, outside); same('指で外に触れると閉じ、後ろは変わらない', [await isOpen(), await behind()], [false, first]);
  await page.send('Emulation.setTouchEmulationEnabled', { enabled: false });

  // 動いている間と、アドレスの # の後ろ
  await see(`document.querySelector('.controls button').click()`); await rest(300); await see(`mark.click()`); await rest(60);
  // 波の絵を 5 コマごとに、時刻の文字を毎コマ見る（時刻は 1 秒に 5 回書き替わり、1 周期で元に戻る）
  const [waves, looks, times, frames] = await page.run(`new Promise((ok) => { let n = 0, looks = 0; const waves = new Set(), times = new Set(), end = performance.now() + 700; const go = () => { n += 1; times.add(document.querySelector('.controls > p').textContent); if (n % 5 === 0) { looks += 1; waves.add(document.querySelector('.figure canvas').getContext('2d').getImageData(200, 100, 20, 20).data.join()); } if (performance.now() < end) requestAnimationFrame(go); else ok([waves.size, looks, times.size, n]); }; requestAnimationFrame(go); })`);
  same('開いている間も、動きは止まらない', [looks > 3, waves === looks, times > 2], [true, true, true]);
  await see(`location.hash = 'v=1&e=wide-1&n=4&d=1.2&a=0&on=4&t=0'`); await rest(200);
  same('# が替わると、後ろだけが替わる', [await isOpen(), await see(`return document.querySelector('header select').value`), await see(`return document.querySelector('.meters').textContent.includes('10.9°')`)], [true, 'wide-1', true]);
  await key('Escape', { ms: 60 });
  console.log(`${language}: 開く・閉じる・タブ・後ろ（動いている間に案内を開いて、0.7 秒に ${frames} 回の描き替え）`);
}

async function followSteps(language) {
  await start(language); await see(`mark.click()`); await rest(80);
  const guide = await see(`return [...dialog.querySelectorAll('ol li')].map((li) => { const [action, result] = li.querySelectorAll('p'), strong = (e) => [...e.querySelectorAll('strong')].map((s) => s.textContent); return { action: action.textContent, names: strong(action), result: result.textContent, resultNames: strong(result), numbers: result.textContent.match(/[−+]?\\d[\\d.]*°/g) ?? [] }; })`);
  await key('Escape', { ms: 60 });
  // [ほかの操作] の中にあるものは、狭い窓では、先に開く
  await see(`const b = document.querySelector('.controls button[aria-expanded=false]'); if (b && seen(b)) b.click()`); await rest(60);
  const T = TEXTS[language], { controls: C, figures: { titles: F }, looks: { names: L } } = T, label = T.experiment;
  /** 押すものだけが、押す順に書いてある。labels は、押さずに読む名前 */
  const names = (i, wanted, labels = []) => { const found = guide[i].names.filter((each) => !labels.includes(each)); if (q(found) !== q(wanted)) throw new Error(`案内の順は ${q(found)}、押す順は ${q(wanted)}`); };
  const W = { steer: T.experiments['steer-30-1'], change: T.experiments['switch-1'], one: C.one, step: C.step, back: C.stepBack, arrows: F.arrows, beam: L.beam, zero: L.zero, pattern: F.pattern, angle: T.sliders.angle, run: C.run, pause: C.pause, reset: C.reset, gaze: T.gaze.open };
  const times = (i) => Number(/ (\d+) (?:回|times)/.exec(guide[i].action)[1]);
  const twice = async (n, name) => { for (let i = 0; i < n; i += 1) await press(name); };
  let early = '';
  const go = [
    async () => { names(0, [W.steer], [label]); await choose(label, W.steer); },
    async () => { names(1, [W.one]); await press(W.one); },
    async () => { names(2, [W.step]); for (let i = 0; i < times(2); i += 1) { await press(W.step); early += await see(`return all()`); } },
    async () => { names(3, [W.back, W.step]); const whole = await behind(); await press(W.back); const less = await behind(); await press(W.step); same('戻して進めると、同じ画面', [less === whole, await behind()], [false, whole]); },
    async () => { names(4, [W.arrows, W.beam]); await press(W.arrows); await press(W.beam); },
    async () => { names(5, [W.zero]); await press(W.zero); },
    async () => { names(6, [W.pattern, W.angle]); await press(W.pattern); await reach(W.angle); for (let i = 0; i < 15; i += 1) await key('ArrowRight', { ms: 8 }); await rest(100); },
    async () => { names(7, [W.change, W.run, W.pause], [label]); await choose(label, W.change); await press(W.run); await rest(2500); await press(W.pause); await rest(80); same('止めると、点線が出る', await see(`return document.querySelectorAll('.figure [data-part=front]').length`), 1); },
    async () => { names(8, [W.reset, W.step]); await press(W.reset); await twice(times(8), W.step); same('時刻が、押した回数の周期', (await clock()).replace(/[^\d.]/g, '').startsWith(String(times(8))), true); },
    async () => { names(9, [W.gaze]); const before = await clock(); await press(W.gaze); await rest(400); const r = await see(`const e = [...document.querySelectorAll('dialog, [role=dialog]')].find(seen)?.getBoundingClientRect(); return e ? [Math.round(e.width), Math.round(e.height)] : null`); same('窓いっぱい', r, [Number(width), Number(height)]); await key('Escape', { ms: 150 }); same('Esc で戻る', [await clock(), await see(`return [...document.querySelectorAll('dialog, [role=dialog]')].some(seen)`)], [before, false]); },
  ];
  same('手順の数', guide.length, go.length);
  for (const [i, { result, numbers }] of guide.entries()) {
    early = '';
    try { await go[i](); } catch (error) { bad += 1; console.log(`✗ ${language} ${i + 1}: ${error.message}`); break; }
    const now = `${early} ${await see(`return all()`)}`, missing = numbers.filter((n) => !now.includes(n));
    same(`${language} ${i + 1} の結果に書いた角度が、どれも画面に出る`, missing, []);
    console.log(`${language} ${i + 1}: ${await clock()}、${numbers.join('、') || '角度は無し'}${process.env.TALK ? `\n   案内: ${result}` : ''}`);
  }
}

/** 8 つの実験の見どころ（5.4・6.8・7.8・9.8）。文を画面から読み、書いてある回数と値のとおりに、キーだけで操作して、結果を見る */
async function followGuides(language) {
  await start(language);
  const T = TEXTS[language], { controls: C, sliders: S, meters: M } = T, N = T.experiments;
  const told = () => see(`return document.querySelector('.story [data-part=guide]')?.innerText.replaceAll('\\u00a0', ' ').replaceAll('\\u2060', '') ?? null`);
  const meter = (label) => see(`return [...document.querySelectorAll('.meters dt')].find((e) => e.textContent === ${q(label)}).nextElementSibling.textContent.replaceAll('\\u00a0', ' ')`);
  /** いまフォーカスのあるつまみの、横に書いた値 */
  const value = () => see(`return document.activeElement.closest('label').lastElementChild.textContent`);
  const slide = async (label, name, count) => { await reach(label); for (let i = 0; i < count; i += 1) await key(name, { ms: 3 }); await rest(80); };
  const count = async () => Number(/ (\d+) (?:回|times)/.exec(await told())[1]), isFolded = !(await see(`return seen([...document.querySelectorAll('label')].find((e) => e.textContent.startsWith(${q(S.spacing)})))`));
  const at = (id) => `${language} 見どころ ${N[id]}`;

  same(`${at('front-1')}: 出ている`, await told(), GUIDES['front-1'][language]);
  await press(C.run); await rest(1300);
  same(`${at('front-1')}: 動いている間`, await told(), FRONT_RUNNING[language]);
  await slide(S.angle, 'ArrowRight', 20);
  same(`${at('front-1')}: 目標の角度を動かすと、ビームの向きが変わり、見どころは消える`, [await meter(M.beam), await told()], ['+20°', null]);
  await press(C.pause); await slide(S.angle, 'ArrowLeft', 20);
  same(`${at('front-1')}: 戻すと、また出る`, await told(), GUIDES['front-1'][language]);

  await choose(T.experiment, N['steer-30-1']);
  same(`${at('steer-30-1')}: 出ている`, await told(), GUIDES['steer-30-1'][language]);
  const steps = await count(); await press(C.one);
  same(`${at('steer-30-1')}: 1 個では、ビームが無い`, [await meter(M.beam), await told()], [T.none, null]);
  const widths = []; for (let i = 0; i < steps; i += 1) { await press(C.step); widths.push(parseFloat(await meter(M.width))); }
  same(`${at('steer-30-1')}: 細くなり、30° へ向かう。終わると、また出る`, [widths.every((each, i) => i === 0 || each < widths[i - 1]), await meter(M.beam), await see(`return [...document.querySelectorAll('.controls label')].some((e) => e.textContent.includes('8/8'))`), await told()], [true, '+30°', true, GUIDES['steer-30-1'][language]]);

  await choose(T.experiment, N['wide-1']);
  same(`${at('wide-1')}: 畳まれている文は、狭い窓でだけ出る`, await told(), GUIDES['wide-1'][language] + (isFolded ? T.gap + LACKS.folded[language] : ''));
  same(`${at('wide-1')}: 別の向きにも出ている`, (await see(`return all()`)).includes('+56.4°'), true);
  if (isFolded) { await press(C.more); same(`${at('wide-1')}: 開くと、畳まれている文は消える`, await told(), GUIDES['wide-1'][language]); }
  const other = await meter(M.grating); await slide(S.spacing, 'ArrowLeft', 70);
  same(`${at('wide-1')}: 0.50 で、正面の 1 本だけ`, [await value(), await meter(M.beam), await meter(M.grating), other !== T.none, await told()], ['0.50', '0°', T.none, true, null]);

  await choose(T.experiment, N['cancel-1']);
  same(`${at('cancel-1')}: 正面で消えている`, [await told(), await meter(M.look)], [GUIDES['cancel-1'][language], T.zero]);
  await slide(S.phase, 'PageDown', 5);
  same(`${at('cancel-1')}: 0° に戻すと、正面がいちばん強い`, [await value(), await meter(M.beam), await meter(M.look), await told()], ['0°', '0°', '0.0 dB', null]);

  await choose(T.experiment, N['switch-1']);
  same(`${at('switch-1')}: 出ている`, await told(), GUIDES['switch-1'][language]);
  const periods = await count(); await press(C.step); same(`${at('switch-1')}: 進むと消える`, await told(), null);
  for (let i = 1; i < periods; i += 1) await press(C.step);
  same(`${at('switch-1')}: 点線が出て、向きは前と後の 2 つ`, [parseFloat((await clock()).replace(/[^\d.]/g, '')), await see(`return document.querySelectorAll('.figure [data-part=front]').length`), await meter(M.beam)], [8, 1, '0° → +30°']);
  await press(C.reset); same(`${at('switch-1')}: Reset で、また出る`, await told(), GUIDES['switch-1'][language]);
  await press(C.run); await rest(400); same(`${at('switch-1')}: 動かすと消える`, await told(), null); await press(C.pause);

  await choose(T.experiment, N['squint-1']);
  const squint = GUIDES['squint-1'][language] + (isFolded ? T.gap + LACKS.below[language] : '');
  same(`${at('squint-1')}: 出ている`, [await told(), await meter(M.beam)], [squint, '+45°']);
  const held = await meter(M.phase); await reach(T.frequency.slider, 'label'); /* 欄のボタンも、同じ名前 */ for (let i = 0; i < 20; i += 1) await key('ArrowRight', { ms: 3 }); await rest(80);
  same(`${at('squint-1')}: 位相差はそのままで、正面の側に寄る`, [await value(), await meter(M.phase), await meter(M.beam), await told()], ['+20%', held, '+36.1°', null]);
  await press(T.frequency.restore); same(`${at('squint-1')}: 0% に戻すと、また出る`, [await told(), await meter(M.beam)], [squint, '+45°']);

  await choose(T.experiment, N['taper-1']);
  const taper = GUIDES['taper-1'][language] + (isFolded ? T.gap + LACKS.below[language] : '');
  same(`${at('taper-1')}: 出ている`, [await told(), await meter(M.side), await meter(M.width)], [taper, '−12.8 dB', '12.8°']);
  await slide(T.strength.slider, 'ArrowLeft', 60);
  same(`${at('taper-1')}: 40% まで下げると、サイドローブが弱まり、ビームは太くなる。向きは変わらない`, [await value(), await meter(M.side), await meter(M.width), await meter(M.beam), await told()], ['40%', '−25.1 dB', '15.3°', '0°', null]);
  same(`${at('taper-1')}: 欄に、ビームの強さが出る`, (await see(`return [...document.querySelectorAll('.strength-values tbody tr')].map((e) => e.textContent.replaceAll('\u00a0', ' ')).join()`)).includes('−3.6 dB'), true);
  await press(T.strength.restore); same(`${at('taper-1')}: 100% に戻すと、また出る`, [await told(), await meter(M.side)], [taper, '−12.8 dB']);

  await choose(T.experiment, N['focus-1']);
  const gather = GUIDES['focus-1'][language] + (isFolded ? T.gap + LACKS.below[language] : ''), spot = () => see(`return [...document.querySelectorAll('.strength-values tbody tr')].slice(0, 2).map((e) => [...e.querySelectorAll('td')].map((td) => td.textContent.replaceAll('\u00a0', ' ')))`);
  same(`${at('focus-1')}: 出ている。まだ遠くで、値は無い`, [await told(), await spot()], [gather, [['—', '—'], ['—', '—']]]);
  await reach(T.focus.slider); const far = await value(); await slide(T.focus.slider, 'ArrowLeft', 13);
  same(`${at('focus-1')}: 8 波長にすると、その点の強さが、文の 2 つの値になり、遠くでは逆になる。輪が出て、見どころは消える`, [far, await value(), await spot(), await see(`return document.querySelectorAll('.figure [data-part=spot]').length`), await meter(M.beam), await told()], [T.far, T.wavelengths('8'), [['−10.0 dB', '0.0 dB'], ['0.0 dB', '−10.0 dB']], 1, '0°', null]);
  await press(T.focus.restore); same(`${at('focus-1')}: 遠くに戻すと、また出る`, [await told(), await spot()], [gather, [['—', '—'], ['—', '—']]]);
  console.log(`${language}: 8 つの見どころのとおりに操作した${isFolded ? '（つまみが畳まれる窓）' : ''}`);
}

/** 「使われる所」の「試す実験」（8.4）。動かすものと値を、画面の文から読み、キーだけで操作して、結果を見る */
async function followUses(language) {
  await start(language); await reach(await see(`return name(mark)`)); await key('Enter', { ms: 80 });
  const before = await behind(), tabs = await see(`return [...dialog.querySelectorAll('[role=tab]')].map(name)`);
  for (let i = 0; i < 4; i += 1) await key('ArrowRight');
  same(`${language} → を 4 回で、使われる所`, [await focused(), tabs.length], [HELP_TEXTS[language].tabs.uses, 6]);
  const attempts = await see(`return [...dialog.querySelectorAll('dd')].map((e) => e.querySelector('p:last-child')).filter(Boolean).map((e) => ({ text: e.textContent, names: [...e.querySelectorAll('strong')].map((s) => s.textContent) }))`);
  await key('Tab'); for (let i = 0; i < 12; i += 1) await key('PageDown', { ms: 60 }); await rest(300);
  same(`${language} 使われる所: キーだけで、終わりまで読める。後ろは変わらない`, [await see(`const e = dialog.querySelector('[role=tabpanel]'); return e.scrollTop + e.clientHeight >= e.scrollHeight - 2`), await behind()], [true, before]);
  await key('Escape', { ms: 60 });
  const T = TEXTS[language], { controls: C, sliders: S, meters: M, experiments: N } = T;
  const pick = async (name) => { await rest(1100); await choose(T.experiment, name, 7); }; // 続けて打つと、前に打った字とつなげて探される
  const meter = (label) => see(`return [...document.querySelectorAll('.meters dt')].find((e) => e.textContent === ${q(label)}).nextElementSibling.textContent.replaceAll('\\u00a0', ' ')`);
  const value = () => see(`return document.activeElement.closest('label').lastElementChild.textContent`);
  const at = (i) => `${language} 試す実験 ${i + 1}`, angles = (i) => attempts[i].text.match(/[+−]?\d[\d.]*°/g) ?? [];
  const names = (i, wanted) => same(`${at(i)}: 書いてある名前と順`, attempts[i].names, wanted);
  /** つまみを、文に書いた値まで、キーで動かす */
  const slideTo = async (wanted) => { await reach(S.angle); const sign = (text) => Number(text.replace('−', '-').replace(/[+°]/g, '')); for (let i = 0; i < 130 && (await value()) !== wanted; i += 1) await key(sign(await value()) < sign(wanted) ? 'ArrowRight' : 'ArrowLeft', { ms: 3 }); await rest(80); return value(); };
  same(`${language} 試す実験の数`, attempts.length, 9);

  names(0, [N['switch-1'], C.run]); await pick(N['switch-1']); const turning = await meter(M.beam);
  await press(C.run); for (let i = 0; i < 60 && (await meter(M.beam)) !== '+30°'; i += 1) await rest(1000);
  same(`${at(0)}: 切り替えが終わり、向きが替わる`, [turning, await meter(M.beam)], ['0° → +30°', '+30°']); await press(C.pause);

  names(1, [N['steer-30-1'], S.angle, M.width]); await pick(N['steer-30-1']);
  { const [, to, narrow, wide] = angles(1), from = await meter(M.width), level = await meter(M.look); same(`${at(1)}: 文の値まで動かすと、文の幅になり、強さは同じで、別の向きには出ない`, [from, await slideTo(to), await meter(M.width), await meter(M.beam), await meter(M.look), await meter(M.grating)], [narrow, to, wide, to, level, T.none]); }

  for (const i of [2, 3]) {
    names(i, [N['front-1'], S.angle, ...(i === 3 ? [N['focus-1'], T.focus.slider, T.far] : [])]); await pick(N['switch-1']); await pick(N['front-1']);
    for (const to of angles(i)) same(`${at(i)}: ${to} へ付いてくる`, [await slideTo(to), await meter(M.beam), await meter(M.grating)], [to, to, T.none]);
  }
  { // 超音波診断の続き。「集める距離」を、右の端の「遠く」から左へ、キーで動かす
    await pick(N['focus-1']); await reach(T.focus.slider); const first = await value(), steps = [];
    for (let i = 0; i < 17; i += 1) { await key('ArrowLeft', { ms: 60 }); steps.push(await see(`const [spot, , across] = [...document.querySelectorAll('.is-focus tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent.replaceAll('\\u00a0', ' '))); return [spot[0], spot[2], parseFloat(across[1])]`)); }
    same(`${at(3)}: 右の端の「遠く」から左へ動かすと、集める点はいつも 0.0 dB で、横に細くなっていく`, [first, steps.every(([name, strength]) => name === T.focus.spot && strength === '0.0 dB'), steps.every(([, , across], i) => i === 0 || across <= steps[i - 1][2]), steps.at(-1)[2] < steps[0][2] / 2], [T.far, true, true, true]);
  }
  const told = () => see(`return document.querySelector('.story [data-part=guide]')?.innerText.replaceAll('\\u00a0', ' ').replaceAll('\\u2060', '') ?? null`);
  for (const [i, id] of [[4, 'wide-1'], [5, 'taper-1'], [7, 'squint-1'], [8, 'cancel-1']]) { names(i, [N[id]]); await pick(N[id]); same(`${at(i)}: 選ぶと、見どころが続きを言う`, (await told())?.startsWith(GUIDES[id][language]), true); }
  names(6, [N['steer-30-1'], C.one, C.step]); await pick(N['steer-30-1']); await press(C.one);
  const widths = [await meter(M.width)]; for (let i = 0; i < 7; i += 1) { await press(C.step); widths.push(parseFloat(await meter(M.width))); }
  same(`${at(6)}: 足すたびに、細くなる`, [widths[0], widths.slice(1).every((each, i, all) => i === 0 || each < all[i - 1])], [T.unsure, true]);
  console.log(`${language}: 「使われる所」の、9 つの試す実験のとおりに操作した`);
}

try {
  for (const language of only ? [only] : ['ja', 'en']) { await start(language); await useGuide(language); await followSteps(language); await followGuides(language); await followUses(language); }
  for (const [file, words] of [['license.txt', ['MIT License']], ['third-party-licenses.md', ['react', 'react-dom', 'scheduler', 'MIT']], ['tailwindcss-license.txt', ['MIT License', 'Tailwind Labs']]]) {
    const text = await page.run(`fetch(new URL(${q(file)}, document.baseURI)).then(async (r) => r.ok ? r.text() : 'HTTP ' + r.status)`);
    same(`${file} が配られる`, words.filter((each) => !text.includes(each)), []);
  }
  same('ほかのサイトと通信しない', [...page.sites], [new URL(url).origin]);
  if (page.errors.length > 0) { bad += 1; console.log(page.errors); }
  console.log(`\n合ったもの ${good}、違ったもの ${bad}`);
} finally { await page.close(); }
