/* global process */
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

const LIVE_DB_TESTS = [
  'src/tests/dataPersistenceAudit.test.js',
  'src/tests/healthFoodPersistence.test.js',
  'src/tests/realUserDogfooding.test.js',
  'src/tests/twoUserIsolation.test.js',
  'src/tests/dexAuthoritativePipeline.test.js',
  'src/tests/liveSmoke.test.js',
  'src/tests/verifyRemoteSchemaPostDeployment.test.js',
  'src/tests/wealthLiveBrowserFlow.test.js'
]

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // v1: keep the first download small. Big or hidden-module chunks
        // (food database, Wealth, Health, Food, Showcase) load on demand
        // from the network instead of being precached on first visit.
        maximumFileSizeToCacheInBytes: 600 * 1024,
        globPatterns: [
          '**/*.{js,css,html,ico,svg}',
          'icons/manifest-icon-*.png',
          'favicon*.png'
        ],
        globIgnores: [
          '**/globalCanonicalFoods-*.js',
          '**/globalFoodAliases-*.js',
          '**/canonicalFoods-*.js',
          '**/indianFoods-*.js',
          '**/Wealth-*.js',
          '**/Health-*.js',
          '**/Food-*.js',
          '**/Showcase5Tabs-*.js',
          '**/qa_screenshots/**',
          '**/screenshots/**'
        ],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              }
            }
          }
        ]
      },
      includeAssets: [
        'favicon.ico',
        'robots.txt',
        'icons/*.png'
      ],
      manifest: false
    })
  ],
  build: {
    emptyOutDir: false
  },
  test: {
    testTimeout: 20000,
    include: ['src/tests/**/*.test.{js,jsx}'],
    // These suites sign in to the LIVE Supabase project. They only run when
    // asked for (ZYRBIT_LIVE_TESTS=1 npm test), so offline runs stay green
    // and real regressions don't hide in network noise.
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      ...(process.env.ZYRBIT_LIVE_TESTS === '1' ? [] : LIVE_DB_TESTS)
    ]
  }
})
