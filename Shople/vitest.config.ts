import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'harness/tests/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'proxy', 'harness/tests/index.ts'],
    css: false,
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'lcov'],
      include: ['src/lib/**', 'src/hooks/**', 'src/components/**'],
      exclude: [
        'src/**/*.test.*',
        'src/**/*.spec.*',
        'src/test/**',
        // Тонкие обёртки клиентов Supabase
        'src/lib/supabase/**',
        // Интеграция отложена (VdoHide/Mobzio)
        'src/lib/mobzio.ts',
        // Презентационные компоненты — проверяются e2e (см. спеку 0014, п. 6.8)
        'src/components/navigation/AppSidebar.tsx',
        'src/components/navigation/BottomBar.tsx',
        'src/components/navigation/NavContainer.tsx',
        'src/components/navigation/icons.tsx',
        'src/components/player/FeedItem.tsx',
        'src/components/explore/**',
        'src/components/video/PublicVideoPage.tsx',
        'src/components/profile/VideoCardClient.tsx',
        'src/components/profile/VideoEditModal.tsx',
        'src/components/profile/VideoPreviewModal.tsx',
        'src/components/auth/CreatorStudioLayout.tsx',
        'src/components/upload/**',
      ],
      // Порог из спеки 0014: логика и компоненты с поведением.
      thresholds: {
        lines: 75,
        functions: 70,
        branches: 65,
        statements: 75,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
