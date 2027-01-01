// 時刻と図の大きさの単位。長さは、もとの周波数の波長との比（DEF-03）、時刻は目盛りの整数（ENG-02）。

/** 1 周期の目盛りの数（設計書 AD-02）。いまの周波数の周期で数える（STP-01）。この間に、波は、いまの波長で 1 つ分だけ進む */
export const TICKS_PER_PERIOD = 64;

/**
 * 波が distance（波長）だけ進むのに要る目盛り。切り捨てた整数にする。向きの切り替えだけで使い、そのときは、もとの周波数（PHY-08）。
 * ちょうど整数になる所が、丸めの誤差で 1 つ少なくならないように、わずかに足す（設計書 AD-07）
 */
export const ticksOver = (distance: number): number => Math.floor(distance * TICKS_PER_PERIOD + 1e-9);

/** 波の図の範囲（波長）。横は −width/2〜width/2、奥行きは 0〜depth（PHY-05） */
export const VIEW = Object.freeze({ width: 27, depth: 20 });
