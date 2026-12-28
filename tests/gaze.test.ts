import { describe, expect, it } from 'vitest';
import { currentOf, endOfSwitch, openSession, parseState, play, type Session, startSwitch } from '../src/engine';
import { DIRECTIONS, gazeAt, TURN } from '../src/ui/model/gaze';

// 「眺める」の動き（UI-11、PHY-08、設計書 4.12）

/** エンジンの操作で、同じ動きを作る。−30° で落ち着いた所から始め、1 目盛りずつ進める */
function* played(): Generator<Session> {
  let session = openSession({ setting: { elements: 12, spacing: 0.5, steer: { by: 'angle', angle: -30 } }, active: 12, tick: 0, switching: null });
  let settled = Infinity;
  for (let turn = 0; ; ) {
    const { tick, switching } = currentOf(session);
    if (switching === null) settled += 1;
    // 終わって 5 周期たった後の、目盛りが 0 の所で、次へ移る
    if (settled >= 5 * 64 && tick === 0) {
      const move = startSwitch(session, { by: 'angle', angle: [30, -20, 45, 0, -45, 15, -30][turn % 7]! });
      if (!move.ok) throw new Error(move.reason);
      session = openSession(currentOf(move.session)); // 記録は要らない
      [turn, settled] = [turn + 1, -1];
    }
    yield session;
    session = play(session, 1, 1);
  }
}

describe('眺める（UI-11）', () => {
  it('30°、−20°、45°、0°、−45°、15°、−30° の順に、31 周期ごとに切り替わる。エンジンの操作で作った動きと、1 目盛りずつ同じ', () => {
    expect([DIRECTIONS, TURN]).toEqual([[30, -20, 45, 0, -45, 15, -30], 31 * 64]);
    let ticks = 0;
    for (const session of played()) {
      const [seen, wanted] = [gazeAt(ticks), currentOf(session)];
      if (JSON.stringify(seen) !== JSON.stringify(wanted)) expect([ticks, seen]).toEqual([ticks, wanted]); // 1 万回あまりなので、違うときだけ、詳しく比べる
      if ((ticks += 1) > 8 * TURN) break;
    }
    expect(ticks).toBe(8 * TURN + 1);
  });

  it('一回りして繰り返す。起こる切り替えは 7 通りだけで、いつも目盛り 0 から始まり、前の切り替えと重ならない', () => {
    const seen = new Set<string>();
    const end = endOfSwitch({ elements: 12, spacing: 0.5 });
    for (let turn = 0; turn < 21; turn += 1) {
      const { setting, tick, switching } = gazeAt(turn * TURN);
      seen.add(JSON.stringify([switching!.from, setting.steer]));
      expect([tick, switching!.elapsed, gazeAt(turn * TURN + end - 1).switching?.elapsed, gazeAt(turn * TURN + end).switching, gazeAt((turn + 1) * TURN - 1).switching]).toEqual([0, 0, end - 1, null, null]);
      expect(gazeAt(turn * TURN + 700)).toEqual(gazeAt((turn % 7) * TURN + 700));
    }
    expect(seen.size).toBe(7);
  });

  it('どの状態も、検査を通る（DEF-01）', () => {
    for (let ticks = 0; ticks < 7 * TURN; ticks += 97) expect(parseState(gazeAt(ticks))).toEqual({ ok: true, state: gazeAt(ticks) });
  });
});
