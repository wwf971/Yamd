import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  base: '/home/',
  // YAMD_VERSION=jotai|mobx shows that version's tests on the test page
  // (tester/main.jsx); without it every version's tests are shown.
  envPrefix: ['VITE_', 'YAMD_'],
  esbuild: {
    loader: 'tsx',
    include: /\.(js|jsx|ts|tsx)$/,
  },
  optimizeDeps: {
    esbuildOptions: {
      loader: {
        '.js': 'jsx',
      },
    },
  },
  build: {
    rollupOptions: {
      input: path.resolve(__dirname, 'index.html'),
    },
  },
  resolve: {
    alias: {
      // '@' is used by the jotai version only.
      '@': path.resolve(__dirname, 'jotai/src'),
    },
  },
  server: {
    port: 5179,
  },
});
