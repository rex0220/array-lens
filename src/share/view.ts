// 見え方の値（docs/architecture.md 4.4・4.13）。`State` には入れず、`Step Back` でも戻さない。

/** 波の図の見せ方。「波」と「平均の強さ」（UI-07） */
export const SHOWS = ['wave', 'mean'] as const;
export type Show = (typeof SHOWS)[number];
