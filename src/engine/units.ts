// 時刻と図の大きさの単位。長さは波長との比、時刻は目盛りの整数（ENG-02）。

/** 1 周期の目盛りの数（設計書 AD-02）。この間に、波は 1 波長だけ進む */
export const TICKS_PER_PERIOD = 64;

/** 波の図の範囲（波長）。横は −width/2〜width/2、奥行きは 0〜depth（PHY-05） */
export const VIEW = Object.freeze({ width: 27, depth: 20 });
