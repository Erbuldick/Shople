import { expect, type Page } from '@playwright/test'

/**
 * Вход тестовым пользователем.
 *
 * Кнопка «Войти» существует в SSR-разметке до гидратации: если кликнуть
 * слишком рано, обработчик ещё не подписан, клик уходит в пустоту и страница
 * остаётся на `/login`. Особенно часто это ловится на холодном dev-сервере
 * в параллельных воркерах, поэтому клик повторяется, пока не начнётся переход.
 */
export const E2E_EMAIL = process.env.E2E_EMAIL
export const E2E_PASSWORD = process.env.E2E_PASSWORD
export const hasCreds = Boolean(E2E_EMAIL && E2E_PASSWORD)

export async function login(page: Page, attempts = 5): Promise<void> {
  if (!E2E_EMAIL || !E2E_PASSWORD) {
    throw new Error('Нет E2E_EMAIL / E2E_PASSWORD в окружении')
  }

  await page.goto('/login')
  await page.waitForLoadState('networkidle')

  await page.fill('#email', E2E_EMAIL)
  await page.fill('#password', E2E_PASSWORD)

  const submit = page.getByRole('button', { name: 'Войти' })

  for (let attempt = 0; attempt < attempts; attempt++) {
    await submit.click()
    try {
      await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 8_000 })
      return
    } catch {
      // форма ещё не гидратировалась — ждём и пробуем снова
      await page.waitForTimeout(500)
    }
  }

  throw new Error('Вход не выполнился: форма не отреагировала на клик')
}

/** Выход из аккаунта (кнопка в сайдбаре). */
export async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Выйти' }).first().click()
  await expect(page).toHaveURL(/\/login|\/$/, { timeout: 15_000 })
}
