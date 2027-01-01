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

/** 左右や前後を言葉で書くときの、角度の大きさ */
export const sizeDegrees = (value: number): string => degrees(Math.abs(value)).replace('+', '');

/** くらべる 2 つの角度の大きさ。違うのに同じ数に見えるなら、違いが見えるまで、どちらも桁を増やす */
export function sizesApart(...values: readonly [one: number, other: number]): readonly [one: string, other: string] {
  const [one, other] = values.map(Math.abs) as [number, number];
  const digits = [1, 2, 3, 4].find((each) => fixed(one, each) !== fixed(other, each)) ?? 1;
  return digits === 1 ? [sizeDegrees(one), sizeDegrees(other)] : [`${fixed(one, digits)}°`, `${fixed(other, digits)}°`];
}

/** 動いた角度が、小数 1 桁では分からないか、大きく見えるほど小さいか。まったく動いていなければ `false`（6.6・6.7、2C-03） */
export const isTinyMove = (from: number, to: number): boolean => to !== from && Math.abs(to - from) < 0.1;

/** 幅のように、向きの無い角度 */
export const plainDegrees = (value: number): string => `${fixed(value, 1)}°`;

/** 終わりの 0 を省いた、小数 digits 桁まで */
export const trimmed = (value: number, digits: number): string => fixed(value, digits).replace(/(\.\d*?)0*$/, (_, kept: string) => (kept === '.' ? '' : kept));

/** 周波数の、もとからの増減 */
export const percent = (value: number): string => `${signed(value)}%`;

/** 素子の強さの「40%」。増減でないので、正の印は付けない */
export const plainPercent = (value: number): string => `${fixed(value)}%`;

export const decibels = (value: number): string => `${fixed(value, 1)} dB`;

/** 折り返してもよい所で分ける。前と後の間（「→」の後）と、次の数の前。「−19.5° と」「+19.5° →」「+30°」になる */
export const chunks = (value: string): readonly string[] => value.split(/(?<=→) | (?=\S*\d)/);

/** 数と、すぐ後の単位や語の間で、行を折らせない。「0.25」と「波長」が、2 行に分かれないように */
export const unbroken = (sentence: string): string => sentence.replace(/(\d) (?=\S)/g, '$1\u00a0');
