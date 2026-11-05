import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    host: process.env.WEB_HOST ?? '127.0.0.1',
    proxy: {
      '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:4000', changeOrigin: false },
      // Learners' VS Code (Workspace Service reverse proxy), HTTP + WebSocket.
      '/ide': { target: process.env.IDE_URL ?? 'http://127.0.0.1:4101', ws: true },
      '/ws-api': {
        target: process.env.WORKSPACE_URL ?? 'http://127.0.0.1:4100',
        ws: true,
        rewrite: (p) => p.replace(/^\/ws-api/, ''),
      },
    },
  },
  build: { chunkSizeWarningLimit: 6000 },
});
