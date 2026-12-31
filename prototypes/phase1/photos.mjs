// README の写真と、リンクの画像を撮る（設計書 4.14・5.6、付録 B.11・B.16）。写真は言語ごとに 2 枚で、どちらも、案内の手順に出る場面。リンクの画像（card.png）は、1200×630 の日本語の画面 1 枚。
// 撮る前に、画面の言語・大きい図・矢印の数と、README の写真の説明（リンクの画像は、index.html の og:image:alt）に書いた数を確かめ、違えば撮らずに止める。数は、説明しているものの欄から読んで、書いた順にくらべる（1bB-03）。撮った後は、目でも見る。
// 使い方: check-screen.mjs と同じように配っておき、 node prototypes/phase1/photos.mjs [置く場所（無ければ、写真は docs/images、リンクの画像は public）]
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.mjs';
registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && existsSync(new URL(`${name}.ts`, context.parentURL)) ? `${name}.ts` : name, context) }); // src/ は、拡張子を省いて書いてある
const { TEXTS } = await import('../../src/text/index.ts');
const to = process.argv[2] ?? fileURLToPath(new URL('../../docs/images', import.meta.url)), cardTo = process.argv[2] ?? fileURLToPath(new URL('../../public', import.meta.url)), url = process.env.URL_OF_PAGE ?? 'http://127.0.0.1:4527/'; mkdirSync(to, { recursive: true });
const READMES = { ja: 'README.ja.md', en: 'README.md' };
/** README の、その写真の説明。リンクの画像なら、index.html の説明 */
const altOf = (language, photo) => photo === 'card' ? /property="og:image:alt" content="([^"]+)"/.exec(readFileSync(new URL('../../index.html', import.meta.url), 'utf8'))[1] : new RegExp(`!\\[([^\\]]+)\\]\\(docs/images/${photo}-${language}\\.png\\)`).exec(readFileSync(new URL(`../../${READMES[language]}`, import.meta.url), 'utf8'))[1];
/** 説明に書いた数を、書いた順に。「8 本」「8 arrows」は、矢印の本数と比べる */
const numbersIn = (alt) => [...alt.matchAll(/[+−]?\d+(?:\.\d+)?(?:°| 周期| periods)/g)].map(([each]) => each);
const page = await launch();
const act = (code) => page.run(`(async () => { const rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), press = async (name) => { const b = [...document.querySelectorAll('button')].find((e) => e.firstChild?.textContent === name && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ' + name); b.click(); await rest(60); }, choose = async (id) => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, id); s.dispatchEvent(new Event('change', { bubbles: true })); await rest(80); }; ${code} })()`);
const angleIn = (text) => /[+−]?\d+(?:\.\d+)?°/.exec(text ?? '')?.[0] ?? '無し';
/** 図に出ているもの（新しい波の先か、矢印）ごとの、説明に、この順で出るはずの数。画面のほかの欄にも似た数があるので、それぞれの欄から読む */
const EXPECTED = {
  // 切り替えてからの時間と、計測の欄の「ビームの向き」の、切り替えた後
  front: ({ clock, beam }) => [/\d+\.\d+ (?:周期|periods)/.exec(clock)?.[0] ?? '無し', angleIn(beam.split('→')[1])],
  // 実験の名前の角度、図の見る向き、隣との差（向きは言わないので、大きさだけ）
  arrow: ({ chosen, name, gap }) => [angleIn(chosen), angleIn(name), angleIn(gap.split(/[＝=]/)[1]).replace(/^[+−]/, '')],
};
/** いまの画面が、撮るはずの場面か */
async function check(language, photo, figure, part) {
  const now = await act(`return { language: document.documentElement.lang, figure: document.querySelector('.figure').getAttribute('aria-label'), clock: document.querySelector('.controls > p').textContent, parts: document.querySelectorAll('.figure [data-part=${part}]').length, chosen: document.querySelector('select').selectedOptions[0].textContent, name: document.querySelector('.figure [role=img]').getAttribute('aria-label'), beam: [...document.querySelectorAll('.meters dt')].find((e) => e.textContent === '${TEXTS[language].meters.beam}').nextElementSibling.textContent, gap: document.querySelector('.figure').innerText.split('\\n').find((line) => /[＝=]/.test(line)) ?? '' }`);
  const alt = altOf(language, photo), numbers = numbersIn(alt), expected = EXPECTED[part](now), count = /(\d+) (?:本の矢印|arrows)/.exec(alt)?.[1];
  const wrong = [now.language === language ? '' : `言語 ${now.language}`, now.figure === figure ? '' : `図 ${now.figure}`, now.parts === Number(count ?? 1) ? '' : `${part} が ${now.parts}`, numbers.join('、') === expected.join('、') ? '' : `説明の数は ${numbers.join('、')}、画面は ${expected.join('、')}`].filter((each) => each !== '');
  if (wrong.length > 0) throw new Error(`${photo}-${language}: 画面と説明が合わない: ${wrong.join('、')}`);
  console.log(`${photo}-${language}: ${figure}、${now.clock}、${numbers.join('、')}`);
}
try {
  const eighth = (language) => `document.querySelector('button[lang=${language}]').click(); await rest(80); await choose('front-1'); await choose('switch-1'); for (let i = 0; i < 8; i += 1) await press('${TEXTS[language].controls.step}'); document.activeElement.blur(); await rest(300);`;
  // 貼った先で小さく出るので、字が読みやすいように、細かさは 1 のまま、決めた大きさの窓で撮る
  await page.size(1200, 630); await page.open(url); await act(eighth('ja'));
  await check('ja', 'card', TEXTS.ja.figures.titles.wave, 'front');
  await page.shot(`${cardTo}/card.png`);
  await page.size(1400, 880);
  for (const language of ['ja', 'en']) {
    const { figures: { titles }, looks: { names } } = TEXTS[language];
    await page.open(url);
    await act(eighth(language));
    await check(language, 'switch', titles.wave, 'front');
    await page.shot(`${to}/switch-${language}.png`);
    await act(`await choose('steer-30-1'); await press('${titles.arrows}'); await press('${names.zero}'); document.activeElement.blur(); await rest(300);`);
    await check(language, 'arrows', titles.arrows, 'arrow');
    await page.shot(`${to}/arrows-${language}.png`);
  }
  console.log(page.errors);
} finally { await page.close(); }
