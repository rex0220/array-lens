// 度の計算と dB（設計書 3.3）。

/** 度の sin。0°・±30°・±90° は、丸めの誤差の無い値にする（設計書 AD-15） */
export function sinDegrees(degrees: number): number {
  const size = Math.abs(degrees);
  if (size === 0) return 0;
  if (size === 30) return Math.sign(degrees) / 2;
  if (size === 90) return Math.sign(degrees);
  return Math.sin((degrees * Math.PI) / 180);
}

/** sin から角度（−90〜90°）に戻す。丸めの誤差で ±1 をわずかに越えた値は、±90° にする */
export function degreesOfSine(sine: number): number {
  if (Math.abs(sine) === 0.5) return sine * 60; // ちょうど ±30°
  return (Math.asin(Math.max(-1, Math.min(1, sine))) * 180) / Math.PI;
}

/** 360° の倍数を引いて、−180° より大きく 180° 以下に直す（DEF-02） */
export function wrapDegrees(degrees: number): number {
  const rest = degrees - 360 * Math.round(degrees / 360);
  return rest <= -180 ? rest + 360 : rest;
}

/** dB の底。強さが 0 でも、無限大を出さない（ENG-04、設計書 AD-09） */
const LOWEST_DECIBELS = -100;

/** 強さ（0〜1）を dB に直す */
export const decibelsOf = (strength: number): number => Math.max(LOWEST_DECIBELS, 10 * Math.log10(strength));
