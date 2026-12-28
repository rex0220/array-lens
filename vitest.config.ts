import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// テストは 2 つの環境で動かす。どちらも `npm test` の 1 回で動く（docs/architecture.md 4.16）
/** 1 つのテストの制限（ミリ秒）。点滅を調べるテストは、全部の画素を 1 目盛りごとに見るので、標準の 5 秒を超える */
const testTimeout = 180_000;
export default defineConfig({
  test: {
    projects: [
      {
        // エンジンと、画面のモデルのテストは、DOM の無い Node.js の上で動かす（要件 ENG-01）
        test: { name: 'node', environment: 'node', testTimeout, include: ['tests/**/*.test.ts'] },
      },
      {
        // 画面を動かすテスト。happy-dom の上で動かす
        plugins: [react()],
        test: { name: 'dom', environment: 'happy-dom', testTimeout, include: ['tests/ui/**/*.test.tsx'], setupFiles: ['tests/ui/setup.ts'] },
      },
    ],
  },
});
