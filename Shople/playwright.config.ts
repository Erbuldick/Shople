import { defineConfig, devices } from '@playwright/test'

// Отдельный порт, чтобы интеграционные тесты не конфликтовали
// с запущенным вручную `npm run dev` на 3000
const E2E_PORT = 3100
const E2E_URL = `http://localhost:${E2E_PORT}`

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // 2 воркера: dev-сервер один, а видео-тесты жрут сеть; 5 воркеров давали флейки
  workers: process.env.CI ? 2 : 2,
  reporter: 'list',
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
  // иначе можно случайно подключиться к чужому/устаревшему серверу
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npm run dev -- -p ${E2E_PORT}`,
        url: E2E_URL,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          NEXT_TELEMETRY_DISABLED: '1',
        },
      },
})
