/// <reference types="vitest" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { SHOP_NAME } from './src/brand';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.js',
        registerType: 'prompt', // Finding #7: Changed from autoUpdate to prompt
        injectRegister: 'auto',

        // PWA Web App Manifest — required for "Add to Home Screen"
        manifest: {
          name: `AuraDesk — ${SHOP_NAME}`,
          short_name: 'AuraDesk',
          description: `Sistem kasir dan janji temu offline-first untuk ${SHOP_NAME}.`,
          // Match the primary theme surfaces in src/index.css.
          theme_color: '#2B7A78',
          background_color: '#F3F9F8',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          icons: [
            {
              src: 'assets/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'assets/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },

        // injectManifest options
        injectManifest: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
          // The PWA plugin already precaches the manifest icons with content revisions.
          globIgnores: ['**/node_modules/**/*', 'assets/pwa-*.png'],
        },

        // Dev mode — enables service worker during `npm run dev` for testing
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
    ],

    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },

    server: {
      // Disable HMR & file watching when DISABLE_MHR env var is set (AI Studio compatibility)
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },

    test: {
      exclude: [
        '**/node_modules/**',
        '**/dist/**',
        '**/tests/**',
        '**/.{git,cache}/**',
      ],
    },
  };
});
