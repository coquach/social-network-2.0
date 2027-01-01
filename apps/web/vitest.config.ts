import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: __dirname,
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['components/**/*.test.{ts,tsx}', 'app/**/*.test.{ts,tsx}'],
  },
  resolve: {
    alias: [
      { find: '@', replacement: path.resolve(__dirname, '.') },
      {
        find: /^@repo\/shared$/,
        replacement: path.resolve(__dirname, '../../packages/shared/src/index.ts'),
      },
      {
        find: /^@repo\/shared\/(.+)$/,
        replacement: path.resolve(__dirname, '../../packages/shared/src/$1'),
      },
    ],
  },
});
