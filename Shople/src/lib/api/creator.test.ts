import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createQueryMock, createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
}))

import {
  fetchCreatorStats,
  fetchMyVideos,
  fetchSavedVideos,
  fetchLatestVideos,
} from './creator'
import { DataLoadError } from './errors'

const EMPTY_STATS = {
  totalViews: 0,
  totalClicks: 0,
  videoCount: 0,
  conversion: 0,
}

const myVideo = {
  id: 'v1',
  title: 'Видео',
  description: null,
  status: 'published',
  category: 'tech',
  hls_url: 'https://cdn/v1.mp4',
  thumbnail_url: null,
  view_count: 5,
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
}

describe('fetchCreatorStats', () => {
  let consoleWarn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createClient.mockReset()
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleWarn.mockRestore()
  })

  it('возвращает пустую статистику без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchCreatorStats()).resolves.toEqual(EMPTY_STATS)
  })

  it('возвращает пустую статистику при ошибке RPC', async () => {
    mocks.createClient.mockResolvedValue({
      rpc: vi.fn(async () => ({ data: null, error: { message: 'no function' } })),
    })

    await expect(fetchCreatorStats()).resolves.toEqual(EMPTY_STATS)
    expect(consoleWarn).toHaveBeenCalled()
  })

  it('маппит первую строку массива', async () => {
    mocks.createClient.mockResolvedValue({
      rpc: vi.fn(async () => ({
        data: [
          {
            total_views: 120,
            total_clicks: 30,
            video_count: 4,
            conversion: 25,
          },
        ],
        error: null,
      })),
    })

    await expect(fetchCreatorStats()).resolves.toEqual({
      totalViews: 120,
      totalClicks: 30,
      videoCount: 4,
      conversion: 25,
    })
  })

  it('принимает объект вместо массива', async () => {
    mocks.createClient.mockResolvedValue({
      rpc: vi.fn(async () => ({
        data: { total_views: 1, total_clicks: 2, video_count: 3, conversion: 4 },
        error: null,
      })),
    })

    await expect(fetchCreatorStats()).resolves.toEqual({
      totalViews: 1,
      totalClicks: 2,
      videoCount: 3,
      conversion: 4,
    })
  })

  it('приводит строковые значения к числам и подставляет нули', async () => {
    mocks.createClient.mockResolvedValue({
      rpc: vi.fn(async () => ({
        data: [{ total_views: '42', total_clicks: null }],
        error: null,
      })),
    })

    await expect(fetchCreatorStats()).resolves.toEqual({
      totalViews: 42,
      totalClicks: 0,
      videoCount: 0,
      conversion: 0,
    })
  })

  it('возвращает пустую статистику для пустого ответа', async () => {
    mocks.createClient.mockResolvedValue({
      rpc: vi.fn(async () => ({ data: [], error: null })),
    })

    await expect(fetchCreatorStats()).resolves.toEqual(EMPTY_STATS)
  })
})

describe('fetchMyVideos', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createClient.mockReset()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('возвращает пустой массив без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchMyVideos()).resolves.toEqual([])
  })

  it('возвращает пустой массив без пользователя', async () => {
    mocks.createClient.mockResolvedValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(fetchMyVideos()).resolves.toEqual([])
  })

  it('бросает ошибку загрузки, а не возвращает пустой список', async () => {
    const builder = createQueryMock({ data: null, error: { message: 'boom' } })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    // Пусто и «не удалось загрузить» — разные состояния: страница покажет «Повторить»
    await expect(fetchMyVideos()).rejects.toThrow(DataLoadError)
    expect(consoleError).toHaveBeenCalled()
  })

  it('возвращает видео автора с сортировкой по дате', async () => {
    const builder = createQueryMock({ data: [myVideo], error: null })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchMyVideos()).resolves.toEqual([myVideo])
    expect(builder.eq).toHaveBeenCalledWith('creator_id', 'u1')
    expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: false })
  })
})

describe('fetchSavedVideos', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createClient.mockReset()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('возвращает пустой массив без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchSavedVideos()).resolves.toEqual([])
  })

  it('возвращает пустой массив без пользователя', async () => {
    mocks.createClient.mockResolvedValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(fetchSavedVideos()).resolves.toEqual([])
  })

  it('бросает ошибку загрузки, а не возвращает пустой список', async () => {
    const builder = createQueryMock({ data: null, error: { message: 'boom' } })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchSavedVideos()).rejects.toThrow(DataLoadError)
    expect(consoleError).toHaveBeenCalled()
  })

  it('разворачивает связанное видео и профиль', async () => {
    const builder = createQueryMock({
      data: [
        {
          created_at: '2026-02-02T10:00:00Z',
          videos: {
            id: 'v1',
            title: 'Видео',
            thumbnail_url: 'https://cdn/t.jpg',
            hls_url: 'https://cdn/v1.mp4',
            creator_id: 'author-1',
            profiles: [{ display_name: 'Аня' }],
          },
        },
        // Связь без видео должна отфильтроваться
        { created_at: '2026-02-01T10:00:00Z', videos: null },
      ],
      error: null,
    })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchSavedVideos()).resolves.toEqual([
      {
        videoId: 'v1',
        title: 'Видео',
        authorName: 'Аня',
        authorId: 'author-1',
        thumbnailUrl: 'https://cdn/t.jpg',
        hlsUrl: 'https://cdn/v1.mp4',
        savedAt: '2026-02-02T10:00:00Z',
      },
    ])
    expect(builder.eq).toHaveBeenCalledWith('user_id', 'u1')
  })

  it('поддерживает профиль объектом', async () => {
    const builder = createQueryMock({
      data: [
        {
          created_at: '2026-02-02T10:00:00Z',
          videos: {
            id: 'v1',
            title: 'Видео',
            thumbnail_url: null,
            hls_url: null,
            creator_id: null,
            profiles: { display_name: 'Без аватара' },
          },
        },
      ],
      error: null,
    })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    const [saved] = await fetchSavedVideos()

    expect(saved.authorName).toBe('Без аватара')
    expect(saved.authorId).toBeNull()
  })
})

describe('fetchLatestVideos', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('ограничивает список заданным количеством', async () => {
    const rows = [1, 2, 3, 4, 5].map((n) => ({ ...myVideo, id: `v${n}` }))
    const builder = createQueryMock({ data: rows, error: null })

    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    const latest = await fetchLatestVideos(2)

    expect(latest).toHaveLength(2)
    expect(latest.map((v) => v.id)).toEqual(['v1', 'v2'])
  })

  it('по умолчанию возвращает три видео', async () => {
    const rows = [1, 2, 3, 4].map((n) => ({ ...myVideo, id: `v${n}` }))
    const builder = createQueryMock({ data: rows, error: null })

    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchLatestVideos()).resolves.toHaveLength(3)
  })
})
