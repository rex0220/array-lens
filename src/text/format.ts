// 数の書き方（docs/architecture.md 4.2）。負の記号は「−」にそろえ、「−0」は書かない。どの言語でも同じ。

/** 小数 digits 桁 */
export function fixed(value: number, digits = 0): string {
  const size = Math.abs(value).toFixed(digits);
  return value < 0 && /[1-9]/.test(size) ? `−${size}` : size;
}

/** 正の数に「+」を付ける。向きと位相差は、左右を取り違えないように、いつもこれで書く */
export function signed(value: number, digits = 0): string {
  const size = fixed(value, digits);
  return value > 0 && /[1-9]/.test(size) ? `+${size}` : size;
}

/** 向きと位相差。整数なら整数で、ほかは小数 1 桁 */
export const degrees = (value: number): string => `${signed(value, Math.abs(value - Math.round(value)) < 1e-9 ? 0 : 1)}°`;

/** 幅のように、向きの無い角度 */
export const plainDegrees = (value: number): string => `${fixed(value, 1)}°`;

export const decibels = (value: number): string => `${fixed(value, 1)} dB`;
