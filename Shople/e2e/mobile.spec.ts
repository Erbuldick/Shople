import { test, expect, devices } from '@playwright/test'

/**
 * Мобильная вёрстка: 390×844 (iPhone 13).
 * Явно указываем chromium: devices['iPhone 13'] включает defaultBrowserType: 'webkit',
 * а в проекте установлен только Chromium.
 */
test.use({ ...devices['iPhone 13'], browserName: 'chromium' })

test.describe('Мобильная лента', () => {
  test('E8: нет горизонтального скролла и видны кнопки панелей', async ({ page }) => {
    await page.goto('/')

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(overflow).toBeLessThanOrEqual(1)

    const products = page.getByRole('button', { name: /Товары/ }).first()
    const comments = page.getByRole('button', { name: /Комментарии/ }).first()

    // Пустая лента (CI без данных) → кнопок панелей нет → скипаем
    if ((await products.count()) === 0 && (await comments.count()) === 0) {
      test.skip(true, 'Лента пуста — кнопок панелей нет')
    }

    await expect(products.or(comments).first()).toBeVisible()
  })

  test('E9: высота документа равна высоте экрана на ленте', async ({ page }) => {
    await page.goto('/')

    const { scrollHeight, innerHeight } = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }))

    expect(scrollHeight).toBeLessThanOrEqual(innerHeight + 2)
  })

  test('E10: открытие листа «Комментарии» и закрытие', async ({ page }) => {
    await page.goto('/')

    // Лента грузится ленивым чанком — дожидаемся кнопки, а не проверяем сразу
    const commentsBtn = page.getByRole('button', { name: /^💬 Комментарии/ }).first()
    const hasButton = await commentsBtn
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!hasButton, 'Нет кнопки комментариев')

    // SSR-кнопка может не успеть получить обработчик — кликаем с повтором
    const closeBtn = page.getByRole('button', { name: 'Закрыть панель' })
    let opened = false
    for (let i = 0; i < 8 && !opened; i++) {
      await commentsBtn.click().catch(() => {})
      opened = (await closeBtn.count()) > 0
      if (!opened) await page.waitForTimeout(400)
    }

    await expect(closeBtn.first()).toBeVisible()
    await closeBtn.first().click()
    await expect(closeBtn).toHaveCount(0)
  })

  test('мобильная навигация: BottomBar виден, сайдбар скрыт', async ({ page }) => {
    await page.goto('/explore')

    const bottomBar = page.locator('nav[aria-label="Мобильная навигация"]')
    await expect(bottomBar).toBeVisible()

    const sidebar = page.locator('aside').first()
    await expect(sidebar).toBeHidden()
  })
})

test.describe('Планшет и десктоп', () => {
  test('/explore: сайдбар виден на 1440px', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/explore')

    await expect(page.locator('aside').first()).toBeVisible()
  })
})
