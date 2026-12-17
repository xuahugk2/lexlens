import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const rootDir = fileURLToPath(new URL('..', import.meta.url));
  const env = { ...loadEnv(mode, rootDir, ''), ...process.env };
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@shared': fileURLToPath(new URL('../shared', import.meta.url)) } },
    server: {
      host: '127.0.0.1',
      port: Number(env.FRONTEND_DEV_PORT ?? 5173),
      strictPort: true,
      proxy: {
        '/api': { target: `http://127.0.0.1:${env.PORT ?? 3000}`, changeOrigin: false },
      },
    },
  };
});
