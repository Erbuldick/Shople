import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createQueryMock, createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
}))

import { fetchPublicVideo } from './video'
import { DataLoadError } from './errors'

const baseRow = {
  id: 'v1',
  title: 'Видео',
  description: 'Описание',
  hls_url: 'https://cdn/v1.mp4',
  thumbnail_url: 'https://cdn/t.jpg',
  erid_token: 'erid',
  status: 'published',
  view_count: 15,
  created_at: '2026-01-01T10:00:00Z',
  creator_id: 'author-1',
  profiles: { display_name: 'Аня', username: 'anya', avatar_url: 'https://cdn/a.png' },
  video_products: [
    {
      position: 1,
      products: {
        id: 'p2',
        title: 'Второй',
        price: 500,
        image_url: 'https://cdn/p2.jpg',
        deeplink: 'https://wb.ru/2',
        marketplace: 'wb',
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
  row?: unknown
  error?: { message: string } | null
  user?: Record<string, unknown> | null
  likes?: number | null
  saves?: number | null
  comments?: number | null
  myLike?: unknown
  mySave?: unknown
}

function setup(options: SetupOptions = {}) {
  const videos = createQueryMock({
    data: options.row === undefined ? baseRow : options.row,
    error: options.error ?? null,
  })
  const likes = createQueryMock({
    data: null,
    error: null,
    count: options.likes === undefined ? 3 : options.likes,
  })
  const saves = createQueryMock({
    data: null,
    error: null,
    count: options.saves === undefined ? 2 : options.saves,
  })
  const comments = createQueryMock({
    data: null,
    error: null,
    count: options.comments === undefined ? 1 : options.comments,
  })
  const myLike = createQueryMock({ data: options.myLike ?? null, error: null })
  const mySave = createQueryMock({ data: options.mySave ?? null, error: null })

  const from = vi
    .fn()
    .mockReturnValueOnce(videos)
    .mockReturnValueOnce(likes)
    .mockReturnValueOnce(saves)
    .mockReturnValueOnce(comments)

  const user = options.user ?? null
  if (user) {
    from.mockReturnValueOnce(myLike).mockReturnValueOnce(mySave)
  }

  mocks.createClient.mockResolvedValue({
    from,
    auth: createAuthMock(user),
  })

  return { videos, likes, saves, comments, myLike, mySave, from }
}

describe('fetchPublicVideo', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('возвращает null без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchPublicVideo('v1')).resolves.toBeNull()
  })

  it('бросает ошибку загрузки при сбое запроса', async () => {
    const videos = createQueryMock({ data: null, error: { message: 'boom' } })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => videos),
      auth: createAuthMock(null),
    })

    // 404 отдаём только когда записи нет; сбой базы — это ошибка, а не «нет видео»
    await expect(fetchPublicVideo('v1')).rejects.toThrow(DataLoadError)
  })

  it('возвращает null, если видео не найдено', async () => {
    const videos = createQueryMock({ data: null, error: null })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => videos),
      auth: createAuthMock(null),
    })

    await expect(fetchPublicVideo('v1')).resolves.toBeNull()
  })

  it('скрывает черновик от гостя', async () => {
    const videos = createQueryMock({
      data: { ...baseRow, status: 'draft' },
      error: null,
    })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => videos),
      auth: createAuthMock(null),
    })

    await expect(fetchPublicVideo('v1')).resolves.toBeNull()
  })

  it('скрывает черновик от другого пользователя', async () => {
    const videos = createQueryMock({
      data: { ...baseRow, status: 'draft' },
      error: null,
    })
    mocks.createClient.mockResolvedValue({
      from: vi.fn(() => videos),
      auth: createAuthMock({ id: 'other-user' }),
    })

    await expect(fetchPublicVideo('v1')).resolves.toBeNull()
  })

  it('показывает черновик автору и помечает isOwn', async () => {
    const { videos } = setup({
      row: { ...baseRow, status: 'draft' },
      user: { id: 'author-1' },
      myLike: null,
      mySave: null,
    })

    const video = await fetchPublicVideo('v1')

    expect(video).not.toBeNull()
    expect(video?.isOwn).toBe(true)
    expect(video?.status).toBe('draft')
    expect(videos.eq).toHaveBeenCalledWith('id', 'v1')
  })

  it('собирает публичное видео для гостя', async () => {
    setup({ user: null })

    const video = await fetchPublicVideo('v1')

    expect(video).toEqual({
      id: 'v1',
      title: 'Видео',
      description: 'Описание',
      hlsUrl: 'https://cdn/v1.mp4',
      thumbnailUrl: 'https://cdn/t.jpg',
      eridToken: 'erid',
      status: 'published',
      viewCount: 15,
      createdAt: '2026-01-01T10:00:00Z',
      authorId: 'author-1',
      authorName: 'Аня',
      authorUsername: 'anya',
      authorAvatar: 'https://cdn/a.png',
      likeCount: 3,
      saveCount: 2,
      commentCount: 1,
      isLiked: false,
      isSaved: false,
      isOwn: false,
      products: [
        {
          id: 'p1',
          title: 'Первый',
          price: null,
          priceValue: null,
          imageUrl: null,
          deeplink: null,
          affiliateUrl: null,
          marketplace: null,
          productId: null,
        },
        {
          id: 'p2',
          title: 'Второй',
          price: '500 ₽',
          priceValue: 500,
          imageUrl: 'https://cdn/p2.jpg',
          deeplink: 'https://wb.ru/2',
          affiliateUrl: null,
          marketplace: 'wb',
          productId: '2',
        },
      ],
    })
  })

  it('подставляет нули для отсутствующих счётчиков', async () => {
    setup({
      row: { ...baseRow, view_count: null, video_products: [] },
      user: null,
      likes: null,
      saves: null,
      comments: null,
    })

    const video = await fetchPublicVideo('v1')

    expect(video?.viewCount).toBe(0)
    expect(video?.likeCount).toBe(0)
    expect(video?.saveCount).toBe(0)
    expect(video?.commentCount).toBe(0)
    expect(video?.products).toEqual([])
  })

  it('отмечает лайк и сохранение авторизованного пользователя', async () => {
    setup({
      user: { id: 'u1' },
      myLike: { id: 'like-1' },
      mySave: { id: 'save-1' },
    })

    const video = await fetchPublicVideo('v1')

    expect(video?.isLiked).toBe(true)
    expect(video?.isSaved).toBe(true)
    expect(video?.isOwn).toBe(false)
  })

  it('поддерживает profiles массивом и пустые продукты', async () => {
    setup({
      row: {
        ...baseRow,
        profiles: [baseRow.profiles],
        video_products: [],
      },
      user: null,
    })

    const video = await fetchPublicVideo('v1')

    expect(video?.authorName).toBe('Аня')
    expect(video?.products).toEqual([])
  })
})
