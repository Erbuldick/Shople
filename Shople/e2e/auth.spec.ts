import { test, expect, type Page } from '@playwright/test'

/**
 * Сквозные сценарии авторизованного пользователя.
 *
 * Требуют тестового пользователя в Supabase: E2E_EMAIL / E2E_PASSWORD
 * (локально — в `.env.local`, в CI — в secrets). Без них тесты пропускаются,
 * чтобы не падать на окружении без данных.
 */
const EMAIL = process.env.E2E_EMAIL
const PASSWORD = process.env.E2E_PASSWORD

const hasCreds = Boolean(EMAIL && PASSWORD)

async function login(page: Page) {
  await page.goto('/login')
  await page.fill('#email', EMAIL!)
  await page.fill('#password', PASSWORD!)
  await page.getByRole('button', { name: 'Войти' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20_000 })
}

/**
 * Открывает ленту и дожидается гидратации React.
 * Без этого клик по кнопке может уйти в серверную разметку до подписки обработчиков.
 */
async function openFeed(page: Page) {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  await page.locator('[data-testid="feed-scroller"]').waitFor({ state: 'visible', timeout: 20_000 })
  await page.waitForTimeout(1500)
}

test.describe('Auth: вход и выход', () => {
  test.skip(!hasCreds, 'нет E2E_EMAIL / E2E_PASSWORD')

  test('A1: верные креды открывают главную', async ({ page }) => {
    await login(page)
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('#email')).toHaveCount(0)
  })

  test('A2: неверный пароль показывает ошибку', async ({ page }) => {
    await page.goto('/login')
    await page.fill('#email', EMAIL!)
    await page.fill('#password', 'AbsolutelyWrongPassword1!')
    await page.getByRole('button', { name: 'Войти' }).click()

    await expect(page.getByText(/Неверный email или пароль/i)).toBeVisible({ timeout: 15_000 })
    await expect(page).toHaveURL(/\/login/)
  })

  test('A3: кабинет доступен только после входа', async ({ page }) => {
    // Без сессии — редирект на логин
    await page.goto('/profile')
    await expect(page).toHaveURL(/\/login/)

    await login(page)
    await page.goto('/profile')
    await expect(page).toHaveURL(/\/profile/)
  })

  test('A4: выход завершает сессию', async ({ page }) => {
    await login(page)
    await page.goto('/profile')

    const res = await page.request.post('/api/auth/logout')
    expect(res.status()).toBeLessThan(400)

    await page.goto('/profile')
    await expect(page).toHaveURL(/\/login/)
  })
})

test.describe('Auth: действия в ленте', () => {
  test.skip(!hasCreds, 'нет E2E_EMAIL / E2E_PASSWORD')

  test('A5: лайк ставится и снимается', async ({ page }) => {
    await login(page)
    await openFeed(page)

    const activeSlide = page.locator('[data-active="true"]')
    // В разметке две панели действий (мобильная и десктопная) — берём видимую
    const likeButton = activeSlide.locator('button[aria-label="Нравится"]:visible').first()
    test.skip((await likeButton.count()) === 0, 'в ленте нет видео')

    const counter = likeButton.locator('span').first()
    const before = (await counter.innerText()).trim()

    // dispatchEvent: scroll-snap двигает слайд, а force-клик бьёт по координатам
    // и попадает в overlay — событие же уходит прямо в элемент
    await likeButton.dispatchEvent('click')
    await expect(counter).not.toHaveText(before, { timeout: 15_000 })

    // Даём запросу завершиться: во время него повторный клик игнорируется
    await page.waitForTimeout(1500)

    // Повторный клик снимает лайк
    await likeButton.dispatchEvent('click')
    await expect(counter).toHaveText(before, { timeout: 15_000 })
  })

  test('A6: комментарий отправляется и удаляется', async ({ page }) => {
    await login(page)
    await openFeed(page)

    // По умолчанию открыта вкладка «Товары» — переключаемся на комментарии
    const commentsTab = page.locator('[data-active="true"]').getByRole('tab', { name: 'Комментарии' })
    if ((await commentsTab.count()) > 0) {
      await commentsTab.first().dispatchEvent('click')
    }

    const input = page.getByPlaceholder('Написать комментарий...').first()
    test.skip((await input.count()) === 0, 'панель комментариев недоступна')

    const text = `e2e-комментарий ${Date.now()}`
    await input.fill(text)
    await page.getByRole('button', { name: 'Отправить комментарий' }).first().dispatchEvent('click')

    await expect(page.getByText(text)).toBeVisible({ timeout: 15_000 })

    // Удаляем за собой, чтобы не засорять базу
    const commentRow = page
      .getByText(text)
      .locator('xpath=ancestor::*[.//button[@aria-label="Удалить комментарий"]][1]')
    await commentRow.getByRole('button', { name: 'Удалить комментарий' }).first().dispatchEvent('click')
    await expect(page.getByText(text)).toHaveCount(0, { timeout: 15_000 })
  })

  test('A7: модалка жалобы валидирует причину', async ({ page }) => {
    await login(page)
    await openFeed(page)

    // В разметке две панели действий (мобильная и десктопная) — берём видимую
    const reportButton = page
      .locator('[data-active="true"] button[aria-label="Пожаловаться"]:visible')
      .first()
    test.skip((await reportButton.count()) === 0, 'в ленте нет видео')

    // dispatchEvent: scroll-snap двигает слайд, force-клик попадает в overlay
    await reportButton.dispatchEvent('click')

    const modal = page.getByTestId('report-modal')
    await expect(modal).toBeVisible({ timeout: 15_000 })

    const submit = modal.getByTestId('report-submit')
    // Пустая причина — отправка заблокирована
    await expect(submit).toBeDisabled()

    await modal
      .getByPlaceholder('Опишите проблему (минимум 10 символов)')
      .fill('Коротко')
    await expect(submit).toBeDisabled()

    await modal
      .getByPlaceholder('Опишите проблему (минимум 10 символов)')
      .fill('E2E-проверка валидации формы жалобы')
    await expect(submit).toBeEnabled()

    // Не отправляем: жалоба необратима и при 3+ прогонах скрыла бы видео
    await modal.getByRole('button', { name: 'Отмена' }).click()
    await expect(modal).toHaveCount(0)
  })
})
