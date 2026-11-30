import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  createAnonClient: vi.fn(),
}))

vi.mock('@/lib/supabase/anon', () => ({ createAnonClient: mocks.createAnonClient }))

import { buildSitemap, fetchSitemapVideos } from './sitemap'

const SITE = 'https://shople.example'

describe('buildSitemap', () => {
  it('всегда отдаёт статические разделы', () => {
    const entries = buildSitemap([], SITE)

    expect(entries.map((e) => e.url)).toEqual([
      'https://shople.example/',
      'https://shople.example/trending',
      'https://shople.example/explore',
    ])
    expect(entries[0].priority).toBe(1)
  })

  it('добавляет видео с lastModified', () => {
    const entries = buildSitemap(
      [{ id: 'v1', updated_at: '2026-11-30T10:00:00.000Z', created_at: '2026-11-01T10:00:00.000Z' }],
      SITE
    )

    const video = entries.find((e) => e.url.endsWith('/video/v1'))
    expect(video).toBeDefined()
    expect(video?.lastModified?.toISOString()).toBe('2026-11-30T10:00:00.000Z')
    expect(video?.changeFrequency).toBe('weekly')
  })

  it('без updated_at берёт created_at', () => {
    const entries = buildSitemap([{ id: 'v1', created_at: '2026-11-01T10:00:00.000Z' }], SITE)
    const video = entries.find((e) => e.url.endsWith('/video/v1'))

    expect(video?.lastModified?.toISOString()).toBe('2026-11-01T10:00:00.000Z')
  })

  it('не падает на невалидной дате', () => {
    const entries = buildSitemap([{ id: 'v1', updated_at: 'не дата' }], SITE)
    const video = entries.find((e) => e.url.endsWith('/video/v1'))

    expect(video).toBeDefined()
    expect(video?.lastModified).toBeUndefined()
  })

  it('дедуплицирует и пропускает строки без id', () => {
    const entries = buildSitemap(
      [{ id: 'v1' }, { id: 'v1' }, { id: '' }, {} as { id: string }],
      SITE
    )

    expect(entries.filter((e) => e.url.includes('/video/'))).toHaveLength(1)
  })

  it('убирает лишний слэш в адресе сайта', () => {
    const entries = buildSitemap([], 'https://shople.example/')
    expect(entries[0].url).toBe('https://shople.example/')
    expect(entries[1].url).toBe('https://shople.example/trending')
  })
})

describe('fetchSitemapVideos', () => {
  beforeEach(() => {
    mocks.createAnonClient.mockReset()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  function builder(result: { data: unknown; error: unknown }) {
    const chain: any = {
      select: () => chain,
      eq: () => chain,
      order: () => chain,
      limit: () => chain,
      then: (onFulfilled: (v: unknown) => unknown) => Promise.resolve(result).then(onFulfilled),
    }
    return chain
  }

  it('возвращает опубликованные видео', async () => {
    mocks.createAnonClient.mockReturnValue({
      from: () => builder({ data: [{ id: 'v1' }], error: null }),
    })

    await expect(fetchSitemapVideos()).resolves.toEqual([{ id: 'v1' }])
  })

  it('без клиента (нет env) — пустой список', async () => {
    mocks.createAnonClient.mockReturnValue(null)
    await expect(fetchSitemapVideos()).resolves.toEqual([])
  })

  it('ошибка БД не роняет карту сайта', async () => {
    mocks.createAnonClient.mockReturnValue({
      from: () => builder({ data: null, error: { message: 'boom' } }),
    })

    await expect(fetchSitemapVideos()).resolves.toEqual([])
  })
})
