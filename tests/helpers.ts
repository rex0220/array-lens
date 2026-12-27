export type Json = Record<string, unknown>;

/** 標準の設定（要件 4 章の表）。エンジンの定数を使わずに書く。範囲の外の値も書ける */
export const setting = (changes: Json = {}): Json => ({ elements: 8, spacing: 0.5, steer: { by: 'angle', angle: 0 }, ...changes });

/** 標準の状態。出している素子は、書かなければ、設定の素子の数と同じにする */
export const state = (changes: Json = {}): Json => {
  const fields: Json = { setting: setting(), tick: 0, switching: null, ...changes };
  return Object.hasOwn(fields, 'active') ? fields : { ...fields, active: (fields.setting as Json).elements };
};

export const without = (json: Json, ...keys: string[]): Json => Object.fromEntries(Object.entries(json).filter(([key]) => !keys.includes(key)));
