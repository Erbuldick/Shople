import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

/** GET /api/videos/[id]/products — список товаров своего видео для редактора. */

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  video: { creator_id: 'u1' } as { creator_id: string } | null,
  links: [] as unknown[],
  error: null as any,
  revalidateTag: vi.fn(),
}))

vi.mock('next/cache', () => ({
  revalidateTag: state.revalidateTag,
  unstable_cache: (fn: unknown) => fn,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: (table: string) => {
      if (table === 'videos') {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: state.video, error: null }) }),
          }),
        }
      }

      const builder: any = {
        select: () => builder,
        eq: () => builder,
        then: (onFulfilled: any) =>
          Promise.resolve({ data: state.links, error: state.error }).then(onFulfilled),
      }
      return builder
    },
  }),
}))

import { GET } from './route'

const params = Promise.resolve({ id: 'video-1' })
const request = new NextRequest('http://localhost:3000/api/videos/video-1/products')

describe('GET /api/videos/[id]/products', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.video = { creator_id: 'u1' }
    state.error = null
    state.links = [
      {
        position: 0,
        display_title: 'Фито-лампа',
        display_price: 2990,
        display_image_url: 'https://cdn.example.com/lamp.jpg',
        products: {
          id: 'p1',
          title: 'Ozon · 3555659673',
          price: null,
          image_url: null,
          deeplink: 'https://www.ozon.ru/product/3555659673/',
          marketplace: 'ozon',
          product_id: '3555659673',
        },
      },
      {
        position: 1,
        display_title: null,
        display_price: null,
        display_image_url: null,
        products: {
          id: 'p2',
          title: 'Ozon · 111',
          price: null,
          image_url: null,
          deeplink: null,
          marketplace: 'ozon',
          product_id: '111',
        },
      },
    ]
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await GET(request, { params })
    expect(res.status).toBe(401)
  })

  it('чужое видео → 404', async () => {
    state.video = { creator_id: 'other' }
    const res = await GET(request, { params })
    expect(res.status).toBe(404)
  })

  it('отдаёт заполненные значения и фолбэк названия', async () => {
    const res = await GET(request, { params })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.products).toHaveLength(2)

    expect(json.products[0]).toMatchObject({
      id: 'p1',
      title: 'Фито-лампа',
      price: 2990,
      displayTitle: 'Фито-лампа',
      marketplaceLabel: 'Ozon',
      productId: '3555659673',
      isTitleFallback: false,
    })

    // Поля пустые — редактор показывает placeholder, а не заглушку каталога
    expect(json.products[1]).toMatchObject({
      id: 'p2',
      title: '',
      price: null,
      displayTitle: 'Товар Ozon',
      isTitleFallback: true,
    })
  })

  it('ошибка БД → 500 без подробностей', async () => {
    state.error = { message: 'permission denied for table video_products' }
    const res = await GET(request, { params })
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('permission denied')
  })
})
