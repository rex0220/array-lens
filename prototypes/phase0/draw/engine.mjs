// 製品の計算（src/engine）を、1 つの JavaScript にまとめる。Phase 1 で使う Vite と同じ道具（rolldown）で、vitest と一緒に入っているもの
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

export async function bundledEngine() {
  const bundle = await rolldown({ input: fileURLToPath(new URL('../../../src/engine/index.ts', import.meta.url)) });
  const { output } = await bundle.generate({ format: 'esm' });
  return output[0].code;
}
