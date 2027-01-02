// 共有 URL の一覧（tests/urls/）を、本物の Chrome で、すべて開く（SHR-01・TST-03、設計書 4.16、付録 B.12）。
// 知らせが出ない、アドレスが書き換わらない、止まっている。実験・スライダー（「周波数」「端の強さ」「集める距離」も）・時刻・大きい図・見る向き・見せ方・値の欄・1 区間が、URL の文字のとおり。画面に NaN が無い。`Reset` で、実験の初めに戻る
// 使い方: 公開する形で配り（time-frames.mjs の --serve）、 SITE=http://127.0.0.1:4528/array-lens/ node prototypes/phase1/check-urls.mjs。公開した後は、SITE に公開した場所を書く。ほかのフォルダーの一覧を開くときは、URLS に、/ で終わる場所を書く
import { readdirSync, readFileSync } from 'node:fs';
import { launch } from './chrome.mjs';
const SITE = process.env.SITE ?? 'http://127.0.0.1:4528/array-lens/', place = new URL(process.env.URLS ?? '../../tests/urls/', import.meta.url);
/** URL の文字から、製品を通さずに、画面に出るはずのものを求める */
function wantedOf(text) {
  const v = Object.fromEntries(text.split('&').map((each) => each.split('='))), isSwitching = v.k !== undefined;
  const LOOKS = { beam: 'ビーム', zero: '消える向き', side: 'サイドローブ' }, look = v.look ?? 'beam';
  return {
    experiment: v.e, elements: v.n, spacing: v.d, active: v.on, frequency: v.f ?? '0', edge: v.h ?? '100', focus: v.r ?? '21', angle: v.a ?? null, phase: v.p ?? null, look: LOOKS[look] ?? Number(look),
    clock: `${isSwitching ? '切り替えから' : '時刻'} ${(Number(isSwitching ? v.k : v.t) / 64).toFixed(2)} 周期`,
    figure: { wave: '波の図', pattern: '放射パターン', arrows: '矢印の足し算' }[v.fig ?? 'wave'],
    tab: { values: '値', each: '素子ごと', change: '切り替え', freq: '周波数', edge: '強さ', focus: '集める' }[v.tab ?? 'values'],
    unit: { element: '素子を足す', sixteenth: '1/16 周期', period: '1 周期' }[v.unit ?? (isSwitching ? 'period' : 'sixteenth')],
    show: { wave: '波', mean: '平均の強さ' }[v.show ?? 'wave'], hash: `#${text}`, notice: null, isStopped: true, isBroken: false,
  };
}
const page = await launch(); let bad = 0;
try {
  await page.size(1366, 768); await page.open(SITE); await page.run(`localStorage.setItem('array-lens-language', 'ja')`);
  for (const file of readdirSync(place)) {
    const texts = readFileSync(new URL(file, place), 'utf8').trimEnd().split('\n').slice(1).map((line) => line.split('\t')[0]);
    await page.open('about:blank'); await page.open(`${SITE}#${texts[0]}`); // 初めの 1 件は、読み込んで開く。残りは、開いたまま `#` の後ろを替える
    const seen = await page.run(`(async () => {
      const all = (q) => [...document.querySelectorAll(q)], named = (name) => all('button').find((b) => b.firstChild?.textContent === name), on = (names) => names.filter((name) => named(name)?.ariaPressed === 'true').join();
      const slider = (name) => all('label').find((l) => l.firstElementChild?.textContent === name && l.querySelector('input'))?.querySelector('input'), rest = (ms = 30) => new Promise((ok) => setTimeout(ok, ms)), out = [];
      for (const text of ${JSON.stringify(texts)}) {
        if (location.hash !== '#' + text) location.hash = text;
        await rest();
        const clock = document.querySelector('.controls > p').textContent, see = { experiment: document.querySelector('select').value, elements: slider('素子の数').value, spacing: slider('間隔').value, active: slider('出す素子').value, angle: slider('目標の角度').value, phase: slider('位相差').value, lookAngle: Number(slider('見る向き').value), look: null, clock: clock.replaceAll('\\u00a0', ' '), figure: on(['波の図', '放射パターン', '矢印の足し算']), tab: on(['値', '素子ごと', '切り替え', '周波数', '強さ', '集める']), unit: on(['素子を足す', '1/16 周期', '1 周期']), show: null, hash: location.hash, notice: document.querySelector('.notice')?.textContent ?? null, isStopped: named('▶ Run') !== undefined, isBroken: /NaN|undefined|Infinity/.test(document.body.innerText) };
        // 「波」「平均の強さ」は波の図の上に、見る向きのボタンは、ほかの 2 つの図の上に出る
        named('波の図').click(); await rest(); see.show = on(['波', '平均の強さ']); named('放射パターン').click(); await rest(); see.look = on(['ビーム', '消える向き', 'サイドローブ']);
        // この 3 つのつまみは、それぞれの欄にだけある
        const hidden = async () => { const values = []; for (const [tab, name] of [['周波数', '周波数'], ['強さ', '端の強さ'], ['集める', '集める距離']]) { named(tab).click(); await rest(); values.push(slider(name).value); } return values; };
        [see.frequency, see.edge, see.focus] = await hidden();
        named('Reset').click(); await rest(); const hash = location.hash; see.start = [document.querySelector('.controls > p').textContent.replaceAll('\\u00a0', ' '), slider('素子の数').value, slider('間隔').value, ...(await hidden()), hash]; out.push(see);
      }
      return out; })()`);
    const START = { 'front-1': 'n=8&d=0.5&a=0&on=8&t=0', 'steer-30-1': 'n=8&d=0.5&a=30&on=8&t=0', 'wide-1': 'n=4&d=1.2&a=0&on=4&t=0', 'cancel-1': 'n=2&d=0.5&p=180&on=2&t=0', 'switch-1': 'n=8&d=0.5&a=30&on=8&t=0&fa=0&k=0', 'squint-1': 'n=12&d=0.45&a=45&on=12&t=0', 'taper-1': 'n=8&d=0.5&a=0&on=8&t=0', 'focus-1': 'n=12&d=0.6&a=0&on=12&t=0' };
    let wrong = 0;
    for (const [i, now] of seen.entries()) {
      const want = wantedOf(texts[i]), { start, lookAngle, ...rest } = now;
      if (want.angle === null) rest.angle = null; if (want.phase === null) rest.phase = null; // 決めたほうだけが、URL に書いてある
      rest.look = typeof want.look === 'number' ? (now.look === '' ? lookAngle : now.look) : now.look;
      const first = START[now.experiment], [n, d] = first.split('&').map((each) => each.split('=')[1]);
      // 実験の初めのままの URL なら、`Reset` を押しても何も変わらないので、`#` も残る
      const isFirst = new RegExp(`^v=[1234]&e=${now.experiment}&${first.replaceAll('.', '\\.')}(?:$|&(?!fa|fp|k))`).test(texts[i]);
      const begin = [`${now.experiment === 'switch-1' ? '切り替えから' : '時刻'} 0.00 周期`, n, d, '0', '100', '21', isFirst ? `#${texts[i]}` : ''];
      const gaps = [...Object.keys(want).filter((key) => JSON.stringify(rest[key]) !== JSON.stringify(want[key])).map((key) => `${key}: ${rest[key]}（あるはず: ${want[key]}）`), ...(JSON.stringify(start) === JSON.stringify(begin) ? [] : [`Reset の後: ${start}（あるはず: ${begin}）`])];
      if (gaps.length > 0) { wrong += 1; if (wrong <= 5) console.log(`✗ ${texts[i]}\n   ${gaps.join('\n   ')}`); }
    }
    bad += wrong; console.log(`${file}: ${texts.length} 件、違ったもの ${wrong}`);
  }
  console.log(`${SITE}: 画面の間違い`, page.errors);
} finally { await page.close(); }
process.exitCode = bad + page.errors.length === 0 ? 0 : 1;
