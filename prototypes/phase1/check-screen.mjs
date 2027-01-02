// 製品の画面の並びを、2 つの言語と、窓 40 通りで調べる（設計書 4.5・4.16・5.7、付録 B.6〜B.11・C.5・C.6）。見本を調べる check-layout.mjs から写して直した。
// 使い方: npx vite build && npx vite preview --port 4527 --strictPort --host 127.0.0.1 を動かしておき、
//   node prototypes/phase1/check-screen.mjs [何組目] [組の数] [文字の大きさ %] [言語 ja,en]
// ふだんは、全部の組を動かす layout-all.mjs を使う。ONLY="1366x768 390x844" のように書くと、その窓だけを調べる
// TOUCH=1 を付けると、指で使う機械として開く（UI-13。check-help.mjs も同じ）
// 欄やボタンは日本語の名前で書き、英語では、src/text/ の同じ場所の文に置き換えて探す
// 道具そのものを確かめるには、BREAK に、並びを崩す CSS を書く。小さい図なら、'.minis > :last-child{margin-left:-200px}' と '.minis{visibility:hidden}'。図の中身なら、'.minis svg{visibility:hidden}'、'canvas{visibility:hidden}'、'[data-part=arrow]{visibility:hidden}'
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { launch } from './chrome.mjs';
registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && existsSync(new URL(`${name}.ts`, context.parentURL)) ? `${name}.ts` : name, context) }); // src/ は、拡張子を省いて書いてある
const { TEXTS } = await import('../../src/text/index.ts');
const pairs = (a, b) => (typeof a === 'string' ? [[a, b]] : typeof a === 'object' ? Object.keys(a).flatMap((key) => pairs(a[key], b[key])) : []);
const SIZES = [[1920,1080],[1680,1050],[1440,900],[1366,768],[1366,650],[1280,800],[1280,720],[1280,600],[1200,630],[1200,600],[1199,680],[1180,820],[1024,768],[1024,680],[900,700],[820,1180],[768,1024],[768,680],[767,544],[767,543],[844,390],[740,360],[667,375],[640,360],[568,320],[480,544],[480,543],[480,320],[480,272],[479,544],[430,932],[390,844],[390,667],[390,544],[360,740],[320,568],[320,544],[390,500],[360,480],[320,480]];
if (process.env.ONLY) { const only = process.env.ONLY.split(' '); SIZES.splice(0, Infinity, ...only.map((size) => { const found = SIZES.find((each) => each.join('x') === size); if (!found) throw new Error(`窓の一覧に無い: ${size}`); return found; })); }
const [part = 0, parts = 1, percent = 100] = process.argv.slice(2, 5).map(Number), LANGUAGES = (process.argv[5] ?? 'ja,en').split(','), url = process.env.URL_OF_PAGE ?? 'http://127.0.0.1:4527/';
if (!(Number.isInteger(part) && part >= 0 && part < parts)) throw new Error(`何組目は、0 から ${parts - 1} まで`);
/** 開けない URL。知らせの文がいちばん長くなるわけを選ぶ */
const BAD = '#v=9';
/** isTold は、開けない URL でページを開いたところ（「正面」を出して、知らせている）だけを調べる */
const probeIn = (language, isTold) => `(async () => {
  const WORDS = ${JSON.stringify(Object.fromEntries(pairs(TEXTS.ja, TEXTS[language])))}, word = (name) => WORDS[name] ?? name; await new Promise((ok) => setTimeout(ok, 50)); if (document.documentElement.lang !== '${language}') throw new Error('言語が違う');
  const out = {}, heights = {}; let count = 0, low = Infinity, most = 0; const big = ${percent > 100}, add = (what, where) => { (out[what] ??= []).push(where); }, box = (e) => e.getBoundingClientRect(), shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const all = (q, r = document) => [...r.querySelectorAll(q)], region = (name) => document.querySelector('section[aria-label="' + word(name) + '"]'), button = (text) => all('button').find((b) => b.firstChild?.textContent === (text === '周波数' ? ${JSON.stringify(TEXTS[language].values.tabs.freq)} : word(text))), slider = (name) => all('label').find((l) => l.firstElementChild?.textContent === word(name) && l.querySelector('input'))?.querySelector('input');
  const set = (e, value) => { Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), 'value').set.call(e, String(value)); e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); };
  // drawn は、図が描き替わり、図の大きさを測り直すまで。next は、状態と文字が替わるまで（4.4）
  const drawn = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => next().then(ok)))), wide = matchMedia('(min-width: 48rem)').matches;
  const promised = !big && (innerWidth >= 1200 ? innerHeight >= 600 : innerWidth >= 768 && innerHeight >= 680), hit = (a, b, m = 1) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
  const open = (id) => set(document.querySelector('select'), id), next = () => new Promise((ok) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = () => { port1.close(); ok(); }; port2.postMessage(0); });
  // 図の上のボタンは、次の描き替えで新しくなる。待たないと、前の場面の、押せないボタンを押してしまう（付録 B.13）
  const press = async (text, times = 1) => { if (button(text)?.closest('.figure')) await drawn(); for (let i = 0; i < times; i += 1) { const e = button(text); if (!e || e.disabled || e.getAttribute('aria-disabled') === 'true') throw new Error('押せない: ' + text); e.click(); await next(); } };
  const SCENES = { 正面: () => open('front-1'), 一部: async () => { open('steer-30-1'); await press('素子を足す'); await press('1 個から'); await press('Step ▶', 2); }, 広い: () => open('wide-1'), 消す: () => open('cancel-1'), 切り替え: async () => { open('switch-1'); await next(); await press('Step ▶', 12); }, 端: async () => { open('front-1'); await press('1/16 周期'); for (const [k, v] of [['素子の数', 12], ['間隔', 1.5], ['位相差', -179], ['出す素子', 10]]) { set(slider(k), v); await next(); } await press('Step ▶', 15); }, 無い: async () => { open('steer-30-1'); await next(); await press('矢印の足し算'); await press('サイドローブ'); for (const [k, v] of [['素子の数', 12], ['目標の角度', -47], ['出す素子', 1]]) { set(slider(k), v); await next(); } }, 越える: async () => { open('wide-1'); await next(); for (const [k, v] of [['素子の数', 12], ['間隔', 1.49], ['位相差', -179], ['見る向き', 89]]) { set(slider(k), v); await next(); } }, 長い: async () => { open('cancel-1'); await next(); set(slider('間隔'), 1.5); await press('切り替え'); set(slider('切り替える先の角度'), 30); await next(); await press('切り替えて動かす'); await press('⏸ Pause'); }, 左右: async () => { open('cancel-1'); await next(); set(slider('間隔'), 1.5); }, 周波数: async () => { open('squint-1'); await next(); set(slider('周波数'), 20); await next(); await press('1/16 周期'); }, 周波数で無し: async () => { open('steer-30-1'); await next(); await press('周波数'); for (const [k, v] of [['素子の数', 12], ['間隔', 0.8], ['目標の角度', 60], ['周波数', -20], ['出す素子', 11]]) { set(slider(k), v); await next(); } }, 周波数で左右: async () => { open('cancel-1'); await next(); await press('周波数'); for (const [k, v] of [['間隔', 1.5], ['周波数', 19]]) { set(slider(k), v); await next(); } }, 強さ: async () => { open('taper-1'); await next(); set(slider('端の強さ'), 40); await next(); }, 強さで長い: async () => { open('taper-1'); await next(); for (const [k, v] of [['素子の数', 10], ['間隔', 1.5], ['目標の角度', -60], ['端の強さ', 40], ['見る向き', 88]]) { set(slider(k), v); await next(); } }, 強さと周波数: async () => { open('squint-1'); await next(); set(slider('周波数'), 20); await next(); await press('強さ'); set(slider('端の強さ'), 20); await next(); }, 強さで一部: async () => { open('taper-1'); await next(); for (const [k, v] of [['素子の数', 12], ['間隔', 1.49], ['位相差', -179], ['出す素子', 7], ['端の強さ', 20]]) { set(slider(k), v); await next(); } }, 強さで2個: async () => { open('cancel-1'); await next(); await press('強さ'); set(slider('間隔'), 1.5); await next(); set(slider('端の強さ'), 21); await next(); }, 出かかり: async () => { open('steer-30-1'); await next(); for (const [k, v] of [['間隔', 0.66], ['出す素子', 3]]) { set(slider(k), v); await next(); } }, 集める: async () => { open('focus-1'); await next(); await press('集める'); set(slider('集める距離'), 8); await next(); }, 集める外: async () => { open('focus-1'); await next(); await press('集める'); for (const [k, v] of [['目標の角度', 60]]) { set(slider(k), v); await next(); } set(slider('集める距離'), 20); await next(); await press('強さ'); set(slider('端の強さ'), 40); await next(); }, 集める長い: async () => { open('focus-1'); await next(); await press('集める'); set(slider('集める距離'), 4); await next(); for (const [k, v] of [['間隔', 1.5], ['目標の角度', -47]]) { set(slider(k), v); await next(); } }, 集める一部: async () => { open('focus-1'); await next(); await press('集める'); set(slider('集める距離'), 5); await next(); set(slider('出す素子'), 5); await next(); }, 集める1個: async () => { open('focus-1'); await next(); await press('集める'); set(slider('集める距離'), 5); await next(); set(slider('出す素子'), 1); await next(); }, 集められない位相: async () => { open('focus-1'); await next(); set(slider('位相差'), 170); await next(); }, 集められない周波数: async () => { open('focus-1'); await next(); await press('周波数'); set(slider('周波数'), -20); await next(); } };
  const copyButton = () => document.querySelector('header [aria-label="' + word('URL をコピー') + '"]');
  const helpButton = () => document.querySelector('header > :last-child > [aria-haspopup=dialog]:last-child');
  const need = [['Run', () => button('▶ Run')], ['Step Back', () => button('◀ Step Back')], ['Step', () => button('Step ▶')], ['1 区間', () => button('1/16 周期')], ['目標の角度', () => slider('目標の角度')], ['位相差', () => slider('位相差')], ['実験', () => document.querySelector('select')], ['言語', () => document.querySelector('header [lang=en]')], ['URL をコピー', () => copyButton()], ['使い方', () => helpButton()], ['図を選ぶ', () => button('矢印の足し算')], ['大きい図', () => document.querySelector('.figure [role=img] svg')], ['値の欄', () => button('素子ごと')], ['時刻', () => document.querySelector('.controls > p')]];
  const more = [['速さ', () => button('1/4')], ['Reset', () => button('Reset')], ['間隔', () => slider('間隔')], ['素子の数', () => slider('素子の数')], ['出す素子', () => slider('出す素子')], ['見る向き', () => slider('見る向き')]];
  // いまの画面を調べる。知らせが出ている間は、約束した高さより 4rem まで高くなってよい（4.15）
  const look = async (name, figure, show, tab, more_ = '') => {
    await press(figure); await press(tab); await drawn(); count += 1; const at = name + ' ' + figure + ' ' + show + ' ' + tab + more_, told = document.querySelector('.notice'), limit = told ? Math.max(innerHeight, (innerWidth >= 1200 ? 600 : 680) + 64) : innerHeight;
    if ((more_ !== '') !== (told !== null)) add('知らせの有る無しが違う', at);
    { const head = document.querySelector('header'), items = [...head.children].map(box), select = head.querySelector('select'), copy = select.cloneNode(true); if (!big && innerWidth >= 480 && box(head).height > 34) add('題名の行が 2 段になる ' + Math.round(box(head).height), at);
    items.forEach((a, k) => items.slice(k + 1).forEach((b) => { if (hit(a, b)) add('題名の行が重なる', at); })); for (const b of items) if (b.left < 0 || b.right > innerWidth) add('題名の行がはみ出す', at); { const marks = [...head.lastElementChild.children].map(box); marks.forEach((a, k) => marks.slice(k + 1).forEach((b) => { if (hit(a, b)) add('題名の行のボタンが重なる', at); })); }
    copy.style.cssText = 'position:absolute;visibility:hidden;width:auto;min-width:max-content'; head.append(copy); const lack = box(copy).width - box(select).width; copy.remove(); if (lack > 1) add('実験の名前が切れる ' + Math.round(lack), at); }
    if (told) for (const e of all('p, input, button', told)) { const b = box(e); if (!shown(e) || b.width < 24 || b.height < 14 || b.left < 0 || b.right > innerWidth || e.tagName !== 'INPUT' && e.scrollWidth > e.clientWidth + 1) add('知らせが切れる ' + e.tagName, at); }
    const choice = button(show); if (!choice) add('選ぶ欄が無い', at); else { const b = box(choice); if (b.width < 8 || b.left < -1 || b.right > innerWidth + 1) add('見えない ' + show, at); if (figure === '波の図') { choice.click(); await drawn(); } }
    if (document.documentElement.scrollWidth > innerWidth) add('横にはみ出す ' + (document.documentElement.scrollWidth - innerWidth), at);
    const panels = all('header, .notice, .controls, .story, .figure, .minis > section, .meters-panel, .values').filter((e) => box(e).width > 0);
    for (const e of panels) if (!shown(e)) add('隠れている ' + (e.getAttribute('aria-label') ?? e.tagName), at);
    panels.forEach((a, k) => panels.slice(k + 1).forEach((b) => { if (hit(box(a), box(b))) add('欄が重なる ' + a.className.slice(0, 20) + ' / ' + b.className.slice(0, 20), at); }));
    for (const e of panels) if (e.scrollWidth > e.clientWidth + 1) add('中身が横にはみ出す ' + (e.getAttribute('aria-label') ?? e.tagName) + ' ' + (e.scrollWidth - e.clientWidth), at);
    for (const e of [document.querySelector('.figure'), document.querySelector('.controls')]) if (e.scrollHeight > e.clientHeight + 1) add('中身が縦にはみ出す ' + e.getAttribute('aria-label') + ' ' + (e.scrollHeight - e.clientHeight), at);
    { const pane = document.querySelector('.story .scroll-pane'), line = parseFloat(getComputedStyle(pane.firstElementChild).lineHeight), lines = pane.clientHeight / line; low = Math.min(low, lines); most = Math.max(most, pane.scrollHeight / pane.clientHeight); if (lines < 2) add('解説が 2 行も見えない ' + lines.toFixed(1), at); }
    for (const e of all('.meters dd, .meters dt')) if (e.scrollWidth > e.clientWidth + 1) add('計測が切れる', at + ' ' + e.textContent);
    const seen = (list, what) => { for (const [label, find] of list) { const e = find(), b = e && box(e); if (!b || !shown(e) || b.width < 8 || b.height < 8 || b.left < -1 || b.right > innerWidth + 1) add(what + label, at); } };
    seen(wide ? [...need, ...more] : need, '見えない ');
    if (!wide) { button('ほかの操作').click(); await drawn(); seen(more, '開いても見えない '); if (document.documentElement.scrollWidth > innerWidth) add('開くと横にはみ出す', at); button('ほかの操作').click(); await drawn(); }
    if (tab === '切り替え') { const all3 = [['先の角度', () => slider('切り替える先の角度')], ['切り替えて動かす', () => button('切り替えて動かす')], ['わけ', () => document.querySelector('.values p')]]; seen(['一部', '端', '無い', '出かかり'].includes(name) ? [...all3, ['全部出す', () => button('全部出す')]] : all3, '見えない '); }
    if (tab === '周波数') seen([['周波数のつまみ', () => slider('周波数')], ['戻す', () => button('0% に戻す')]], '見えない ');
    if (tab === '切り替え' && name.startsWith('周波数')) seen([['戻す', () => button('0% に戻す')]], '見えない ');
    if (tab === '周波数') { const v = document.querySelector('.values'), s = slider('周波数'); if (promised && box(s).bottom > box(v).bottom) add('つまみが欄の外', at); }
    if (tab === '強さ') { seen([['強さのつまみ', () => slider('端の強さ')], ['戻す', () => button('100% に戻す')], ['棒', () => document.querySelector('.strength-bars')], ['表', () => document.querySelector('.strength-values table')]], '見えない '); const v = document.querySelector('.values'), s = slider('端の強さ'); if (promised && box(s).bottom > box(v).bottom) add('つまみが欄の外', at);
      const marks = all('.strength-bars span').map(box); marks.forEach((b, k) => { if (k > 0 && hit(marks[k - 1], b, 0)) add('棒の数が重なる', at); }); for (const e of all('.strength-values > *, .strength-bars, .strength-values td, .strength-values th')) if (e.scrollWidth > e.clientWidth + 1) add('強さの欄がはみ出す ' + e.tagName, at); }
    if (tab === '集める') { const s = slider('集める距離'), v = document.querySelector('.values'), isBlocked = s.disabled; if (name.startsWith('集め') && isBlocked !== name.startsWith('集められない')) add('集められるかどうかが違う', at); if (promised && box(s).bottom > box(v).bottom) add('つまみが欄の外', at);
      seen([['集めるつまみ', () => s], ['戻す', () => button('遠くに戻す')], ...(isBlocked ? [['わけ', () => document.querySelector('.values p')]] : [['棒', () => document.querySelector('.strength-bars')], ['表', () => document.querySelector('.strength-values table')]])], '見えない '); if (isBlocked === (document.querySelector('.strength-values') !== null)) add('棒と表の有る無しが違う', at); if (name === '集められない周波数') seen([['0% に戻す', () => button('0% に戻す')]], '見えない '); if (name === '集められない位相') seen([['目標の角度で決める', () => button('目標の角度で決める')]], '見えない ');
      const marks = all('.strength-bars span').map(box); marks.forEach((b, k) => { if (k > 0 && hit(marks[k - 1], b, 0)) add('集める棒の数が重なる', at); }); for (const e of all('.strength-values > *, .strength-bars, .strength-values td, .strength-values th')) if (e.scrollWidth > e.clientWidth + 1) add('集める欄がはみ出す ' + e.tagName, at); if (!isBlocked && innerWidth >= 1280 && innerHeight >= 800 && !big && box(document.querySelector('.strength-values')).bottom > box(document.querySelector('.values')).bottom) add('集める欄を送らないと見えない', at); }
    if (figure === '波の図') seen([['眺める', () => button('⛶ 眺める')]], '見えない ');
    const m = region('計測'); if (m.scrollHeight > m.clientHeight + 1) add('計測が縦に切れる', at);
    if (innerWidth < 768 && !big && ((innerWidth >= 480 && innerHeight >= 272) || innerHeight >= 544)) { const [a, b] = [box(document.querySelector('.story')), box(document.querySelector('.figure'))], d = Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top); if (d > innerHeight) add('解説と図が一度に入らない ' + Math.round(d - innerHeight), at); }
    const picture = box(document.querySelector('.figure canvas') ?? document.querySelector('.figure [role=img]')); const least = innerWidth === 480 && innerHeight === 272 && matchMedia('(pointer: coarse)').matches && (name === '無い' || name === '周波数で無し') && figure === '矢印の足し算' ? 70 : 75; if (picture.height < least) add('絵が小さすぎる ' + Math.round(picture.height), at);
    for (const e of all('.sum-lines, .sum-lines p, .each-table, .value-list')) if (e.scrollWidth > e.clientWidth + 1) add('文字がはみ出す ' + e.className.slice(0, 12), at);
    if (figure === '放射パターン') { const w = box(document.querySelector('.figure [data-part=pattern]')).width; if (name !== '越える' && w < 40) add('放射パターンが小さすぎる ' + Math.round(w), at); }
    if (innerWidth >= 1200 && !big && box(document.querySelector('.controls')).height > 72) add('操作が 3 段になる', at);
    if (promised) { if (document.documentElement.scrollHeight > limit + 1) add('約束した高さで送る ' + (document.documentElement.scrollHeight - limit), at); for (const e of panels) if (box(e).bottom + scrollY > limit + 1) add('窓の外 ' + (e.getAttribute('aria-label') ?? ''), at); }
    // 図の枠だけでなく、中の線（svg）と波の絵（canvas）、名前を付けた部分も、見えている
    const isDrawn = (e) => { const inside = all('svg, canvas', e); return e.querySelector('svg') !== null && [e, ...inside].every((each) => shown(each) && box(each).width >= 60 && box(each).height >= 40); };
    if (!isDrawn(document.querySelector('.figure [role=img]'))) add('大きい図の中身が見えない', at);
    if (figure === '波の図' && !document.querySelector('.figure [role=img] canvas')) add('波の絵が無い', at);
    for (const e of all('.figure [data-part], .minis [data-part]')) if (box(e.closest('section')).width > 0 && !shown(e)) add('図の部分が見えない ' + e.dataset.part, at);
    if (wide) { const small = all('.minis > section [role=img]').filter(isDrawn); if (all('.minis > section').length !== 2 || small.length !== 2) add('小さい図が見えない ' + small.length, at); }
    for (const svg of all('[role=img] svg')) { const r = box(svg), texts = all('text', svg), boxes = texts.map(box);
    for (const e of all('[data-part=arrow], [data-part=sum], [data-part=pattern], [data-part=look]', svg)) { const b = box(e); if (b.left < r.left - 2 || b.right > r.right + 2 || b.top < r.top - 2 || b.bottom > r.bottom + 2) add('図の線がはみ出す ' + e.dataset.part, at); }
    boxes.forEach((b, k) => { if (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 2) add('図の文字がはみ出す', at + ' ' + texts[k].textContent); boxes.slice(k + 1).forEach((c, j) => { if (hit(b, c, 2.5)) add('図の文字が重なる', at + ' ' + texts[k].textContent + ' × ' + texts[k + 1 + j].textContent); }); });
    for (const e of all('[data-part=dial] circle', svg)) { const b = box(e); if (b.left < r.left - 1 || b.right > r.right + 1 || b.bottom > r.bottom + 1) add('ダイヤルがはみ出す', at); } }
    // 押せないわけ。出したときに、窓の横からはみ出さない
    for (const why of all('.why')) { why.style.display = 'block'; const b = box(why); if (b.width > 0 && (b.left < 0 || b.right > innerWidth)) add('わけがはみ出す', at + ' ' + why.textContent.slice(0, 8)); why.style.display = ''; }
    if (!told && name === '正面' && show === '波' && tab === '値') Object.assign(heights, { ページ: document.documentElement.scrollHeight, 波の図: Math.round(picture.width) + '×' + Math.round(picture.height), 操作: Math.round(box(document.querySelector('.controls')).height) });
  };
  const FIGURES = [['波の図', '波'], ['波の図', '平均の強さ'], ['放射パターン', '消える向き'], ['矢印の足し算', 'サイドローブ']], until = async (find) => { for (let i = 0; !find(); i += 1) { if (i > 100) throw new Error('知らせが出ない'); await new Promise((ok) => setTimeout(ok, 10)); } };
  // 閉じると消えて、フォーカスが「URL をコピー」に移る
  const closed = async (at) => { button('閉じる').click(); await next(); if (document.querySelector('.notice') || document.activeElement !== copyButton()) add('知らせを閉じられない', at); };
  if (${isTold}) { for (const [figure, show] of FIGURES) await look('正面', figure, show, '値', ' 代わりに正面'); await closed('代わりに正面'); return { count, heights, out: Object.entries(out).map(([k, v]) => [k, v.length, v.slice(0, 3)]) }; }
  for (const [name, go] of Object.entries(SCENES)) for (const [figure, show] of FIGURES) for (const tab of ['値', '素子ごと', '切り替え', '周波数', '強さ', '集める']) { if (${process.env.NEW === '1'} && !name.startsWith('集め') && tab !== '集める') continue; await go(); await next(); await look(name, figure, show, tab); }
  // 実験を選んだばかりの画面と、見どころ（5.3・5.4）。約束した窓では、足りないものが重なったときも、送らずに終わりまで読める。room は、見どころの下の余り
  let room = Infinity, squint = Infinity, taper = Infinity, gather = Infinity; const OPENINGS = { 'front-1': ['波', '値'], 'steer-30-1': ['波', '値'], 'wide-1': ['平均の強さ', '値'], 'cancel-1': ['波', '値'], 'switch-1': ['波', '切り替え'], 'squint-1': ['波', '周波数'], 'taper-1': ['平均の強さ', '強さ'], 'focus-1': ['平均の強さ', '集める'] };
  for (const [id, [show, tab]] of Object.entries(OPENINGS)) for (const isWorst of [false, true]) {
    const at = '選んだばかり ' + id + (isWorst ? ' 足りないものが重なる' : ''); open(id === 'front-1' ? 'cancel-1' : 'front-1'); await next(); open(id); await next();
    if (isWorst) { if (id === 'front-1' || id === 'steer-30-1') await press('平均の強さ'); if (id === 'steer-30-1' || id === 'switch-1') await press('1/16 周期'); if (id === 'squint-1' || id === 'taper-1' || id === 'focus-1') await press('値'); await press('放射パターン'); }
    await drawn(); count += 1; const told = document.querySelector('.story [data-part=guide]'), pane = document.querySelector('.story .scroll-pane'); if (!told) { add('見どころが無い', at); continue; }
    if (!isWorst && [button('波の図'), button(show), button(tab), button(id === 'steer-30-1' ? '素子を足す' : id === 'switch-1' ? '1 周期' : '1/16 周期')].some((e) => e?.getAttribute('aria-pressed') !== 'true')) add('選んだばかりの見え方が違う', at);
    if (pane.scrollTop !== 0) add('解説が初めから始まらない', at); const left = box(pane).bottom - box(told).bottom; room = Math.min(room, left); if (id === 'squint-1') squint = Math.min(squint, left); if (id === 'taper-1') taper = Math.min(taper, left); if (id === 'focus-1') gather = Math.min(gather, left); if (promised && left < 0) add('見どころを送らないと読めない ' + Math.round(-left), at);
    const folded = told.querySelector('span'), isFolded = box(slider('間隔')).width === 0; if ((folded !== null && box(folded).width > 0) !== (id === 'wide-1' && isFolded || (id === 'squint-1' || id === 'taper-1' || id === 'focus-1') && !wide)) add('畳まれている文の有る無しが違う', at);
    if (!isWorst) await look(at, '波の図', show, tab);
  }
  // 知らせが出ている間（4.15）。クリップボードは、断るものに替える
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error()) } });
  const NOTICES = { 開けない: () => { location.hash = '${BAD}'; }, 手でコピー: () => copyButton().click() };
  for (const [kind, tell] of Object.entries(NOTICES)) for (const name of ['正面', '切り替え']) for (const [figure, show] of FIGURES) {
    await SCENES[name](); await next(); tell(); await until(() => document.querySelector('.notice')); await next();
    if (kind === '手でコピー' && document.activeElement?.tagName !== 'INPUT') add('URL の欄にフォーカスが無い', name);
    await look(name, figure, show, '値', ' ' + kind); await closed(kind + ' ' + name);
  }
  // 眺める: 窓を余らせず、向きと「戻る」が、窓の中で重ならない。終えると、ボタンにフォーカスが戻る
  for (const id of ['front-1', 'switch-1']) {
    open(id); await next(); await press('波の図'); await press('⛶ 眺める'); await drawn(); count += 1; const at = '眺める ' + id, dialog = document.querySelector('dialog'), c = box(dialog.querySelector('canvas')), a = box(dialog.querySelector('p')), b = box(dialog.querySelector('button'));
    if (!shown(dialog.querySelector('canvas'))) add('波の絵が見えない', at); if (c.left > 0 || c.top > 0 || c.right < innerWidth || c.bottom < innerHeight) add('窓が余る ' + [c.left, c.top, c.right, c.bottom].map(Math.round), at);
    for (const [e, r] of [['向き', a], ['戻る', b]]) if (r.width < 8 || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) add(e + 'が窓の外', at);
    if (hit(a, b)) add('向きと「戻る」が重なる', at); if (document.activeElement !== dialog) add('フォーカスの場所', at);
    dialog.querySelector('button').click(); await next(); if (document.querySelector('dialog') || document.activeElement !== button('⛶ 眺める')) add('フォーカスが戻らない', at);
  }
  Object.assign(heights, { 解説の行: Number(low.toFixed(1)), 解説の長さ: Number(most.toFixed(1)), 見どころの余り: Math.round(room), 周波数の見どころの余り: Math.round(squint), 強さの見どころの余り: Math.round(taper), 集める見どころの余り: Math.round(gather) });
  return { count, heights, out: Object.entries(out).map(([k, v]) => [k, v.length, v.slice(0, 3)]) };
})()`;
const page = await launch({ text: (16 * percent) / 100, fast: true }); let total = 0, bad = 0;
try { for (const [i, [w, h]] of SIZES.entries()) {
  if (i % parts !== part) continue;
  for (const language of LANGUAGES) {
  const style = () => process.env.BREAK && page.run(`document.head.appendChild(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(process.env.BREAK)} })) && 0`);
  await page.size(w, h); await page.open(url); await page.run(`localStorage.setItem('array-lens-language', '${language}')`);
  for (const isTold of [false, true]) {
    await page.open('about:blank'); await page.open(isTold ? url + BAD : url); await style();
    const { count, heights, out } = await page.run(probeIn(language, isTold)); total += count; if (!isTold) console.log(`${w}×${h} ${language} ${JSON.stringify(heights)}`);
    for (const [k, n, v] of out) { bad += n; console.log(`   ${k}: ${n} 例 ${v.join(' | ')}`); }
  }
  } } console.log(`${total} 通り、見つかったもの ${bad}`, page.errors); } finally { await page.close(); }
// 何も見ていなければ、合格にしない
process.exitCode = total > 0 && bad + page.errors.length === 0 ? 0 : 1;
