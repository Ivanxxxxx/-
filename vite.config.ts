import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173 },
  build: {
    // 国产系统常见浏览器内核偏旧（Chromium 79~90 / 麒麟自带浏览器），
    // 把语法降级到 es2018，避免 “Unexpected token” 导致白屏
    target: ['es2018', 'chrome70', 'edge79', 'firefox78', 'safari13'],
  },
});
