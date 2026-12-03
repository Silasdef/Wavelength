import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const SERVER_PORT = Number(process.env.PORT ?? 3210);
// Sous-chemin où le jeu est servi (ex. « /diapason/ » derrière la Ludothèque). Par défaut : racine.
const BASE = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base: BASE,
  root: 'client',
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/socket.io': { target: `http://localhost:${SERVER_PORT}`, ws: true },
      '/api': { target: `http://localhost:${SERVER_PORT}` },
    },
  },
  build: { outDir: '../dist', emptyOutDir: true },
});
