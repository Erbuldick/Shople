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

  test('S6: robots.txt закрывает кабинет и ссылается на sitemap', async ({ request }) => {
    const res = await request.get('/robots.txt')
    expect(res.status()).toBe(200)

    const body = await res.text()
    expect(body).toContain('Sitemap:')
    expect(body).toContain('/profile/')
    expect(body).toContain('/api/')
  })

  test('S7: sitemap.xml содержит разделы и страницы видео', async ({ request }) => {
    const res = await request.get('/sitemap.xml')
    expect(res.status()).toBe(200)

    const body = await res.text()
    expect(body).toContain('<urlset')
    expect(body).toContain('/trending')

    // Черновики и отклонённые в карту не попадают — проверяем на публичной странице
    const videoIds = Array.from(body.matchAll(/\/video\/([0-9a-f-]{36})/g)).map((m) => m[1])
    for (const id of videoIds.slice(0, 3)) {
      const page = await request.get(`/video/${id}`)
      expect(page.status()).toBe(200)
    }
  })

  test('S8: пока данные не пришли, показывается скелетон, а не пустой экран', async ({ page }) => {
    // Prefetch с ленты кладёт каталог в кеш, и клик открывает готовый /explore
    // без каркаса. Задержка на сервере включает loading.tsx до данных.
    const skeleton = page.getByTestId('video-grid-skeleton')
    const skeletonVisible = expect(skeleton).toBeVisible({ timeout: 10_000 })
    await page.goto('/explore?delay=1', { waitUntil: 'commit' })
    await skeletonVisible
    await expect(page.getByLabel('Поиск видео или авторов')).toBeVisible({ timeout: 20_000 })
    await expect(skeleton).toHaveCount(0)
  })
})
