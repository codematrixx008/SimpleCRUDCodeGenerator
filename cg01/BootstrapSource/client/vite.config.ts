import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:5089', changeOrigin: true, ws: true },
    },
  },
  build: {
    rollupOptions: {
      output: { manualChunks: { 'vendor-react': ['react', 'react-dom'], 'vendor-router': ['react-router'] } },
    },
  },
});
