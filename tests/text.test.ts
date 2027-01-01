import { describe, expect, it } from 'vitest';
import { isLanguage, LANGUAGES, languageFor, TEXTS } from '../src/text';

// 2 つの言語の文（UI-08、設計書 4.2・4.11）。解説の文は story.test.ts

/** 文を、すべて集める。関数には、目印の文字を渡す。並びを受け取る関数には、同じ目印の並びを渡す */
const texts = (value: unknown, at = ''): (readonly [at: string, text: string])[] => {
  if (typeof value === 'string') return [[at, value]];
  if (typeof value !== 'function') return Object.entries(value as object).flatMap(([key, inner]) => texts(inner, `${at}.${key}`));
  const write = value as (...marks: unknown[]) => string;
  const marks = ['〈1〉', '〈2〉', '〈3〉', '〈4〉'];
  if (/\.(?:both|toward)$/.test(at)) return [2, 3].map((count) => [`${at}/${count}`, write(marks.slice(0, count))]);
  if (at === '.looks.line') return [[at, write('〈1〉', '〈2〉', ['〈3〉', '〈4〉'])], [`${at}/0`, write('〈1〉', '〈2〉', [])]];
  if (at.endsWith('.drifted.moved.title')) return [1, 2].map((count) => [`${at}/${count}`, write('〈1〉', marks.slice(1, 1 + count), marks.slice(2, 2 + count))]);
  if (at === '.wave.name') return [[at, write('〈1〉')], [`${at}/null`, write(null)]];
  return [[at, write(...marks)]];
};

describe('言語の選び方（UI-08）', () => {
  it('ブラウザーの言語が日本語なら日本語、ほかは英語で始める', () => {
    expect(['ja', 'ja-JP', 'JA', 'en-US', 'fr', 'jam', ''].map(languageFor)).toEqual(['ja', 'ja', 'ja', 'en', 'en', 'en', 'en']);
    expect(['ja', 'en', 'fr', null, 'toString'].map(isLanguage)).toEqual([true, true, false, false, false]);
    expect(Object.keys(TEXTS)).toEqual(Object.keys(LANGUAGES));
  });
});

describe('2 つの言語の文（UI-08）', () => {
  const [ja, en] = [texts(TEXTS.ja), texts(TEXTS.en)];
  it('同じ場所に、空でない文がある', () => {
    expect(en.map(([at]) => at)).toEqual(ja.map(([at]) => at));
    // 文と文の間だけは、日本語では何も入れない
    for (const [at, text] of [...ja, ...en]) if (at !== '.gap') expect(text.trim(), at).not.toBe('');
  });

  it('英語の文に、日本語の字が残らない。日本語の文は、題名などのほかは、日本語で書いてある', () => {
    for (const [at, text] of en) expect(text, at).not.toMatch(/[ぁ-んァ-ヶ一-龠、。（）「」]/);
    const plain = ja.filter(([, text]) => !/[ぁ-んァ-ヶ一-龠]/.test(text)).map(([at]) => at);
    expect(plain).toEqual(['.title', '.change', '.gap', '.controls.run', '.controls.pause', '.controls.stepBack', '.controls.step', '.controls.reset', '.controls.speeds.1', '.controls.speeds.0.25', '.controls.speeds.0.5', '.outOf', '.story.toward.percent']);
  });

  it('渡した値を、どちらの言語でも捨てない', () => {
    const marks = (text: string): string => [...new Set(text.match(/〈\d〉/g))].sort().join('');
    ja.forEach(([at, text], index) => expect(marks(en[index]![1]), at).toBe(marks(text)));
    // 受け取る値の数だけ、目印が出る
    for (const [at, text] of ja) if (/story|controls\.time|switching/.test(at) && text.includes('〈')) expect(marks(text), at).toMatch(/^〈1〉(?:〈2〉(?:〈3〉(?:〈4〉)?)?)?$/);
  });

  it('「平均の強さ」の明るさを、比例するとは書かない（1C-03）', () => {
    expect([TEXTS.ja.wave.mean.includes('比例'), /proportion|follows/.test(TEXTS.en.wave.mean)]).toEqual([false, false]);
    expect([TEXTS.ja.wave.mean, TEXTS.en.wave.mean]).toEqual([expect.stringContaining('大きいほど、明るい色'), expect.stringContaining('Brighter means a larger amplitude')]);
  });

  it('「〜を押してください」のような、うながす文が無い（設計書 4.11）', () => {
    const { story } = TEXTS.ja;
    for (const [at, text] of texts(story)) expect(text, at).not.toMatch(/押|ください|Run|Step/);
    for (const [at, text] of texts(TEXTS.en.story)) expect(text, at).not.toMatch(/\b(?:[Pp]ress|[Pp]lease|Run|Step)\b/);
  });
});
