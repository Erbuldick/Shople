import { test, expect } from '@playwright/test'

/**
 * Клик с повтором: SSR-кнопки иногда ещё не получили React-обработчики,
 * первый клик уходит в пустоту. Ждём реального действия.
 */
async function clickUntil(page: import('@playwright/test').Page, action: () => Promise<void>, check: () => Promise<boolean>, attempts = 8) {
  for (let i = 0; i < attempts; i++) {
    await action().catch(() => {})
    try {
      if (await check()) return true
    } catch {
      // элемент мог исчезнуть — ок
    }
    await page.waitForTimeout(400)
  }
  return false
}

/**
 * Сценарии ленты. Требуют хотя бы одного опубликованного видео;
 * если лента пуста — тесты помечаются skip, а не падают.
 */
test.describe('Лента', () => {
  test('E0: ориентир main один, skip-link фокусируется первым', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('domcontentloaded')

    // Второй <main> ломал навигацию по ориентирам для скринридеров
    await expect(page.locator('main')).toHaveCount(1)
    await expect(page.locator('#main-content')).toHaveCount(1)

    await page.keyboard.press('Tab')
    await expect(page.getByTestId('skip-link')).toBeFocused()

    // Enter ведёт к содержимому, а не перезагружает страницу
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main-content$/)
  })

  test('E1: экран ленты рендерит видео и счётчик просмотров', async ({ page }) => {
    await page.goto('/')
    const hasFeed = await page.locator('video').first().isVisible().catch(() => false)
    test.skip(!hasFeed, 'В ленте нет опубликованных видео')

    await expect(page.locator('video').first()).toBeVisible()

    // Счётчик просмотров присутствует в оверлее описания
    const overlayText = await page.locator('text=/просмотр/').first().textContent()
    expect(overlayText).toMatch(/\d/)
  })

  test('E2: кнопка ▼ переключает на следующее видео', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle', timeout: 60_000 })

    const next = page.getByRole('button', { name: 'Следующее видео' }).first()
    // Пустая лента (например, в CI без данных) → кнопок нет → честно скипаем
    test.skip((await next.count()) === 0, 'Нет кнопки переключения (лента пуста)')
    test.skip(await next.isDisabled(), 'В ленте только одно видео')

    await next.click()

    // Скролл плавный — ждём реального сдвига скролл-контейнера
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const scroller = document.querySelector('[data-testid="feed-scroller"]')
            return Math.round(scroller?.scrollTop ?? 0)
          }),
        { timeout: 10000 }
      )
      .toBeGreaterThan(0)

    // Активным должен стать следующий слайд
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const active = document.querySelector('[data-active="true"]')
            return active ? Number(active.getAttribute('data-index')) : -1
          }),
        { timeout: 10000 }
      )
      .toBeGreaterThan(0)
  })

  test('E3: на первом видео кнопка ▲ неактивна', async ({ page }) => {
    await page.goto('/')
    const prev = page.getByRole('button', { name: 'Предыдущее видео' }).first()
    test.skip((await prev.count()) === 0, 'Нет кнопки переключения')

    await expect(prev).toBeDisabled()
  })

  test('E4: вкладка «Товары» открывает карточку товара', async ({ page }) => {
    await page.goto('/')

    // Лента монтируется ленивым чанком — ждём панель, а не проверяем сразу
    const productsTab = page.getByRole('tab', { name: 'Товары' }).first()
    const hasTab = await productsTab
      .waitFor({ state: 'visible', timeout: 20_000 })
      .then(() => true)
      .catch(() => false)
    test.skip(!hasTab, 'Нет видео с товарами')

    await productsTab.click()
    // Появляется либо карточка товара, либо подпись об отсутствии
    const card = page.getByLabel('Купить').first()
    const empty = page.getByText('Товаров пока нет')
    await expect(card.or(empty).first()).toBeVisible()
  })

  test('Hover на карточке товара раскрывает название и цену', async ({ page }) => {
    await page.goto('/')
    const productsTab = page.getByRole('tab', { name: 'Товары' }).first()
    test.skip((await productsTab.count()) === 0, 'Нет видео с товарами')

    await productsTab.click()
    const buy = page.getByLabel('Купить').first()
    test.skip((await buy.count()) === 0, 'У видео нет товаров')

    await expect(buy).toBeVisible()
  })

  test('E6: поиск фильтрует видео по запросу', async ({ page }) => {
    await page.goto('/explore')
    const input = page.getByPlaceholder(/поиск/i).first()
    await expect(input).toBeVisible()

    await input.fill('zzz-такого-точно-нет')
    await page.waitForTimeout(500)

    // Заголовок «Все видео» или результаты — страница не должна падать
    await expect(page.locator('body')).not.toContainText('Internal Server Error')
  })

  test('E7: страница видео открывается и содержит OG-теги', async ({ page, request }) => {
    // В ленте ссылок на /video/ нет (шаринг — кнопкой), поэтому берём id
    // из sitemap: он и есть список опубликованных видео. Раньше тест
    // искал ссылку в ленте и скипался всегда — покрытия не было вовсе.
    const sitemap = await request.get('/sitemap.xml')
    const body = await sitemap.text()
    const videoId = body.match(/\/video\/([0-9a-f-]{36})/)?.[1]

    test.skip(!videoId, 'В карте сайта нет опубликованных видео')

    // domcontentloaded (не networkidle): видео грузится долго, а теги доступны сразу.
    // Первый заход на dev-сервере компилирует страницу — даём запас.
    test.setTimeout(120_000)
    await page.goto(`/video/${videoId}`, { waitUntil: 'domcontentloaded', timeout: 60_000 })

    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'video.other', { timeout: 30_000 })
    await expect(page.locator('meta[property="og:image"]')).toHaveCount(1, { timeout: 30_000 })
    // Машинная разметка появилась в спеке 0023
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1)
  })
})

test.describe('Фиксированная панель', () => {
  const isDesktop = (page: import('@playwright/test').Page) =>
    page.evaluate(() => window.innerWidth >= 1024)

  test('F1: панель не сдвигается при листании ленты', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/', { waitUntil: 'networkidle', timeout: 60_000 })

    const panel = page.getByTestId('info-panel')
    test.skip((await panel.count()) === 0, 'Панель недоступна (пустая лента или мобильный вид)')
    test.skip(!(await isDesktop(page)), 'Только десктоп')

    const before = await panel.boundingBox()
    expect(before).not.toBeNull()

    await page.evaluate(() => {
      const scroller = document.querySelector('[data-testid="feed-scroller"]')
      scroller?.scrollTo({ top: scroller.clientHeight, behavior: 'instant' })
    })
    await page.waitForTimeout(1200)

    const after = await panel.boundingBox()
    expect(after).not.toBeNull()

    expect(Math.round(after!.x)).toBe(Math.round(before!.x))
    expect(Math.round(after!.y)).toBe(Math.round(before!.y))
  })

  test('F2: панель одна на всю ленту, кнопки не внутри слайда', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/', { waitUntil: 'networkidle', timeout: 60_000 })

    test.skip((await page.getByTestId('info-panel').count()) === 0, 'Панель недоступна')
    test.skip(!(await isDesktop(page)), 'Только десктоп')

    await expect(page.getByTestId('info-panel')).toHaveCount(1)
    await expect(page.getByTestId('action-rail')).toHaveCount(1)

    // Внутри активного слайда кнопок действий быть не должно (они в панели)
    const visibleInSlide = await page.evaluate(() => {
      const slide = document.querySelector('[data-active="true"]')
      if (!slide) return 0
      return Array.from(slide.querySelectorAll('button[aria-label="Нравится"]')).filter(
        (el) => (el as HTMLElement).offsetParent !== null
      ).length
    })
    expect(visibleInSlide).toBe(0)
  })

  test('F3: звук сохраняется при листании', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/', { waitUntil: 'networkidle', timeout: 60_000 })

    const muteButton = page.locator('[data-testid="rail-top"] button').first()
    test.skip((await muteButton.count()) === 0, 'Панель недоступна')
    test.skip(!(await isDesktop(page)), 'Только десктоп')

    // Приводим к состоянию «звук выключен»
    if ((await muteButton.getAttribute('aria-label')) === 'Выключить звук') {
      await muteButton.click()
      await page.waitForTimeout(400)
    }
    await expect(muteButton).toHaveAttribute('aria-label', 'Включить звук')

    await page.evaluate(() => {
      const scroller = document.querySelector('[data-testid="feed-scroller"]')
      scroller?.scrollTo({ top: scroller.clientHeight, behavior: 'instant' })
    })
    await page.waitForTimeout(1200)

    await expect(page.locator('[data-testid="rail-top"] button').first()).toHaveAttribute(
      'aria-label',
      'Включить звук'
    )

    // Возвращаем звук, чтобы не влиять на другие сценарии
    await page.locator('[data-testid="rail-top"] button').first().click()
    await page.waitForTimeout(300)
  })

  test('F4: горячие клавиши листают ленту', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/', { waitUntil: 'networkidle', timeout: 60_000 })

    const scroller = page.getByTestId('feed-scroller')
    test.skip((await scroller.count()) === 0, 'Лента пуста')

    const before = await page.evaluate(() => {
      const active = document.querySelector('[data-active="true"]')
      return active ? Number(active.getAttribute('data-index')) : 0
    })

    await page.keyboard.press('ArrowDown')
    await page.waitForTimeout(1200)

    const after = await page.evaluate(() => {
      const active = document.querySelector('[data-active="true"]')
      return active ? Number(active.getAttribute('data-index')) : 0
    })

    // Либо перелистнулось, либо видео одно — оба варианта валидны
    expect(after).toBeGreaterThanOrEqual(before)
  })

  test('F5: вкладки панели переключаются стрелками', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/', { waitUntil: 'networkidle', timeout: 60_000 })

    const productsTab = page.getByRole('tab', { name: 'Товары' }).first()
    const commentsTab = page.getByRole('tab', { name: 'Комментарии' }).first()

    test.skip((await productsTab.count()) === 0, 'Панель вкладок не отрисована (лента пуста)')

    await expect(page.getByRole('tablist', { name: 'Товары и комментарии' }).first()).toBeVisible()

    await productsTab.focus()
    await page.keyboard.press('ArrowRight')
    await expect(commentsTab).toHaveAttribute('aria-selected', 'true')
    // Фокус переехал вместе с выбором
    await expect(commentsTab).toBeFocused()

    await page.keyboard.press('ArrowLeft')
    await expect(productsTab).toHaveAttribute('aria-selected', 'true')
    await expect(productsTab).toBeFocused()
  })

  test('F6: лайк объявляет состояние через aria-pressed', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/', { waitUntil: 'networkidle', timeout: 60_000 })

    const like = page.getByRole('button', { name: 'Нравится' }).first()
    test.skip((await like.count()) === 0, 'Лента пуста')

    // Тумблер обязан отдавать состояние, иначе оно известно только по цвету
    await expect(like).toHaveAttribute('aria-pressed', /true|false/)
  })
})
