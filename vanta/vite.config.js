import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// The intro module lives beside the app (../intro/src) and is shared, not copied.
const intro = fileURLToPath(new URL('../intro/src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@intro': intro } },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    fs: { allow: ['..'] },
    watch: { ignored: ['**/src-tauri/**'] },
  },
  envPrefix: ['VITE_', 'TAURI_ENV_'],
  build: { target: ['es2022', 'safari16'], chunkSizeWarningLimit: 1200 },
});
