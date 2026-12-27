import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createQueryMock, createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
}))

import {
  fetchFollowingFeed,
  fetchAuthorStats,
  fetchIsFollowing,
  fetchCurrentUserId,
} from './follows-server'
import { DataLoadError } from './errors'

const videoRow = {
  id: 'v1',
  title: 'Обзор',
  description: 'Описание',
  thumbnail_url: 'https://cdn/thumb.jpg',
  hls_url: 'https://cdn/v1.mp4',
  erid_token: 'erid-1',
  view_count: 42,
  creator_id: 'author-1',
  created_at: '2026-01-01T10:00:00Z',
  profiles: { display_name: 'Аня', username: 'anya', avatar_url: 'https://cdn/a.png' },
  video_products: [
    {
      position: 1,
      products: {
        id: 'p2',
        title: 'Второй',
        price: 999,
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
        marketplace: 'wb',
        product_id: '1',
      },
    },
  ],
}

describe('fetchFollowingFeed', () => {
  let consoleWarn: ReturnType<typeof vi.spyOn>
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createClient.mockReset()
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleWarn.mockRestore()
    consoleError.mockRestore()
  })

  it('возвращает пустой массив без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchFollowingFeed()).resolves.toEqual([])
  })

  it('возвращает пустой массив, если пользователь не авторизован', async () => {
    mocks.createClient.mockResolvedValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(fetchFollowingFeed()).resolves.toEqual([])
  })

  it('возвращает пустой массив при пустом списке подписок', async () => {
    const follows = createQueryMock({ data: [], error: null })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => follows),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchFollowingFeed()).resolves.toEqual([])
    expect(follows.eq).toHaveBeenCalledWith('follower_id', 'u1')
  })

  it('бросает ошибку загрузки при сбое выборки подписок', async () => {
    const follows = createQueryMock({ data: null, error: { message: 'boom' } })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => follows),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchFollowingFeed()).rejects.toThrow(DataLoadError)
    expect(consoleError).toHaveBeenCalled()
  })

  it('бросает ошибку загрузки при сбое выборки видео', async () => {
    const follows = createQueryMock({
      data: [{ following_id: 'author-1' }],
      error: null,
    })
    const videos = createQueryMock({ data: null, error: { message: 'videos failed' } })
    // Первые два from — подписки и видео; остальные (лайки/сохранения) — пустые
    const from = vi.fn(() => createQueryMock({ data: [], error: null }))
    from.mockReturnValueOnce(follows).mockReturnValueOnce(videos)

    mocks.createClient.mockResolvedValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchFollowingFeed()).rejects.toThrow(DataLoadError)
    expect(consoleError).toHaveBeenCalled()
  })

  it('маппит видео и сортирует товары по position', async () => {
    const follows = createQueryMock({
      data: [{ following_id: 'author-1' }],
      error: null,
    })
    const videos = createQueryMock({ data: [videoRow], error: null })
    // Первые два from — подписки и видео; остальные (лайки/сохранения) — пустые
    const from = vi.fn(() => createQueryMock({ data: [], error: null }))
    from.mockReturnValueOnce(follows).mockReturnValueOnce(videos)

    mocks.createClient.mockResolvedValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    const [item] = await fetchFollowingFeed(25)

    expect(videos.in).toHaveBeenCalledWith('creator_id', ['author-1'])
    expect(videos.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(videos.limit).toHaveBeenCalledWith(25)

    expect(item.id).toBe('v1')
    expect(item.authorName).toBe('Аня')
    expect(item.authorUsername).toBe('anya')
    expect(item.authorAvatar).toBe('https://cdn/a.png')
    expect(item.products).toEqual([
      {
        id: 'p1',
        title: 'Первый',
        price: '',
        imageUrl: '',
        deeplink: '#',
        marketplace: 'wb',
        productId: '1',
      },
      {
        id: 'p2',
        title: 'Второй',
        price: '999 ₽',
        imageUrl: 'https://cdn/p2.jpg',
        deeplink: 'https://ozon.ru/product/2',
        marketplace: 'ozon',
        productId: '2',
      },
    ])
  })

  it('поддерживает profiles в виде массива и пустые товары', async () => {
    const follows = createQueryMock({ data: [{ following_id: 'author-1' }], error: null })
    const videos = createQueryMock({
      data: [
        {
          ...videoRow,
          profiles: [videoRow.profiles],
          video_products: [],
        },
      ],
      error: null,
    })
    // Первые два from — подписки и видео; остальные (лайки/сохранения) — пустые
    const from = vi.fn(() => createQueryMock({ data: [], error: null }))
    from.mockReturnValueOnce(follows).mockReturnValueOnce(videos)

    mocks.createClient.mockResolvedValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    const [item] = await fetchFollowingFeed()

    expect(item.authorName).toBe('Аня')
    expect(item.products).toEqual([])
  })
})

describe('fetchAuthorStats', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('возвращает нули без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchAuthorStats('author-1')).resolves.toEqual({
      followers: 0,
      following: 0,
      videos: 0,
    })
  })

  it('собирает три счётчика', async () => {
    const followers = createQueryMock({ data: null, error: null, count: 10 })
    const following = createQueryMock({ data: null, error: null, count: 4 })
    const videos = createQueryMock({ data: null, error: null, count: 7 })
    const from = vi
      .fn()
      .mockReturnValueOnce(followers)
      .mockReturnValueOnce(following)
      .mockReturnValueOnce(videos)

    mocks.createClient.mockResolvedValue({ from })

    await expect(fetchAuthorStats('author-1')).resolves.toEqual({
      followers: 10,
      following: 4,
      videos: 7,
    })

    expect(followers.eq).toHaveBeenCalledWith('following_id', 'author-1')
    expect(following.eq).toHaveBeenCalledWith('follower_id', 'author-1')
    expect(videos.eq).toHaveBeenCalledWith('status', 'published')
  })

  it('подставляет нули, если count пришёл null', async () => {
    const empty = () => createQueryMock({ data: null, error: null, count: null })
    const from = vi
      .fn()
      .mockReturnValueOnce(empty())
      .mockReturnValueOnce(empty())
      .mockReturnValueOnce(empty())

    mocks.createClient.mockResolvedValue({ from })

    await expect(fetchAuthorStats('author-1')).resolves.toEqual({
      followers: 0,
      following: 0,
      videos: 0,
    })
  })
})

describe('fetchIsFollowing', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('возвращает false без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchIsFollowing('author-1')).resolves.toBe(false)
  })

  it('возвращает false для гостя', async () => {
    mocks.createClient.mockResolvedValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(fetchIsFollowing('author-1')).resolves.toBe(false)
  })

  it('возвращает false для собственного профиля', async () => {
    mocks.createClient.mockResolvedValue({
      from: vi.fn(),
      auth: createAuthMock({ id: 'author-1' }),
    })

    await expect(fetchIsFollowing('author-1')).resolves.toBe(false)
  })

  it('возвращает true при наличии подписки', async () => {
    const builder = createQueryMock({ data: { follower_id: 'u1' }, error: null })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchIsFollowing('author-1')).resolves.toBe(true)
  })

  it('возвращает false при отсутствии подписки', async () => {
    const builder = createQueryMock({ data: null, error: null })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(fetchIsFollowing('author-1')).resolves.toBe(false)
  })
})

describe('fetchCurrentUserId', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('возвращает null без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchCurrentUserId()).resolves.toBeNull()
  })

  it('возвращает id пользователя', async () => {
    mocks.createClient.mockResolvedValue({ auth: createAuthMock({ id: 'u1' }) })

    await expect(fetchCurrentUserId()).resolves.toBe('u1')
  })

  it('возвращает null для гостя', async () => {
    mocks.createClient.mockResolvedValue({ auth: createAuthMock(null) })

    await expect(fetchCurrentUserId()).resolves.toBeNull()
  })
})
