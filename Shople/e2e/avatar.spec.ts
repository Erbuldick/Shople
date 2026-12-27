import { test, expect } from '@playwright/test'
import { hasCreds, login } from './helpers/auth'

/**
 * Аватар профиля: загрузка, отображение в навигации, удаление.
 *
 * Файл — минимальный PNG из буфера: браузер сам обрежет его в квадрат 512×512
 * и сожмёт в JPEG, поэтому проверяем результат (картинка с `/Avatars/` в
 * превью и в сайдбаре), а не исходный файл.
 *
 * Аккаунт возвращается в исходное состояние: после теста аватара нет.
 */

/** 1×1 PNG — достаточно, чтобы canvas смог нарисовать и закодировать JPEG. */
const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

test.describe('Аватар профиля', () => {
  test.skip(!hasCreds, 'нет E2E_EMAIL / E2E_PASSWORD')

  test.afterEach(async ({ page }) => {
    // Что бы ни случилось, аватар не остаётся у тестового аккаунта
    await page.request.delete('/api/profile/avatar').catch(() => {})
  })

  test('P2: фото загружается, видно в навигации и удаляется', async ({ page }) => {
    test.setTimeout(120_000)

    await login(page)
    await page.goto('/profile/settings', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle')

    const uploader = page.getByTestId('avatar-uploader')
    await expect(uploader).toBeVisible({ timeout: 30_000 })

    const preview = uploader.locator(`img[src*="/Avatars/"]`)

    // Разметка появляется до гидратации: если файл подсунуть слишком рано,
    // onChange ещё не подписан и выбор «теряется». Подкидываем повторно,
    // пока не появится либо картинка, либо сообщение об ошибке.
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.locator('#avatar-input').setInputFiles({
        name: 'avatar.png',
        mimeType: 'image/png',
        buffer: PNG_1PX,
      })

      const outcome = await Promise.race([
        preview.waitFor({ state: 'visible', timeout: 10_000 }).then(() => 'img'),
        uploader
          .getByRole('alert')
          .first()
          .waitFor({ state: 'visible', timeout: 10_000 })
          .then(() => 'alert'),
      ]).catch(() => 'none')

      if (outcome === 'img') break
      if (outcome === 'alert') {
        const text = await uploader.getByRole('alert').first().textContent()
        throw new Error(`Загрузка аватара отклонена: ${text}`)
      }
    }

    // Появилось превью с публичного URL bucket Avatars
    await expect(preview).toBeVisible({ timeout: 30_000 })
    const src = await preview.getAttribute('src')
    expect(src).toContain('/Avatars/')

    // Тот же файл в сайдбаре — значит, навигация обновилась после загрузки
    await expect(page.locator(`aside img[src="${src}"]`)).toBeVisible({ timeout: 20_000 })

    // Переживает перезагрузку
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.locator(`aside img[src="${src}"]`)).toBeVisible({ timeout: 30_000 })

    // Удаление возвращает букву имени
    await page.getByRole('button', { name: 'Удалить', exact: true }).click()
    await expect(page.getByTestId('avatar-uploader').locator('img')).toHaveCount(0, {
      timeout: 30_000,
    })
    await expect(page.getByTestId('avatar-uploader').locator('[aria-hidden="true"]')).toHaveCount(1)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('avatar-uploader').locator('img')).toHaveCount(0, {
      timeout: 30_000,
    })
    await expect(page.locator('aside img')).toHaveCount(0)
  })
})
