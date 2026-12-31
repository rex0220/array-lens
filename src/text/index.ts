import { en } from './en';
import { ja, type Text } from './ja';

// 言語ごとの文（docs/architecture.md 1 章・4.11）。

export const LANGUAGES = { ja: '日本語', en: 'English' } as const;
export type Language = keyof typeof LANGUAGES;
export const isLanguage = (value: unknown): value is Language => typeof value === 'string' && Object.hasOwn(LANGUAGES, value);
/** ブラウザーの言語から、初めの言語を決める。日本語なら日本語、ほかは英語 */
export const languageFor = (preferred: string): Language => (/^ja\b/i.test(preferred) ? 'ja' : 'en');
export const TEXTS: Readonly<Record<Language, Text>> = { ja, en };
export type { Text } from './ja';
export { tellGuide, type ToldGuide } from './guide';
export { tellStory, type ToldStory } from './story';
