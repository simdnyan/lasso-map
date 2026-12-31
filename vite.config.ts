import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  // ローカル開発時は '/'、GitHub Pages 本番ビルド時は '/lasso-map/' を使用
  base: command === 'build' ? '/lasso-map/' : '/',
}));
