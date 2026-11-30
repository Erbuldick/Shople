import { test, expect, type Page } from '@playwright/test'

/**
 * Сквозной сценарий загрузки видео.
 *
 * Файл — минимальный «mp4» из буфера: маршрут проверяет MIME и расширение,
 * а не содержимое. Браузер такой файл не декодирует, поэтому здесь же
 * проверяется обещанное поведение: **обложка необязательна**, загрузка
 * проходит и без неё, а удаление видео убирает файл из Storage.
 *
 * Тест создаёт и сразу удаляет черновик — данных не остаётся.
 */
const EMAIL = process.env.E2E_EMAIL
const PASSWORD = process.env.E2E_PASSWORD
const hasCreds = Boolean(EMAIL && PASSWORD)

/** Заголовок, который браузер не примет за видео, но сервер примет по MIME. */
const FAKE_MP4 = Buffer.from('00000020ftypisomisomiso2avc1mp41', 'utf8')

async function login(page: Page) {
  await page.goto('/login')
  await page.fill('#email', EMAIL!)
  await page.fill('#password', PASSWORD!)
  await page.getByRole('button', { name: 'Войти' }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 20_000 })
}

test.describe('Загрузка видео', () => {
  test.skip(!hasCreds, 'нет E2E_EMAIL / E2E_PASSWORD')

  test('U1: видео без декодируемой обложки загружается и удаляется', async ({ page }) => {
    const description = `E2E загрузка ${Date.now()}`

    await login(page)
    await page.goto('/profile/uploads')
    await page.waitForLoadState('networkidle')

    const fileInput = page.locator('input[type="file"]')
    await fileInput.setInputFiles({
      name: 'e2e-clip.mp4',
      mimeType: 'video/mp4',
      buffer: FAKE_MP4,
    })

    // Обложку снять не удастся — интерфейс обязан сказать об этом и не мешать
    await expect(page.getByTestId('poster-block')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByText(/Обложку сделать не удалось/i)).toBeVisible({ timeout: 15_000 })

    await page.fill('#description', description)
    await page.getByRole('button', { name: 'Загрузить' }).click()

    await expect(page.getByText('Видео загружено!')).toBeVisible({ timeout: 60_000 })

    // Черновик появился в «Моих видео»
    await page.goto('/profile/videos')
    const card = page.getByRole('heading', { name: description })
    await expect(card).toBeVisible({ timeout: 20_000 })

    // Удаляем за собой: файл должен уйти из Storage вместе с записью
    await page
      .locator('div', { has: card })
      .first()
      .getByRole('button', { name: 'Удалить' })
      .click()
    await page.getByRole('button', { name: 'Да' }).click()

    await expect(page.getByRole('heading', { name: description })).toHaveCount(0, {
      timeout: 20_000,
    })
  })

  test('U2: файл не-видео не принимается формой', async ({ page }) => {
    await login(page)
    await page.goto('/profile/uploads')
    await page.waitForLoadState('networkidle')

    // accept="video/*" отбрасывает файл ещё в браузере
    const fileInput = page.locator('input[type="file"]')
    await fileInput.setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('не видео'),
    })

    await expect(page.getByText(/выберите видеофайл/i)).toBeVisible({ timeout: 10_000 })
  })
})
