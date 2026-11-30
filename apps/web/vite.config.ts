import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: true,
    port: 5173,
    // The mini-app is opened through tunnels and preview proxies with arbitrary hostnames.
    allowedHosts: true,
    proxy: { '/api': 'http://localhost:3000' },
  },
});
