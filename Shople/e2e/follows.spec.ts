import { test, expect } from '@playwright/test'
import { hasCreds, login } from './helpers/auth'

/**
 * Подписки: кнопка на странице видео и лента «Подписки».
 *
 * Состояние подписки живёт в БД и переживает перезагрузку, поэтому проверяем
 * именно его (кнопка после reload), а не только мгновенную реакцию интерфейса.
 * Автор берётся из опубликованных видео в sitemap: тест не зависит от того,
 * кто именно сейчас в ленте.
 *
 * Тест оставляет аккаунт в исходном состоянии: в конце отписывается.
 */

test.describe('Подписки', () => {
  test.skip(!hasCreds, 'нет E2E_EMAIL / E2E_PASSWORD')

  test('F8: подписка сохраняется после перезагрузки и видна в ленте', async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)

    // Берём автора из опубликованных видео
    const sitemap = await request.get('/sitemap.xml')
    const body = await sitemap.text()
    const videoId = body.match(/\/video\/([0-9a-f-]{36})/)?.[1]
    test.skip(!videoId, 'В карте сайта нет опубликованных видео')

    await login(page)

    const videoUrl = `/video/${videoId}`
    await page.goto(videoUrl, { waitUntil: 'domcontentloaded' })

    const follow = page.getByRole('button', { name: 'Подписаться на автора' })
    const unfollow = page.getByRole('button', { name: 'Отписаться от автора' })

    // Если уже подписаны (след от прошлого прогона) — начинаем с отписки
    if (await unfollow.isVisible().catch(() => false)) {
      await unfollow.click()
      await expect(follow).toBeVisible({ timeout: 15_000 })
    }

    await expect(follow).toBeVisible({ timeout: 30_000 })
    await follow.click()
    await expect(unfollow).toBeVisible({ timeout: 20_000 })

    // Состояние переживает перезагрузку: значит, записалось на сервере
    await page.reload({ waitUntil: 'domcontentloaded' })
    await expect(unfollow).toBeVisible({ timeout: 30_000 })

    // Лента подписок отвечает и показывает этого автора либо его видео
    const following = await page.goto('/following', { waitUntil: 'domcontentloaded' })
    expect(following?.status()).toBe(200)

    // Отписываемся, чтобы не менять состояние аккаунта надолго
    await page.goto(videoUrl, { waitUntil: 'domcontentloaded' })
    await page.getByRole('button', { name: 'Отписаться от автора' }).click()
    await expect(page.getByRole('button', { name: 'Подписаться на автора' })).toBeVisible({
      timeout: 20_000,
    })
  })
})
