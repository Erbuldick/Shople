import { test, expect } from '@playwright/test'
import { hasCreds, login } from './helpers/auth'

/**
 * Редактор товаров: правка карточки, добавление второго маркетплейса,
 * перестановка стрелками и отвязка.
 *
 * Видео создаётся через API (`/api/upload`) — так тест не зависит от формы
 * загрузки и не тратит минуту на прогресс. Дальше всё делается через интерфейс:
 * именно он и есть предмет проверки. В конце видео удаляется, чтобы тестовые
 * данные не оставались в аккаунте.
 *
 * Облачка (спека 0030) живут в ленте, на странице видео и в каталоге; в
 * редакторе строки плоские, поэтому порядок проверяем по кнопкам строки:
 * у первого товара стрелка «выше» недоступна.
 */

/** Заголовок, который сервер принимает по MIME, но браузер не декодирует. */
const FAKE_MP4 = Buffer.from('00000020ftypisomisomiso2avc1mp41', 'utf8')

const OZON_URL = 'https://www.ozon.ru/product/e2e-tovar-111111/'
const WB_URL = 'https://www.wildberries.ru/catalog/222222/detail.aspx'

test.describe('Редактор товаров', () => {
  test.skip(!hasCreds, 'нет E2E_EMAIL / E2E_PASSWORD')

  test('P1: правка, добавление, перестановка и отвязка товара', async ({ page }) => {
    test.setTimeout(240_000)

    const title = `E2E товары ${Date.now()}`

    await login(page)

    // Черновик с одним товаром Ozon — через API, чтобы не зависеть от формы
    const created = await page.request.post('/api/upload', {
      multipart: {
        video: { name: 'e2e-clip.mp4', mimeType: 'video/mp4', buffer: FAKE_MP4 },
        title,
        description: title,
        productUrl: OZON_URL,
      },
    })

    expect(created.ok()).toBeTruthy()
    const payload = await created.json()
    const videoId: string = payload.video.id
    expect(payload.productsLinked).toBe(1)

    const dialog = page.getByRole('dialog')
    const titleInputs = () => dialog.locator('input[id^="product-title-"]')

    try {
      await page.goto('/profile/videos', { waitUntil: 'domcontentloaded' })
      await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 30_000 })
      await page.getByRole('button', { name: 'Изменить' }).first().click()

      await expect(dialog).toBeVisible({ timeout: 20_000 })
      await expect(titleInputs()).toHaveCount(1, { timeout: 20_000 })

      // Правка названия и цены
      await titleInputs().first().fill('E2E фитолампа')
      await dialog.locator('input[id^="product-price-"]').first().fill('1990')
      await dialog.getByRole('button', { name: 'Сохранить' }).first().click()
      await expect(dialog.getByText('Сохранено').first()).toBeVisible({ timeout: 20_000 })

      // Добавляем товар WB: вторая строка и счётчик
      await dialog.getByRole('button', { name: '+ Добавить товар' }).click()
      await dialog.getByLabel('Ссылка на товар').fill(WB_URL)
      await dialog.getByRole('button', { name: 'Добавить', exact: true }).click()

      await expect(titleInputs()).toHaveCount(2, { timeout: 30_000 })
      await expect(dialog.getByText(/2 · до 5 на маркетплейс/)).toBeVisible({ timeout: 10_000 })

      // Поднимаем WB выше Ozon: у WB стрелка «выше» становится недоступной,
      // а у Ozon — доступной. Это и есть «WB первый».
      await expect(dialog.getByRole('button', { name: /^Выше: Товар Wildberries/ })).toBeEnabled({
        timeout: 20_000,
      })
      // Ждём именно ответ на перестановку: без этого проверка ниже могла
      // начаться раньше, чем сервер вернул новый порядок
      const [orderRes] = await Promise.all([
        page
          .waitForResponse((r) => r.url().includes('/products/order'), { timeout: 15_000 })
          .catch(() => null),
        dialog.getByRole('button', { name: /^Выше: Товар Wildberries/ }).click(),
      ])
      expect(orderRes?.status()).toBe(200)

      await expect(dialog.getByRole('button', { name: /^Выше: Товар Wildberries/ })).toBeDisabled({
        timeout: 20_000,
      })

      // Порядок сохранился на сервере: после перезагрузки WB по-прежнему первый
      await page.reload({ waitUntil: 'domcontentloaded' })
      await page.getByRole('button', { name: 'Изменить' }).first().click()
      await expect(titleInputs()).toHaveCount(2, { timeout: 30_000 })
      await expect(dialog.getByRole('button', { name: /^Выше: Товар Wildberries/ })).toBeDisabled({
        timeout: 20_000,
      })

      // Отвязываем WB: остаётся одна строка, и название Ozon не потеряно
      await dialog.getByRole('button', { name: 'Убрать товар Wildberries' }).click()
      await page.getByRole('button', { name: 'Да', exact: true }).click()
      await expect(titleInputs()).toHaveCount(1, { timeout: 20_000 })
      await expect(titleInputs().first()).toHaveValue('E2E фитолампа', { timeout: 20_000 })
    } finally {
      const removed = await page.request.delete(`/api/videos/${videoId}`)
      expect([200, 204, 404]).toContain(removed.status())
    }
  })
})
