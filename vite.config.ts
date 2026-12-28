import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // GitHub Pages では /array-lens/ の下に置く。公開のしくみが VITE_BASE_PATH で渡す（docs/architecture.md 4.17 の 7）
  base: process.env['VITE_BASE_PATH'] ?? '/',
  plugins: [react(), tailwindcss()],
  build: {
    // 名前と空白だけを縮め、式は書き換えない。書き換えると、1 か所でしか呼ばない関数が、呼ぶたびに作り直される形になり、
    // 間隔のドラッグの 1 コマが 2 倍の時間になる（docs/architecture.md 4.2）
    rolldownOptions: { output: { minify: { compress: false, mangle: true, codegen: true } } },
  },
});
