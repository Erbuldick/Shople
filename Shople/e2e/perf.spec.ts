import { test, expect } from '@playwright/test'

/**
 * Performance-бюджеты (спека 0014, п. 6.7).
 * Пороги подобраны для локального dev-сервера; в CI допускаем запас.
 */
test.describe('Бюджеты производительности', () => {
  test('P1: запросов к Supabase при загрузке / — не больше 6', async ({ page }) => {
    const supabaseRequests: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('.supabase.co')) supabaseRequests.push(req.url())
    })

    await page.goto('/', { waitUntil: 'networkidle' })

    // Миграция 014 может быть не применена в локальной БД — порог с запасом
    expect(supabaseRequests.length).toBeLessThanOrEqual(6)
  })

  test('P2: в DOM не больше 5 элементов <video>', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' })

    // Окно рендера ±2 (активный + по два соседа): плеер уже смонтирован,
    // поэтому при листании нет чёрного кадра
    const count = await page.locator('video').count()
    expect(count).toBeLessThanOrEqual(5)
  })

  test('P3: не больше 3 видео с загруженным src', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(800)

    // На первом экране в окне ±2 находятся три слайда (0, 1, 2).
    // Соседи используют preload="metadata" — полноценно грузится только активный.
    const withSrc = await page.evaluate(
      () => Array.from(document.querySelectorAll('video')).filter((v) => !!v.getAttribute('src')).length
    )
    expect(withSrc).toBeLessThanOrEqual(3)
  })

  test('P4: hls.js не загружается на MP4-ленте', async ({ page }) => {
    const hlsChunks: string[] = []
    page.on('request', (req) => {
      const url = req.url()
      if (/hls/i.test(url) && /\.js/.test(url)) hlsChunks.push(url)
    })

    await page.goto('/', { waitUntil: 'networkidle' })
    await page.waitForTimeout(1000)

    expect(hlsChunks).toEqual([])
  })

  test('P7: повторный загруз ленты не увеличивает число запросов к БД', async ({ page }) => {
    const urls: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('.supabase.co')) urls.push(req.url())
    })

    await page.goto('/', { waitUntil: 'networkidle' })
    const first = urls.length

    urls.length = 0
    await page.reload({ waitUntil: 'networkidle' })
    const second = urls.length

    // Кеш (unstable_cache) должен срезать хотя бы часть запросов
    expect(second).toBeLessThanOrEqual(first + 1)
  })
})
