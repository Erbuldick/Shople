import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createQueryMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
}))

import { fetchExploreData } from './explore'
import { DataLoadError } from './errors'

const product = {
  id: 'p1',
  title: 'Товар',
  price: 1500,
  image_url: 'https://cdn/p1.jpg',
  deeplink: 'https://ozon.ru/product/1',
  marketplace: 'ozon',
  product_id: '1',
}

const rowWithProduct = {
  id: 'v1',
  title: 'Видео 1',
  category: 'fashion',
  thumbnail_url: 'https://cdn/t1.jpg',
  hls_url: 'https://cdn/v1.mp4',
  view_count: 10,
  creator_id: 'author-1',
  profiles: { display_name: 'Аня', username: 'anya' },
  video_products: [{ products: product }],
}

describe('fetchExploreData', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createClient.mockReset()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('возвращает пустые данные без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchExploreData()).resolves.toEqual({
      videos: [],
      products: [],
      categories: [],
    })
  })

  it('бросает ошибку загрузки, а не отдаёт пустой каталог', async () => {
    const builder = createQueryMock({ data: null, error: { message: 'boom' } })
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => builder) })

    await expect(fetchExploreData()).rejects.toThrow(DataLoadError)
    expect(consoleError).toHaveBeenCalled()
  })

  it('маппит видео, товары и оставляет только используемые категории', async () => {
    const builder = createQueryMock({
      data: [
        rowWithProduct,
        {
          id: 'v2',
          title: 'Видео 2',
          category: 'tech',
          thumbnail_url: null,
          hls_url: null,
          view_count: '7',
          creator_id: null,
          // profiles может прийти массивом
          profiles: [{ display_name: 'Борис', username: 'boris' }],
          video_products: [
            // дубль товара — должен отфильтроваться
            { products: product },
            {
              products: {
                id: 'p2',
                title: 'Второй',
                price: null,
                image_url: null,
                deeplink: null,
                marketplace: null,
                product_id: null,
              },
            },
          ],
        },
      ],
      error: null,
    })

    mocks.createClient.mockResolvedValue({ from: vi.fn(() => builder) })

    const data = await fetchExploreData()

    expect(builder.eq).toHaveBeenCalledWith('status', 'published')
    expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(builder.limit).toHaveBeenCalledWith(200)

    expect(data.videos).toEqual([
      {
        id: 'v1',
        title: 'Видео 1',
        authorId: 'author-1',
        authorName: 'Аня',
        authorUsername: 'anya',
        category: 'fashion',
        thumbnailUrl: 'https://cdn/t1.jpg',
        hlsUrl: 'https://cdn/v1.mp4',
        viewCount: 10,
      },
      {
        id: 'v2',
        title: 'Видео 2',
        authorId: null,
        authorName: 'Борис',
        authorUsername: 'boris',
        category: 'tech',
        thumbnailUrl: null,
        hlsUrl: null,
        viewCount: 7,
      },
    ])

    expect(data.products).toEqual([
      {
        id: 'p1',
        title: 'Товар',
        price: '1 500 ₽',
        imageUrl: 'https://cdn/p1.jpg',
        deeplink: 'https://ozon.ru/product/1',
        affiliateUrl: null,
        marketplace: 'ozon',
        productId: '1',
      },
      {
        id: 'p2',
        title: 'Второй',
        price: null,
        imageUrl: null,
        deeplink: null,
        affiliateUrl: null,
        marketplace: null,
        productId: null,
      },
    ])

    expect(data.categories.map((c) => c.id)).toEqual(['fashion', 'tech'])
  })

  it('возвращает пустые списки для пустой выборки', async () => {
    const builder = createQueryMock({ data: [], error: null })
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => builder) })

    await expect(fetchExploreData()).resolves.toEqual({
      videos: [],
      products: [],
      categories: [],
    })
  })

  it('игнорирует видео без категории при сборе фильтров', async () => {
    const builder = createQueryMock({
      data: [{ ...rowWithProduct, category: null, video_products: [] }],
      error: null,
    })
    mocks.createClient.mockResolvedValue({ from: vi.fn(() => builder) })

    const data = await fetchExploreData()

    expect(data.videos).toHaveLength(1)
    expect(data.products).toEqual([])
    expect(data.categories).toEqual([])
  })
})
