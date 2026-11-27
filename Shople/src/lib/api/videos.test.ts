import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createQueryMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => {
  // unstable_cache в тестах ведёт себя как простая обёртка: без кеша
  const unstableCache = vi.fn((fn: any) => (...args: any[]) => fn(...args))

  return {
    unstableCache,
    createAnonClient: vi.fn(),
    getCurrentUserId: vi.fn(),
    createServerClient: vi.fn(),
  }
})

vi.mock('next/cache', () => ({ unstable_cache: mocks.unstableCache }))
vi.mock('@/lib/supabase/anon', () => ({ createAnonClient: mocks.createAnonClient }))
vi.mock('@/lib/auth/current-user', () => ({
  getCurrentUserId: mocks.getCurrentUserId,
  getCurrentUser: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createServerClient,
}))

import { fetchFeedVideos, FEED_CACHE_TAG } from './videos'

const videoRow = {
  id: 'v1',
  title: 'Видео',
  description: 'Описание',
  authorName: { display_name: 'Аня' },
  authorUsername: { username: 'anya' },
  authorAvatar: { avatar_url: 'https://cdn/a.png' },
  hls_url: 'https://cdn/v1.mp4',
  erid_token: 'erid',
  view_count: 10,
  author_id: 'author-1',
  video_products: [
    {
      position: 1,
      products: {
        id: 'p2',
        title: 'Второй',
        price: 700,
        image_url: 'https://cdn/p2.jpg',
        deeplink: 'https://ozon.ru/product/2',
        marketplace: 'ozon',
        product_id: '2',
      },
    },
    {
      position: 0,
      products: {
        id: 'p1',
        title: 'Первый',
        price: null,
        image_url: null,
        deeplink: null,
        marketplace: null,
        product_id: null,
      },
    },
  ],
}

interface SetupOptions {
  anonClient?: unknown
  videos?: unknown[]
  videosError?: { message: string } | null
  stats?: unknown[] | null
  statsError?: { message: string } | null
}

function setupAnon(options: SetupOptions = {}) {
  const videos = createQueryMock({
    data: options.videos ?? [videoRow],
    error: options.videosError ?? null,
  })

  const rpc = vi.fn(async () => ({
    data: options.stats ?? null,
    error: options.statsError ?? null,
  }))

  const anon = options.anonClient === null ? null : { from: vi.fn(() => videos), rpc }
  mocks.createAnonClient.mockReturnValue(anon)

  return { videos, rpc, anon }
}

describe('fetchFeedVideos', () => {
  let consoleError: ReturnType<typeof vi.spyOn>
  let consoleWarn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createAnonClient.mockReset()
    mocks.getCurrentUserId.mockReset()
    mocks.createServerClient.mockReset()

    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    mocks.getCurrentUserId.mockResolvedValue(null)
    mocks.createServerClient.mockResolvedValue(null)
  })

  afterEach(() => {
    consoleError.mockRestore()
    consoleWarn.mockRestore()
  })

  it('экспортирует тег кеша ленты', () => {
    expect(FEED_CACHE_TAG).toBe('feed')
  })

  it('возвращает пустой массив без anon-клиента', async () => {
    setupAnon({ anonClient: null })

    await expect(fetchFeedVideos()).resolves.toEqual([])
  })

  it('возвращает пустой массив при ошибке выборки видео', async () => {
    setupAnon({ videosError: { message: 'boom' } })

    await expect(fetchFeedVideos()).resolves.toEqual([])
    expect(consoleError).toHaveBeenCalled()
  })

  it('не запрашивает пользователя для пустой ленты', async () => {
    setupAnon({ videos: [] })

    await expect(fetchFeedVideos()).resolves.toEqual([])
    expect(mocks.getCurrentUserId).not.toHaveBeenCalled()
  })

  it('отдаёт общую ленту с флагами false для гостя', async () => {
    const { videos, rpc } = setupAnon({
      stats: [{ video_id: 'v1', likes: 5, saves: 2, comments: 1 }],
    })

    const result = await fetchFeedVideos()

    expect(videos.eq).toHaveBeenCalledWith('status', 'published')
    expect(videos.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(videos.limit).toHaveBeenCalledWith(50)
    expect(rpc).toHaveBeenCalledWith('get_video_stats', { p_video_ids: ['v1'] })

    expect(result[0]).toMatchObject({
      id: 'v1',
      title: 'Видео',
      authorName: 'Аня',
      authorUsername: 'anya',
      authorAvatar: 'https://cdn/a.png',
      authorId: 'author-1',
      viewCount: 10,
      likeCount: 5,
      saveCount: 2,
      commentCount: 1,
      isLiked: false,
      isSaved: false,
    })
    // клиент с cookies не нужен гостю
    expect(mocks.createServerClient).not.toHaveBeenCalled()
  })

  it('сортирует по view_count в режиме trending', async () => {
    const { videos } = setupAnon({ stats: [] })

    await fetchFeedVideos({ sort: 'trending' })

    expect(videos.order).toHaveBeenCalledWith('view_count', { ascending: false })
  })

  it('подставляет нули, если статистика недоступна', async () => {
    setupAnon({ statsError: { message: 'no function' } })

    const [item] = await fetchFeedVideos()

    expect(item.likeCount).toBe(0)
    expect(item.saveCount).toBe(0)
    expect(item.commentCount).toBe(0)
    expect(consoleWarn).toHaveBeenCalled()
  })

  it('маппит товары с сортировкой по position', async () => {
    setupAnon({ stats: [] })

    const [item] = await fetchFeedVideos()

    expect(item.products).toEqual([
      {
        id: 'p1',
        title: 'Первый',
        price: '',
        imageUrl: '',
        deeplink: '#',
        marketplace: null,
        productId: null,
      },
      {
        id: 'p2',
        title: 'Второй',
        price: '700 ₽',
        imageUrl: 'https://cdn/p2.jpg',
        deeplink: 'https://ozon.ru/product/2',
        marketplace: 'ozon',
        productId: '2',
      },
    ])
  })

  it('добавляет персональные флаги для авторизованного пользователя', async () => {
    setupAnon({ stats: [] })

    mocks.getCurrentUserId.mockResolvedValue('u1')

    const likes = createQueryMock({ data: [{ video_id: 'v1' }], error: null })
    const saves = createQueryMock({ data: [], error: null })
    const server = {
      from: vi
        .fn()
        .mockReturnValueOnce(likes)
        .mockReturnValueOnce(saves),
    }
    mocks.createServerClient.mockResolvedValue(server)

    const [item] = await fetchFeedVideos()

    expect(item.isLiked).toBe(true)
    expect(item.isSaved).toBe(false)
    expect(likes.eq).toHaveBeenCalledWith('user_id', 'u1')
    expect(likes.in).toHaveBeenCalledWith('video_id', ['v1'])
  })

  it('возвращает общую ленту, если ошибка определения пользователя', async () => {
    setupAnon({ stats: [] })
    mocks.getCurrentUserId.mockRejectedValue(new Error('cookies() unavailable'))

    const [item] = await fetchFeedVideos()

    expect(item.isLiked).toBe(false)
    expect(item.isSaved).toBe(false)
  })

  it('возвращает общую ленту, если серверный клиент недоступен', async () => {
    setupAnon({ stats: [] })
    mocks.getCurrentUserId.mockResolvedValue('u1')
    mocks.createServerClient.mockResolvedValue(null)

    const [item] = await fetchFeedVideos()

    expect(item.isLiked).toBe(false)
    expect(item.isSaved).toBe(false)
  })

  it('пустые товары дают пустой массив', async () => {
    setupAnon({
      videos: [{ ...videoRow, video_products: [] }],
      stats: [],
    })

    const [item] = await fetchFeedVideos()

    expect(item.products).toEqual([])
  })
})
