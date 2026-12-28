import { defineConfig, devices } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Отдельный порт, чтобы интеграционные тесты не конфликтовали
// с запущенным вручную `npm run dev` на 3000
const E2E_PORT = 3100
const E2E_URL = `http://localhost:${E2E_PORT}`

// Playwright не читает .env.local сам — подхватываем креды тестового
// пользователя вручную, чтобы auth-сценарии работали локально и в CI.
const envPath = resolve(process.cwd(), '.env.local')
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/)
    if (!match) continue
    const [, key, rawValue] = match
    if (process.env[key] !== undefined) continue
    process.env[key] = rawValue.replace(/^["']|["']$/g, '')
  }
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // В CI один воркер: один dev-сервер, меньше гонок при холодном старте и логине
  workers: process.env.CI ? 1 : 2,
  reporter: process.env.CI
    ? [
        ['list'],
        ['html', { open: 'never', outputFolder: 'playwright-report' }],
      ]
    : 'list',
  timeout: 60_000,
  use: {
    baseURL: process.env.E2E_BASE_URL || E2E_URL,
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // Свой dev-сервер на отдельном порту: reuseExistingServer выключен,
  // иначе можно случайно подключиться к чужому/устаревшему серверу.
  // Отдельная папка сборки (.next-e2e) — чтобы сервер тестов не делил
  // артефакты с локальным `npm run dev` на 3000.
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run dev -- -p ${E2E_PORT}`,
        url: E2E_URL,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          NEXT_TELEMETRY_DISABLED: '1',
          NEXT_DIST_DIR: '.next-e2e',
          // Наследованный NODE_ENV=production ломает `next dev` (middleware / edge).
          NODE_ENV: 'development',
        },
      },
})
