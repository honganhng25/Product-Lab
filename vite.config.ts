import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Each build gets an id. It is stamped on the script and style links so browsers fetch the new
// files straight after a deploy, and written to version.json so an open tab can tell it is stale.
const BUILD = Date.now().toString(36);
const stamp = () => ({
  name: 'build-stamp',
  transformIndexHtml: (html: string) => html.replace(/(assets\/app\.(?:js|css))"/g, `$1?v=${BUILD}"`),
  generateBundle(this: any) { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) }); },
});

// Fixed output names so each publish replaces the same files.
export default defineConfig({
  base: './',
  plugins: [react(), stamp()],
  define: { __BUILD__: JSON.stringify(BUILD) },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  build: {
    target: 'es2020',
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/app.js',
        chunkFileNames: 'assets/[name].js',
        assetFileNames: 'assets/app.[ext]',
      },
    },
  },
});
