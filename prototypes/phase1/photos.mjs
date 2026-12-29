// README の写真を撮る（設計書 4.14、付録 B.11）。言語ごとに 2 枚。どちらも、案内の手順に出る場面。
// 撮る前に、画面の言語・大きい図・時刻・見る向き・値が、README の写真の説明に書いた数と合うかを確かめ、違えば撮らずに止める。撮った後は、目でも見る。
// 使い方: check-screen.mjs と同じように配っておき、 node prototypes/phase1/photos.mjs [写真を置く場所（無ければ docs/images）]
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launch } from './chrome.mjs';
registerHooks({ resolve: (name, context, next) => next(name.startsWith('.') && existsSync(new URL(`${name}.ts`, context.parentURL)) ? `${name}.ts` : name, context) }); // src/ は、拡張子を省いて書いてある
const { TEXTS } = await import('../../src/text/index.ts');
const to = process.argv[2] ?? fileURLToPath(new URL('../../docs/images', import.meta.url)), url = process.env.URL_OF_PAGE ?? 'http://127.0.0.1:4527/'; mkdirSync(to, { recursive: true });
const READMES = { ja: 'README.ja.md', en: 'README.md' };
/** README の、その写真の説明 */
const altOf = (language, photo) => new RegExp(`!\\[([^\\]]+)\\]\\(docs/images/${photo}-${language}\\.png\\)`).exec(readFileSync(new URL(`../../${READMES[language]}`, import.meta.url), 'utf8'))[1];
/** 説明に書いた数。「8 本」「8 arrows」は、矢印の本数と比べる */
const numbersIn = (alt) => [...alt.matchAll(/[+−]?\d+(?:\.\d+)?(?:°| 周期| periods)/g)].map(([each]) => each);
const page = await launch();
const act = (code) => page.run(`(async () => { const rest = (ms) => new Promise((ok) => setTimeout(ok, ms)), press = async (name) => { const b = [...document.querySelectorAll('button')].find((e) => e.firstChild?.textContent === name && e.getBoundingClientRect().width > 0); if (!b) throw new Error('無い: ' + name); b.click(); await rest(60); }, choose = async (id) => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, id); s.dispatchEvent(new Event('change', { bubbles: true })); await rest(80); }; ${code} })()`);
/** いまの画面が、撮るはずの場面か */
async function check(language, photo, figure, part) {
  const now = await act(`return { language: document.documentElement.lang, figure: document.querySelector('.figure').getAttribute('aria-label'), clock: document.querySelector('.controls > p').textContent, parts: document.querySelectorAll('.figure [data-part=${part}]').length, all: document.body.innerText.replaceAll('\\u00a0', ' ') }`);
  const alt = altOf(language, photo), numbers = numbersIn(alt), count = /(\d+) (?:本の矢印|arrows)/.exec(alt)?.[1];
  const wrong = [now.language === language ? '' : `言語 ${now.language}`, now.figure === figure ? '' : `図 ${now.figure}`, now.parts === Number(count ?? 1) ? '' : `${part} が ${now.parts}`, ...numbers.filter((each) => !now.all.includes(each))].filter((each) => each !== '');
  if (wrong.length > 0 || numbers.length === 0) throw new Error(`${photo}-${language}: 画面と README が合わない: ${wrong.join('、') || '説明に数が無い'}`);
  console.log(`${photo}-${language}: ${figure}、${now.clock}、${numbers.join('、')}`);
}
try {
  await page.size(1400, 880);
  for (const language of ['ja', 'en']) {
    const { controls: c, figures: { titles }, looks: { names } } = TEXTS[language];
    await page.open(url);
    await act(`document.querySelector('button[lang=${language}]').click(); await rest(80); await choose('switch-1'); for (let i = 0; i < 8; i += 1) await press('${c.step}'); document.activeElement.blur(); await rest(300);`);
    await check(language, 'switch', titles.wave, 'front');
    await page.shot(`${to}/switch-${language}.png`);
    await act(`await choose('steer-30-1'); await press('${titles.arrows}'); await press('${names.zero}'); document.activeElement.blur(); await rest(300);`);
    await check(language, 'arrows', titles.arrows, 'arrow');
    await page.shot(`${to}/arrows-${language}.png`);
  }
  console.log(page.errors);
} finally { await page.close(); }
