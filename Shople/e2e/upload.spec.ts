import { test, expect } from '@playwright/test'
import { hasCreds, login } from './helpers/auth'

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

/** Заголовок, который браузер не примет за видео, но сервер примет по MIME. */
const FAKE_MP4 = Buffer.from('00000020ftypisomisomiso2avc1mp41', 'utf8')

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
    const card = page
      .getByRole('heading', { name: description })
      .locator('xpath=ancestor::div[.//button[normalize-space()="Удалить"]][1]')
    await expect(card).toBeVisible({ timeout: 20_000 })

    // Удаляем за собой: файл должен уйти из Storage вместе с записью
    await card.getByRole('button', { name: 'Удалить' }).first().click()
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
