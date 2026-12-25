import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const DEV_PROXY_TARGET = (process.env.VITE_DEV_PROXY_TARGET || 'http://127.0.0.1:8000').replace(
  /\/+$/,
  ''
);
const DEV_WS_TARGET = DEV_PROXY_TARGET.replace(/^http/i, 'ws');

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': {
        target: DEV_PROXY_TARGET,
        changeOrigin: true,
      },
      '/health': {
        target: DEV_PROXY_TARGET,
        changeOrigin: true,
      },
      '/ws': {
        target: DEV_WS_TARGET,
        ws: true,
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
