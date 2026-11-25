import { test, expect } from '@playwright/test'

test.describe('Smoke: основные страницы', () => {
  test('S1: главная открывается и отдаёт навигацию', async ({ page }) => {
    const res = await page.goto('/')
    expect(res?.status()).toBe(200)

    // Навигация присутствует (desktop-панель или мобильный бар)
    await expect(page.getByRole('navigation').first()).toBeVisible()
  })

  test('S2: на главной есть лента или пустое состояние', async ({ page }) => {
    await page.goto('/')

    const emptyState = page.getByText('Пока здесь нет видео')
    const feedVideo = page.locator('video').first()

    // Одно из двух должно присутствовать
    await expect(emptyState.or(feedVideo)).toBeVisible({ timeout: 20_000 })
  })

  test('S3: страница поиска открывается и содержит поле поиска', async ({ page }) => {
    const res = await page.goto('/explore')
    expect(res?.status()).toBe(200)

    await expect(page.getByLabel('Поиск видео или авторов')).toBeVisible()
  })

  test('S4: несуществующее видео отдаёт 404', async ({ page }) => {
    const res = await page.goto('/video/00000000-0000-0000-0000-000000000000')
    expect(res?.status()).toBe(404)
  })

  test('S5: страница входа открывается', async ({ page }) => {
    const res = await page.goto('/login')
    expect(res?.status()).toBe(200)

    await expect(page.locator('input[type="email"]')).toBeVisible()
  })
})
