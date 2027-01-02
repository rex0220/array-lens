import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { clock, isOff, isPressed, meters, press, show, written } from './page';
import { isBooked } from './setup';

// 公開した URL を、文字のまま持っておき、画面で開く（SHR-01・SHR-03、docs/architecture.md 4.16）。
// v1.0.0 で作られる URL と、v1.2.0 で足した書き方（版 2）、v1.3.0 で足した書き方（版 3）、v1.5.0 で足した書き方（版 4）の URL。公開した後は、URL も、期待する値も書き直さない。
// 期待する値は、URL の中の値から、製品を通さずに求めたもの:
//   位相差は 360° × 間隔 × sin(目標の角度)。位相差で操作しているときの向きは asin(位相差 ÷ 360° ÷ 間隔)。
//   消える向きは asin((90° ± 360° ÷ 8) ÷ 180°) の 14.5° と 48.6° のうち、ビームに近いほう、サイドローブの向きは、矢印の和を 0.001° ごとに求めた総当たり。
//   時刻と、切り替えてからの時間は、`t` と `k` を 64 で割ったもの。
//   周波数を f% 変えたビームの向きは asin(sin(目標の角度) ÷ (1 + f ÷ 100))。位相差は、f によらない。
//   集めている間は、位相差の数を出さない（UI-23）。集める距離 r の値は、素子から集める点までの道のりだけ先に出す波を足した矢印の和。横の幅と奥行きは、頂上の半分になる所を 0.001 波長（度）ごとに探したもの。
//   端の強さ h の素子の強さは h + (1 − h) cos²(π x ÷ アレイの長さ)。表の値は、それを掛けた矢印の和を、0.001〜0.01° ごとに求めた総当たり。
// 鍵ごとに違う値を書き、読み書きの両方で鍵を取り違えても、気づけるようにする。

const HOST = 'https://rex0220.github.io/array-lens/';
interface Published {
  readonly url: string;
  readonly experiment: string;
  readonly at: string;
  /** スライダーの横の値: 目標の角度、位相差、間隔、素子の数、出す素子、見る向き */
  readonly sliders: readonly string[];
  /** 計測の「位相差」。切り替えの間は、前と後 */
  readonly phase: string;
  /** 押してあるボタン: 大きく見る図、詳しい値、1 区間 */
  readonly chosen: readonly string[];
  /** 見る向きの決め方。自分で選んだ角度なら `null` */
  readonly look: string | null;
  readonly show: '波' | '平均の強さ';
  /** `Reset` の後の、スライダーの初めの 5 つ */
  readonly start: readonly string[];
  /** 「周波数」の欄を開いているときの、つまみの横の値と、もとの向き・いまの向き・動いた角度 */
  readonly frequency?: readonly string[];
  /** 「強さ」の欄を開いているときの、つまみの横の値と、くらべる表の 4 行（どの素子も 100% のとき、いま） */
  readonly edge?: readonly string[];
  /** 「集める」の欄を開いているときの、つまみの横の値と、表の 4 行（集める点と、ずっと遠くでの強さの、集めないとき・いま。横の幅。奥行き） */
  readonly focus?: readonly string[];
}
const PUBLISHED: Readonly<Record<string, Published>> = {
  '初めの画面': {
    url: `${HOST}#v=1&e=front-1&n=8&d=0.5&a=0&on=8&t=0`,
    experiment: 'front-1', at: '時刻 0.00 周期', sliders: ['0°', '0°', '0.50', '8', '8/8', '0°'], phase: '0°',
    chosen: ['波の図', '値', '1/16 周期'], look: 'ビーム', show: '波', start: ['0°', '0°', '0.50', '8', '8/8'],
  },
  '切り替えて 8 周期たった所の、消える向き': {
    url: `${HOST}#v=1&e=switch-1&n=8&d=0.5&a=30&on=8&t=0&fa=0&k=512&look=zero&fig=pattern`,
    experiment: 'switch-1', at: '切り替えから 8.00 周期', sliders: ['+30°', '+90°', '0.50', '8', '8/8', '+14.5°'], phase: '0° → +90°',
    chosen: ['放射パターン', '値', '1 周期'], look: '消える向き', show: '波', start: ['+30°', '+90°', '0.50', '8', '8/8'],
  },
  '位相差で操作している、素子を足す途中': {
    url: `${HOST}#v=1&e=wide-1&n=6&d=1.2&p=-90&on=2&t=48&look=-33&fig=arrows&tab=each&unit=element`,
    experiment: 'wide-1', at: '時刻 0.75 周期', sliders: ['−12.0°', '−90°', '1.20', '6', '2/6', '−33°'], phase: '−90°',
    chosen: ['矢印の足し算', '素子ごと', '素子を足す'], look: null, show: '波', start: ['0°', '0°', '1.20', '4', '4/4'],
  },
  '左へ曲げた、平均の強さ': {
    url: `${HOST}#v=1&e=steer-30-1&n=12&d=0.65&a=-45&on=11&t=16&show=mean`,
    experiment: 'steer-30-1', at: '時刻 0.25 周期', sliders: ['−45°', '−165.5°', '0.65', '12', '11/12', '−45°'], phase: '−165.5°',
    chosen: ['波の図', '値', '1/16 周期'], look: 'ビーム', show: '平均の強さ', start: ['+30°', '+90°', '0.50', '8', '8/8'],
  },
  '位相差から角度への切り替えの途中': {
    url: `${HOST}#v=1&e=cancel-1&n=5&d=0.8&a=20&on=5&t=8&fp=-120&k=100&look=side&show=mean&tab=change&unit=sixteenth`,
    experiment: 'cancel-1', at: '切り替えから 1.56 周期', sliders: ['+20°', '+98.5°', '0.80', '5', '5/5', '+44.8°'], phase: '−120° → +98.5°',
    chosen: ['波の図', '切り替え', '1/16 周期'], look: 'サイドローブ', show: '平均の強さ', start: ['+90°', '+180°', '0.50', '2', '2/2'],
  },
  '版 2: 6 つめの実験を、見どころのとおりにした所': {
    url: `${HOST}#v=2&e=squint-1&n=12&d=0.45&f=20&a=45&on=12&t=0&look=45&tab=freq`,
    experiment: 'squint-1', at: '時刻 0.00 周期', sliders: ['+45°', '+114.6°', '0.45', '12', '12/12', '+45°'], phase: '+114.6°',
    chosen: ['波の図', '周波数', '1/16 周期'], look: null, show: '波', start: ['+45°', '+114.6°', '0.45', '12', '12/12'], frequency: ['+20%', '+45°', '+36.1°', '−8.9°'],
  },
  '版 2: 周波数を下げて、左のビームが、さらに左へ': {
    url: `${HOST}#v=2&e=wide-1&n=9&d=0.4&f=-10&a=-40&on=7&t=24&fig=arrows&show=mean&tab=each&unit=element`,
    experiment: 'wide-1', at: '時刻 0.38 周期', sliders: ['−40°', '−92.6°', '0.40', '9', '7/9', '−45.6°'], phase: '−92.6°',
    chosen: ['矢印の足し算', '素子ごと', '素子を足す'], look: 'ビーム', show: '平均の強さ', start: ['0°', '0°', '1.20', '4', '4/4'],
  },
  '版 3: 7 つめの実験を、見どころのとおりにした所': {
    url: `${HOST}#v=3&e=taper-1&n=8&d=0.5&h=40&a=0&on=8&t=0&look=21&show=mean&tab=edge`,
    experiment: 'taper-1', at: '時刻 0.00 周期', sliders: ['0°', '0°', '0.50', '8', '8/8', '+21°'], phase: '0°',
    chosen: ['波の図', '強さ', '1/16 周期'], look: null, show: '平均の強さ', start: ['0°', '0°', '0.50', '8', '8/8'],
    edge: ['40%', '0.0 dB', '−3.6 dB', '12.8°', '15.3°', '−12.8 dB', '−25.1 dB', '−12.8 dB', '−21.5 dB'],
  },
  '版 3: 端を弱め、周波数も下げて、左へ曲げた、素子を足す途中': {
    url: `${HOST}#v=3&e=squint-1&n=10&d=0.6&f=-5&h=70&a=-25&on=9&t=40&fig=arrows&show=mean&tab=edge&unit=element`,
    experiment: 'squint-1', at: '時刻 0.63 周期', sliders: ['−25°', '−91.3°', '0.60', '10', '9/10', '−26.4°'], phase: '−91.3°',
    chosen: ['矢印の足し算', '強さ', '素子を足す'], look: 'ビーム', show: '平均の強さ', start: ['+45°', '+114.6°', '0.45', '12', '12/12'],
    edge: ['70%', '−0.9 dB', '−2.3 dB', '11.1°', '11.8°', '−13.8 dB', '−18.3 dB', '−12.9 dB', '−16.0 dB'],
  },
  '版 4: 8 つめの実験を、見どころのとおりにした所': {
    url: `${HOST}#v=4&e=focus-1&n=12&d=0.6&r=8&a=0&on=12&t=0&show=mean&tab=focus`,
    experiment: 'focus-1', at: '時刻 0.00 周期', sliders: ['0°', '素子ごと', '0.60', '12', '12/12', '0°'], phase: '素子ごとに違う',
    chosen: ['波の図', '集める', '1/16 周期'], look: 'ビーム', show: '平均の強さ', start: ['0°', '0°', '0.60', '12', '12/12'],
    focus: ['8 波長', '−10.0 dB', '0.0 dB', '0.0 dB', '−10.0 dB', '1.0 波長', '4.8〜18.9 波長'],
  },
  '版 4: 端を弱め、左の近くに集めた、素子を足す途中': {
    url: `${HOST}#v=4&e=taper-1&n=10&d=0.7&h=60&r=6&a=-25&on=9&t=40&look=35&fig=arrows&show=mean&tab=focus&unit=element`,
    experiment: 'taper-1', at: '時刻 0.63 周期', sliders: ['−25°', '素子ごと', '0.70', '10', '9/10', '+35°'], phase: '素子ごとに違う',
    chosen: ['矢印の足し算', '集める', '素子を足す'], look: null, show: '平均の強さ', start: ['0°', '0°', '0.50', '8', '8/8'],
    focus: ['6 波長', '−7.9 dB', '−2.9 dB', '−2.9 dB', '−7.9 dB', '1.0 波長', '3.8〜14.9 波長'],
  },
};
const SLIDERS = ['目標の角度', '位相差', '間隔', '素子の数', '出す素子', '見る向き'] as const;

describe('公開した URL を、文字のまま開く（SHR-01・SHR-03、STP-04）', () => {
  it.each(Object.entries(PUBLISHED))('%s', (_, { url, experiment, at, sliders, phase, chosen, look, show: way, start, frequency, edge, focus }) => {
    history.replaceState(null, '', url.slice(HOST.length - 1));
    show();
    const pressed = (group: string): string | null => within(screen.getByRole('group', { name: group })).queryByRole('button', { pressed: true })?.textContent ?? null;
    const seen = () => ({ experiment: screen.getByRole<HTMLSelectElement>('combobox').value, at: clock(), sliders: SLIDERS.map(written), phase: meters()['位相差'], chosen: ['大きく見る図', '詳しい値', '1 区間'].map(pressed) });
    const opened = seen();
    expect([opened, screen.queryByRole('alert'), isBooked(), isOff('◀ Step Back')]).toEqual([{ experiment, at, sliders, phase, chosen }, null, false, true]);
    if (frequency !== undefined) expect([written('周波数'), ...within(screen.getByRole('region', { name: '詳しい値' })).getAllByRole('term').slice(0, 3).map((term) => term.nextElementSibling!.textContent)]).toEqual(frequency);
    if (edge !== undefined) expect([written('端の強さ'), ...within(screen.getByRole('region', { name: '詳しい値' })).getAllByRole('row').slice(1).flatMap((row) => within(row).getAllByRole('cell')).map((cell) => cell.textContent!.replaceAll('\u00a0', ' '))]).toEqual(edge);
    if (focus !== undefined) expect([written('集める距離'), ...within(screen.getByRole('region', { name: '詳しい値' })).getAllByRole('row').slice(1).flatMap((row) => within(row).getAllByRole('cell')).map((cell) => cell.textContent!.replaceAll('\u00a0', ' '))]).toEqual(focus);
    // 見る向きの決め方と、「波」か「平均の強さ」かは、その図を大きく見ているときだけ選べる
    if (chosen[0] === '波の図') press('放射パターン');
    expect(pressed('見る向き')).toBe(look);
    press('波の図');
    expect(isPressed(way)).toBe(true);
    // 進めて、戻せる。`Reset` は、URL の状態でなく、実験の初めに戻る
    press('Step ▶');
    press('◀ Step Back');
    expect([clock(), SLIDERS.map(written)]).toEqual([at, sliders]);
    if (!isOff('Reset')) press('Reset');
    expect([SLIDERS.map(written).slice(0, 5), clock()]).toEqual([start, `${experiment === 'switch-1' ? '切り替えから' : '時刻'} 0.00 周期`]);
  });
});
