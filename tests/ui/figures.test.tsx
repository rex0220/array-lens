import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { arrowsAt, decibelsOf, type Emission, emissionsOf, phaseOf, readingOf, type State, type Steer } from '../../src/engine';
import { type ExperimentId, EXPERIMENTS } from '../../src/samples';
import { patternLineOf, polarFrameOf } from '../../src/ui/model/polar';
import { choose, figure, hold, isOff, isPressed, leave, meters, parts, pass, press, region, release, show, slide, slider, whyOf, written } from './page';
import { frame, pictures } from './setup';

// 3 つの図、見る向き、詳しい値（UI-03・04・09、設計書 4.5・4.7〜4.10）

const [WAVE, PATTERN, ARROWS] = ['波の図', '放射パターン', '矢印の足し算'] as const;
const startOf = (id: ExperimentId): State => EXPERIMENTS.find((each) => each.id === id)!.state;
const FRONT = startOf('front-1');
const isBig = (title: string): boolean => region(title).querySelector('.figure-note') !== null;
const lines = (): string[] => [...region(ARROWS).querySelectorAll('.sum-lines p')].map((each) => each.textContent);

/** 画面の文を使わずに、数を書く */
const minus = (text: string): string => text.replace(/-/g, '−');
const tilt = (value: number): string => {
  const [near, isWhole] = [Math.round(value), Math.abs(value - Math.round(value)) < 1e-9];
  const digits = isWhole ? String(Math.abs(near)) : Math.abs(value).toFixed(1);
  return `${/[1-9]/.test(digits) ? (value > 0 ? '+' : '−') : ''}${digits}°`;
};

/** 大きい放射パターンの線。figures.test.ts で、閉じた式と比べてある計算を使い、どの状態から描いたかを調べる */
const patternPath = (emission: Emission): string => {
  const { center, radius } = polarFrameOf(790, 640, 1, false);
  return `M${patternLineOf(emission).map(({ x, y }) => `${(center.x + x * radius).toFixed(1)} ${(center.y - y * radius).toFixed(1)}`).join('L')}`;
};
const drawnPattern = (part = 'pattern'): string => parts(part, PATTERN)[0]!.getAttribute('d')!;
/** 見る向きの線の角度 */
const lookIn = (title: string): number => {
  const [x0, y0, x1, y1] = parts('look', title)[0]!.getAttribute('d')!.match(/[\d.]+/g)!.map(Number) as [number, number, number, number];
  return (Math.atan2(x1 - x0, y0 - y1) * 180) / Math.PI;
};

describe('大きく見る図（UI-01・04、設計書 4.5）', () => {
  it('選んだ図を大きく、残りの 2 つを小さく出す。状態と記録は変わらない', () => {
    show();
    expect([WAVE, PATTERN, ARROWS].map(isBig)).toEqual([true, false, false]);
    for (const [title, other] of [[ARROWS, WAVE], [PATTERN, ARROWS], [WAVE, PATTERN]] as const) {
      press(title);
      expect([isPressed(title), isBig(title), isBig(other), isOff('◀ Step Back')]).toEqual([true, true, false, true]);
      expect([WAVE, PATTERN, ARROWS].map((each) => within(region(each)).getAllByRole('img').length)).toEqual([1, 1, 1]);
    }
  });

  it('図ごとに、上に選ぶもの、下に単純にした点を書く（GEN-04、PHY-05・06）', () => {
    show();
    const note = (title: string): string => region(title).querySelector('.figure-note')!.textContent;
    const has = (name: string): boolean => screen.queryByRole('button', { name }) !== null;
    expect([has('平均の強さ'), has('消える向き')]).toEqual([true, false]);
    press(PATTERN);
    expect([has('平均の強さ'), has('消える向き')]).toEqual([false, true]);
    for (const each of ['十分に遠い所', '同じにはなりません', '裏側にも']) expect(note(PATTERN)).toContain(each);
    expect(note(PATTERN)).not.toContain('破線');
    press(ARROWS);
    for (const each of ['素子 1 つの波', '足した波', '時刻で回る分は止めて']) expect(note(ARROWS)).toContain(each);
  });

  it('小さい図も、大きい図と同じ状態と見る向き。小さい波の図には、ダイヤルと文字が無い', () => {
    show();
    press(ARROWS);
    slide('目標の角度', 20);
    slide('見る向き', -40);
    frame();
    expect([lookIn(WAVE), lookIn(PATTERN)].map((value) => Math.round(value * 5) / 5)).toEqual([-40, -40]);
    expect([parts('dial').length, figure().textContent, parts('arrow', ARROWS).length]).toEqual([0, '', 8]);
  });

  it('隠れている図は、計算もしない（狭い窓の、小さい図）', () => {
    show();
    press(PATTERN);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return (this.closest('.minis') === null ? { left: 0, top: 0, width: 300, height: 300 } : { left: 0, top: 0, width: 0, height: 0 }) as DOMRect;
    });
    press(ARROWS); // 波の図は小さいまま、作り直さない。放射パターンが小さくなる
    expect([region(PATTERN).querySelector('svg'), region(ARROWS).querySelector('svg') === null]).toEqual([null, false]);
    press(WAVE);
    press(PATTERN);
    const drawn = pictures.length;
    slide('間隔', 0.7);
    frame();
    expect([pictures.length - drawn, region(WAVE).querySelector('canvas')]).toEqual([0, null]);
  });
});

describe('3 つの図が、一緒に変わる（UI-03、GEN-02）', () => {
  it.each([['位相差', (value: number): Steer => ({ by: 'phase', phase: value }), [-130, 25, 90]], ['目標の角度', (value: number): Steer => ({ by: 'angle', angle: value }), [-50, 7, 60]]] as const)('動きながら%sをドラッグすると、同じ描き替えで、どの図と計測も、同じ状態になる', (name, steerOf, values) => {
    show();
    press(PATTERN);
    press('▶ Run');
    pass(5);
    hold(name);
    for (const value of values) {
      const drawn = pictures.length;
      slide(name, value);
      frame(1000 / 64);
      const now: Emission = { setting: { ...FRONT.setting, steer: steerOf(value) }, active: 8 };
      const [seen] = [...readingOf(now).main].sort((a, b) => Math.abs(a) - Math.abs(b));
      expect([pictures.length - drawn, drawnPattern()]).toEqual([1, `${patternPath(now)}Z`]);
      for (const title of [WAVE, PATTERN]) expect(lookIn(title)).toBeCloseTo(seen!, 0);
      expect([meters()['位相差'], meters()['ビームの向き'], figure(ARROWS).getAttribute('aria-label')]).toEqual([tilt(phaseOf(0.5, steerOf(value))), tilt(seen!), `矢印の足し算。見る向き ${tilt(seen!)}: 0.0 dB`]);
    }
    release();
    press('⏸ Pause');
  });

  it('出す素子だけを変えても、放射パターンと矢印が変わる', () => {
    show();
    press(PATTERN);
    for (const active of [3, 1, 8]) {
      slide('出す素子', active);
      frame();
      expect([drawnPattern(), parts('arrow', ARROWS).length]).toEqual([`${patternPath({ setting: FRONT.setting, active })}Z`, active]);
    }
  });

  it('切り替えの間は、前を破線で重ね、矢印と値は後の向きにする（PHY-08）', () => {
    show();
    choose('switch-1');
    press('値'); // 初めは「切り替え」の欄（UI-15）
    press(PATTERN);
    frame();
    const { before, now } = emissionsOf(startOf('switch-1'));
    expect([drawnPattern('before'), drawnPattern()]).toEqual([patternPath(before!), `${patternPath(now)}Z`]);
    expect([region(PATTERN).querySelector('.figure-note')!.textContent.includes('破線は、切り替えの前'), region('詳しい値').textContent.includes('切り替えた後の値')]).toEqual([true, true]);
    press(ARROWS);
    expect(lines()[0]).toBe('見る向き +30°: 0.0 dB');
    // 新しい波が図の全部に届いたら、破線が消える
    press(PATTERN);
    press('▶ Run');
    pass(400, 100);
    press('⏸ Pause');
    expect([parts('before', PATTERN), drawnPattern(), region('詳しい値').textContent.includes('切り替えた後の値')]).toEqual([[], `${patternPath(now)}Z`, false]);
  });
});

describe('見る向き（UI-04、AD-20、設計書 4.9）', () => {
  it('ボタンで選ぶと、図・矢印の文・スライダー・計測が、同じ向きになる。設定を変えると付いていく', () => {
    show();
    press(ARROWS);
    expect([isPressed('ビーム'), lines()]).toEqual([true, ['見る向き 0°: 0.0 dB', '隣との差: 道のり 0° ＋ ずらした分 0° ＝ 0°', '']]);
    press('消える向き');
    expect([lines(), written('見る向き'), slider('見る向き').value, meters()['見る向きの強さ']]).toEqual([['見る向き +14.5°: ほぼ 0', '隣との差: 道のり −45° ＋ ずらした分 0° ＝ −45°', ''], '+14.5°', '14', 'ほぼ 0']);
    slide('出す素子', 4);
    frame();
    expect([lines()[0], isPressed('消える向き'), isPressed('ビーム')]).toEqual(['見る向き +30°: ほぼ 0', true, false]);
    slide('出す素子', 8);
    slide('目標の角度', 30);
    press('サイドローブ');
    frame();
    const { side } = readingOf({ setting: { ...FRONT.setting, steer: { by: 'angle', angle: 30 } }, active: 8 });
    expect([written('見る向き'), meters()['見る向きの強さ'], meters()['サイドローブ']]).toEqual([tilt(side!.angles.at(-1)!), ...Array(2).fill(minus(`${decibelsOf(side!.strength).toFixed(1)} dB`))]);
    expect(isOff('Step ▶')).toBe(false);
  });

  it('見る向きは、記録に残らない。ほかのスライダーを動かしている間も、動かせる（4.4）', () => {
    show();
    hold('間隔', 1);
    slide('間隔', 0.8);
    slide('見る向き', 25);
    slide('間隔', 0.9);
    release(1);
    expect([written('見る向き'), written('間隔')]).toEqual(['+25°', '0.90']);
    press('◀ Step Back');
    expect([written('見る向き'), written('間隔'), isOff('◀ Step Back')]).toEqual(['+25°', '0.50', true]);
  });

  it('いまの設定に無ければ、押せない。選んだ後に無くなったら、そう書いてビームの向きを見て、また出たら付いていく', () => {
    show();
    press(ARROWS);
    press('消える向き');
    slide('目標の角度', 20);
    slide('出す素子', 1);
    frame();
    expect([isOff('ビーム'), isOff('消える向き'), isOff('サイドローブ'), isPressed('消える向き')]).toEqual([false, true, true, true]);
    expect([whyOf('消える向き').includes('強さが 0 になる向き'), whyOf('サイドローブ').includes('サイドローブがありません')]).toEqual([true, true]);
    expect(lines()).toEqual(['見る向き +20°（ビームは無し、消える向きは無し）: −18.1 dB', '出している素子は 1 個なので、足す相手がありません', '']);
    fireEvent.click(screen.getByRole('button', { name: 'サイドローブ' }));
    expect(isPressed('消える向き')).toBe(true); // 押せないボタンは、何もしない
    slide('出す素子', 8);
    frame();
    expect(lines()[0]).toBe(`見る向き ${tilt((Math.asin(Math.sin(Math.PI / 9) - 0.25) * 180) / Math.PI)}: ほぼ 0`);
  });

  it('ビームが無い設定では、どの決め方でも、ビームが無いことを書く。4 素子・0.25・180° の正面では、強さが 0', () => {
    show();
    press(ARROWS);
    for (const [name, value] of [['素子の数', 4], ['間隔', 0.25], ['位相差', 180]] as const) slide(name, value);
    frame();
    expect(lines()).toEqual(['見る向き 0°（ビームは無し）: ほぼ 0', '隣との差: 道のり 0° ＋ ずらした分 +180° ＝ +180°', '']);
    slide('見る向き', 30);
    expect([lines()[0]!.startsWith('見る向き +30°（ビームは無し）: '), isPressed('ビーム')]).toEqual([true, false]);
  });

  it('和が ±180° を越えたら、同じ向きを表す角度を、次の行に書く', () => {
    show();
    press(ARROWS);
    slide('間隔', 1.2);
    slide('目標の角度', 30);
    frame();
    expect(lines().slice(1)).toEqual(['隣との差: 道のり −216° ＋ ずらした分 −144° ＝ −360°', '−360° は、0° と同じ向き']);
  });

  it('実験を選ぶと、見る向きも、その実験のものになる。「正面を消す」は 0°、ほかは「ビーム」（UI-15）', () => {
    show();
    press(ARROWS);
    press('消える向き');
    choose('steer-30-1');
    expect(isBig(WAVE)).toBe(true);
    press(ARROWS);
    frame();
    expect([isPressed('ビーム'), lines()[0]]).toEqual([true, '見る向き +30°: 0.0 dB']);
    choose('cancel-1');
    press(ARROWS);
    frame();
    expect([isPressed('ビーム'), isPressed('消える向き'), lines()[0]]).toEqual([false, false, '見る向き 0°: ほぼ 0']);
  });
});

describe('図を押して、見る向きを選ぶ（UI-04、設計書 4.6・4.7）', () => {
  const at = (title: string, pointerId: number, pointerType: string, x: number, y: number) => [figure(title), { pointerId, pointerType, button: 0, clientX: x, clientY: y }] as const;
  /** 大きい放射パターンの中心から、右へ x、上へ y の所 */
  const { center } = polarFrameOf(790, 640, 1, false);
  const near = (x: number, y: number, id = 1, type = 'mouse') => at(PATTERN, id, type, center.x + x, center.y - y);

  it('放射パターンを押すと、その向きになる。押したまま動かせて、図の外や、下まで動かしても ±90° まで', () => {
    show();
    press(PATTERN);
    fireEvent.pointerDown(...near(100, 100));
    expect([written('見る向き'), Math.round(lookIn(PATTERN))]).toEqual(['+45°', 45]);
    fireEvent.pointerMove(...near(-100, 173.2));
    expect(written('見る向き')).toBe('−30°');
    fireEvent.pointerMove(...near(-900, -50));
    expect(written('見る向き')).toBe('−90°');
    fireEvent.pointerMove(...near(0, 100, 2)); // 別の指は、効かない
    fireEvent.pointerUp(...near(0, 100, 2));
    expect(written('見る向き')).toBe('−90°');
    fireEvent.pointerUp(...near(-900, -50));
    fireEvent.pointerMove(...near(0, 100));
    expect([written('見る向き'), isOff('◀ Step Back')]).toEqual(['−90°', true]); // 離した後は、動かない。記録にも残らない
  });

  it('波の図は、出している素子の中心から見た向き。下のダイヤルの所と、右のボタンでは、変わらない', () => {
    show();
    slide('出す素子', 4); // 中心は、左へ 1 波長
    frame();
    const [x, y] = parts('look')[0]!.getAttribute('d')!.match(/[\d.]+/g)!.map(Number) as [number, number];
    expect(x).toBeLessThan(790 / 2 - 20);
    fireEvent.pointerDown(...at(WAVE, 1, 'mouse', x + 200, y - 200));
    expect(written('見る向き')).toBe('+45°');
    fireEvent.pointerUp(...at(WAVE, 1, 'mouse', x + 200, y - 200));
    fireEvent.pointerDown(...at(WAVE, 1, 'mouse', x - 200, y + 20));
    const [target, init] = at(WAVE, 1, 'mouse', x - 200, y - 200);
    fireEvent.pointerDown(target, { ...init, button: 2 });
    expect(written('見る向き')).toBe('+45°');
  });

  it('指では、離したときか、横に動かしたときに選ぶ。ページを送ったら（取り消し）、変わらない', () => {
    show();
    press(PATTERN);
    fireEvent.pointerDown(...near(100, 100, 5, 'touch'));
    expect(written('見る向き')).toBe('0°');
    fireEvent.pointerCancel(...near(100, 100, 5, 'touch'));
    fireEvent.pointerUp(...near(100, 100, 5, 'touch'));
    expect(written('見る向き')).toBe('0°');
    fireEvent.pointerDown(...near(100, 100, 6, 'touch'));
    fireEvent.pointerUp(...near(100, 100, 6, 'touch'));
    expect(written('見る向き')).toBe('+45°');
    fireEvent.pointerDown(...near(100, 100, 7, 'touch'));
    fireEvent.pointerMove(...near(-100, 100, 7, 'touch'));
    expect(written('見る向き')).toBe('−45°');
  });

  it.each(['pagehide', 'visibilitychange'] as const)('押したままページが隠れても、次の指で選べる（1F-01、%s）', (by) => {
    show();
    press(PATTERN);
    fireEvent.pointerDown(...near(100, 100));
    leave(by);
    fireEvent.pointerMove(...near(-100, 100));
    expect(written('見る向き')).toBe('+45°'); // 押し直すまで、動かない
    fireEvent.pointerDown(...near(-100, 100, 2));
    expect(written('見る向き')).toBe('−45°');
  });

  it('小さい図と、矢印の図は、押しても変わらない', () => {
    show();
    for (const title of [PATTERN, ARROWS]) fireEvent.pointerDown(...at(title, 1, 'mouse', 100, 100));
    press(ARROWS);
    fireEvent.pointerDown(...at(ARROWS, 1, 'mouse', 100, 100));
    expect(written('見る向き')).toBe('0°');
  });
});

describe('詳しい値（UI-09、PHY-03〜05・08、設計書 4.10）', () => {
  const values = (): Readonly<Record<string, string>> => Object.fromEntries(within(region('詳しい値')).getAllByRole('term').map((term) => [term.textContent, term.nextElementSibling!.textContent]));

  it.each(EXPERIMENTS)('$id: 「値」が、エンジンの読み出しと同じ', ({ id, state }) => {
    show();
    choose(id);
    if (id === 'switch-1' || id === 'squint-1' || id === 'taper-1' || id === 'focus-1') press('値'); // 初めは「切り替え」「周波数」「強さ」「集める」の欄（UI-15）
    const { now } = emissionsOf(state);
    const { aligned, side, spill, gathers } = readingOf(now);
    const peak = (each: typeof side): string => (each === null ? '無し' : `${each.angles.map(tilt).join(' と ')}　${minus(decibelsOf(each.strength).toFixed(1))} dB`);
    const { elements, spacing, steer } = state.setting;
    expect(values()).toEqual({
      そろう向き: aligned.map(tilt).join(' と '),
      いちばん強いサイドローブ: peak(side),
      端に出かかっている強さ: peak(spill),
      '波の図の中で、ビームにまとまるか': gathers ? 'まとまる' : 'まとまらない',
      アレイの幅: `${((elements - 1) * spacing).toFixed(2)} 波長`,
      目標の角度: steer.by === 'angle' ? tilt(steer.angle) : '位相差で操作中',
    });
  });

  it('決まらないもの、まとまらない設定、端に出かかっている強さも書く', () => {
    show();
    slide('間隔', 1.2);
    expect(values()['波の図の中で、ビームにまとまるか']).toBe('まとまらない'); // 8 素子・1.2（PHY-05）
    slide('間隔', 0.48);
    slide('目標の角度', 60);
    expect(values()['端に出かかっている強さ']).toBe('−90°　−14.3 dB'); // P8 の例
    slide('出す素子', 1);
    expect([values()['波の図の中で、ビームにまとまるか'], values()['いちばん強いサイドローブ']]).toEqual(['ビームは無し', '無し']);
    slide('出す素子', 8);
    slide('間隔', 0.25);
    slide('位相差', 180);
    expect([values()['そろう向き'], values()['目標の角度']]).toEqual(['無し', '位相差で操作中']);
  });

  it('折り返した位相差があれば、折り返す前の値も出す（DEF-02）', () => {
    show();
    expect(values()['折り返す前の位相差']).toBeUndefined();
    slide('間隔', 1.2);
    slide('目標の角度', 30);
    expect([values()['折り返す前の位相差'], meters()['位相差']]).toEqual(['+216°', '−144°']);
    slide('位相差', -143);
    expect(values()['折り返す前の位相差']).toBeUndefined();
  });

  it('「素子ごと」は、見る向きでの、道のりの分・ずらした分・矢印の向き。和が合って見える', () => {
    show();
    press('素子ごと');
    slide('間隔', 1.2);
    slide('目標の角度', 30);
    slide('出す素子', 5);
    slide('見る向き', -20);
    const rows = [...region('詳しい値').querySelectorAll('tbody tr')].map((row) => [...row.children].map((cell) => cell.textContent));
    const { arrows } = arrowsAt({ setting: { elements: 8, spacing: 1.2, steer: { by: 'angle', angle: 30 } }, active: 5 }, -20);
    expect(rows).toEqual(arrows.map(({ path, shift }, n) => [String(n), tilt(path), tilt(shift), tilt(path + shift)]));
    expect(rows[2]).toEqual(['2', '+295.5°', '−288°', '+7.5°']);
    expect(region('詳しい値').querySelector('caption')!.textContent).toContain('−20° の向き');
  });

  it('切り替えの間は、どちらかが折り返していれば、前と後を並べる（DEF-02、PHY-08）', () => {
    show();
    for (const [spacing, from, to, seen] of [[1.2, 0, 30, '0° → +216°'], [1.2, -30, 10, '−216° → +75.0°'], [0.5, -30, 10, undefined]] as const) {
      slide('間隔', spacing);
      slide('目標の角度', from);
      press('切り替え');
      slide('切り替える先の角度', to);
      press('切り替えて動かす');
      press('⏸ Pause');
      press('値');
      expect(values()['折り返す前の位相差']).toBe(seen);
    }
  });
});
