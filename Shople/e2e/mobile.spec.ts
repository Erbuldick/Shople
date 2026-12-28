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
    await page.waitForLoadState('domcontentloaded')

    const products = page.getByRole('button', { name: /Товары/ }).first()
    const comments = page.getByRole('button', { name: /Комментарии/ }).first()
    await products
      .or(comments)
      .first()
      .waitFor({ state: 'visible', timeout: 20_000 })
      .catch(() => {})

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(overflow).toBeLessThanOrEqual(1)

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
    const commentsBtn = page.getByRole('button', { name: 'Комментарии' }).first()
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

  test('E11: лист товаров прокручивается, лента остаётся на месте', async ({ page }) => {
    await page.goto('/')

    const productsBtn = page.getByRole('button', { name: 'Товары' }).first()
    const hasButton = await productsBtn
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!hasButton, 'Нет кнопки товаров')

    const scroller = page.getByTestId('feed-scroller')
    const feedBefore = await scroller.evaluate((el) => el.scrollTop)

    // SSR-кнопка может не успеть получить обработчик — кликаем с повтором
    const closeBtn = page.getByRole('button', { name: 'Закрыть панель' })
    let opened = false
    for (let i = 0; i < 8 && !opened; i++) {
      await productsBtn.click().catch(() => {})
      opened = (await closeBtn.count()) > 0
      if (!opened) await page.waitForTimeout(400)
    }
    await expect(closeBtn).toBeVisible()

    const panel = page.locator('[data-panel-scroll]').first()
    await expect(panel).toBeVisible()
    await panel.evaluate((el) => {
      const spacer = document.createElement('div')
      spacer.style.height = '1200px'
      el.appendChild(spacer)
    })

    await panel.hover()
    await page.mouse.wheel(0, 500)
    await expect.poll(async () => panel.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)

    expect(await scroller.evaluate((el) => el.scrollTop)).toBe(feedBefore)
    await expect(scroller).toHaveAttribute('data-feed-locked', 'true')
  })

  test('мобильная навигация: BottomBar виден, сайдбар скрыт', async ({ page }) => {
    await page.goto('/explore')

    const bottomBar = page.locator('nav[aria-label="Мобильная навигация"]')
    await expect(bottomBar).toBeVisible()
    const pill = page.getByTestId('nav-pill')
    await expect(pill).toBeAttached()
    // Ползунок появляется после layout; при opacity: 0 Playwright считает элемент скрытым.
    await expect
      .poll(() => pill.evaluate((el) => Number.parseFloat(getComputedStyle(el).opacity)), {
        timeout: 10_000,
      })
      .toBeGreaterThan(0.5)

    const sidebar = page.locator('aside').first()
    await expect(sidebar).toBeHidden()
  })

  test('кадр ленты остаётся 9:16 и целиком помещается в широкое окно', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 900 })
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    const frame = page.getByTestId('feed-frame')
    const hasFrame = await frame
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false)
    test.skip(
      !hasFrame,
      'Лента пуста (demo без Supabase или нет видео) — FeedStage с feed-frame не монтируется'
    )

    const box = await frame.boundingBox()
    expect(box).not.toBeNull()
    expect(box!.width / box!.height).toBeGreaterThan(0.54)
    expect(box!.width / box!.height).toBeLessThan(0.58)
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(820 + 1)
    expect(box!.y + box!.height).toBeLessThanOrEqual(900 + 1)
  })
})

test.describe('Планшет и десктоп', () => {
  test('/explore: сайдбар виден на 1440px', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/explore')

    await expect(page.locator('aside').first()).toBeVisible()
  })
})
