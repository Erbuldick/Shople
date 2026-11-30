import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

/**
 * POST /api/videos/[id]/products — добавление товара к существующему видео.
 *
 * Проверяем то, чего не было раньше: связь создаётся поверх общего каталога,
 * позиция встаёт в конец, лимит и дубли отсекаются, презентационные поля
 * сохраняются вместе со связью.
 */

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  video: { creator_id: 'u1' } as { creator_id: string } | null,
  existingLinks: [] as any[],
  catalogExistingId: null as string | null,
  catalogInsertError: null as null | { message: string; code?: string },
  insertError: null as null | { message: string; code?: string },
  lastInsert: null as Record<string, unknown> | null,
  listError: null as null | { message: string },
  revalidateTag: vi.fn(),
}))

vi.mock('next/cache', () => ({
  revalidateTag: state.revalidateTag,
  unstable_cache: (fn: unknown) => fn,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const builder = (table: string): any => {
      if (table === 'videos') {
        return {
          select: () => ({
            eq: () => ({ maybeSingle: async () => ({ data: state.video, error: null }) }),
          }),
        }
      }

      if (table === 'products') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: state.catalogExistingId ? { id: state.catalogExistingId } : null,
                    error: null,
                  }),
                }),
              }),
            }),
          }),
          insert: () => {
            const chain: any = {
              select: () => chain,
              single: async () =>
                state.catalogInsertError
                  ? { data: null, error: state.catalogInsertError }
                  : { data: { id: 'catalog-new' }, error: null },
            }
            return chain
          },
        }
      }

      // video_products
      return {
        select: () => {
          const chain: any = {
            eq: () => chain,
            then: (onFulfilled: (value: unknown) => unknown) =>
              Promise.resolve({ data: state.existingLinks, error: state.listError }).then(
                onFulfilled
              ),
          }
          return chain
        },
        insert: (payload: Record<string, unknown>) => {
          state.lastInsert = payload
          const chain: any = {
            then: (onFulfilled: (value: unknown) => unknown) =>
              Promise.resolve({ error: state.insertError }).then(onFulfilled),
          }
          return chain
        },
      }
    }

    return {
      auth: { getUser: async () => ({ data: { user: state.user } }) },
      from: builder,
    }
  },
}))

import { POST, GET } from './route'

const params = Promise.resolve({ id: 'video-1' })

function req(body: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/videos/video-1/products', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

const OZON_URL = 'https://www.ozon.ru/product/fitolampa-3555659673/'

function linkAt(position: number, marketplace = 'ozon', productId = '111') {
  return {
    position,
    products: {
      id: `p-${productId}`,
      title: `Ozon · ${productId}`,
      price: null,
      image_url: null,
      deeplink: 'https://www.ozon.ru/product/111/',
      marketplace,
      product_id: productId,
    },
  }
}

describe('POST /api/videos/[id]/products', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.video = { creator_id: 'u1' }
    state.existingLinks = []
    state.catalogExistingId = null
    state.catalogInsertError = null
    state.insertError = null
    state.lastInsert = null
    state.listError = null
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await POST(req({ productUrl: OZON_URL }), { params })
    expect(res.status).toBe(401)
  })

  it('чужое видео → 404', async () => {
    state.video = { creator_id: 'other' }
    const res = await POST(req({ productUrl: OZON_URL }), { params })
    expect(res.status).toBe(404)
    expect(state.lastInsert).toBeNull()
  })

  it('ссылка не с маркетплейса → 400', async () => {
    const res = await POST(req({ productUrl: 'https://evil.example.com/product/1' }), { params })
    expect(res.status).toBe(400)
    expect(state.lastInsert).toBeNull()
  })

  it('ссылка без артикула → 400', async () => {
    const res = await POST(req({ productUrl: 'https://www.ozon.ru/' }), { params })
    expect(res.status).toBe(400)
  })

  it('добавляет товар в конец списка и пишет презентационные поля', async () => {
    state.existingLinks = [linkAt(0), linkAt(1, 'wb', '222')]
    state.catalogExistingId = null

    const res = await POST(
      req({
        productUrl: OZON_URL,
        title: 'Фитолампа для рассады',
        price: '2 990',
        imageUrl: 'https://cdn.example.com/lamp.jpg',
        affiliateUrl: 'https://brand.mobz.site/abc',
      }),
      { params }
    )

    expect(res.status).toBe(201)
    expect(state.lastInsert).toMatchObject({
      video_id: 'video-1',
      product_id: 'catalog-new',
      position: 2,
      display_title: 'Фитолампа для рассады',
      display_price: 2990,
      display_image_url: 'https://cdn.example.com/lamp.jpg',
      display_deeplink: 'https://brand.mobz.site/abc',
    })
    expect(state.revalidateTag).toHaveBeenCalledWith('feed')
  })

  it('переиспользует существующий товар каталога', async () => {
    state.catalogExistingId = 'catalog-old'

    await POST(req({ productUrl: OZON_URL }), { params })

    expect(state.lastInsert?.product_id).toBe('catalog-old')
  })

  it('пустая партнёрская ссылка записывается как null, а не пустая строка', async () => {
    // CHECK в БД пропускает только null или https: '' роняло вставку (23514)
    const res = await POST(req({ productUrl: OZON_URL, affiliateUrl: '' }), { params })

    expect(res.status).toBe(201)
    expect(state.lastInsert?.display_deeplink).toBeNull()
  })

  it('пять товаров этого маркетплейса → 409', async () => {
    state.existingLinks = [0, 1, 2, 3, 4].map((i) => linkAt(i, 'ozon', `${100 + i}`))

    const res = await POST(req({ productUrl: OZON_URL }), { params })
    const json = await res.json()

    expect(res.status).toBe(409)
    expect(json.error).toMatch(/Ozon.*5 товаров/i)
    expect(state.lastInsert).toBeNull()
  })

  it('пять товаров другого маркетплейса не мешают добавить Ozon', async () => {
    state.existingLinks = [0, 1, 2, 3, 4].map((i) => linkAt(i, 'wb', `${100 + i}`))

    const res = await POST(req({ productUrl: OZON_URL }), { params })

    expect(res.status).toBe(201)
    expect(state.lastInsert?.product_id).toBe('catalog-new')
  })

  it('пять Ozon и пять WB вместе допустимы', async () => {
    state.existingLinks = [
      ...[0, 1, 2, 3, 4].map((i) => linkAt(i, 'ozon', `${100 + i}`)),
      ...[5, 6, 7, 8, 9].map((i) => linkAt(i, 'wb', `${200 + i}`)),
    ]

    const res = await POST(
      req({ productUrl: 'https://www.ozon.ru/product/another-999/' }),
      { params }
    )

    expect(res.status).toBe(409) // шесть Ozon — нельзя
    expect(state.lastInsert).toBeNull()
  })

  it('повторный товар в том же видео → 409 и запроса нет', async () => {
    state.existingLinks = [linkAt(0, 'ozon', '3555659673')]

    const res = await POST(req({ productUrl: OZON_URL }), { params })
    const json = await res.json()

    expect(res.status).toBe(409)
    expect(json.error).toMatch(/уже привязан/i)
    expect(state.lastInsert).toBeNull()
  })

  it('гонка уникальности → 409, а не 500', async () => {
    state.insertError = { message: 'duplicate key', code: '23505' }
    const res = await POST(req({ productUrl: OZON_URL }), { params })

    expect(res.status).toBe(409)
  })

  it('чужой домен партнёрской ссылки → 400', async () => {
    const res = await POST(
      req({ productUrl: OZON_URL, affiliateUrl: 'https://mobz.site.evil.com/x' }),
      { params }
    )

    expect(res.status).toBe(400)
    expect(state.lastInsert).toBeNull()
  })

  it('невалидная цена → 400', async () => {
    const res = await POST(req({ productUrl: OZON_URL, price: 'дорого' }), { params })
    expect(res.status).toBe(400)
  })

  it('ошибка БД → 500 без подробностей', async () => {
    state.insertError = { message: 'permission denied for table video_products' }
    const res = await POST(req({ productUrl: OZON_URL }), { params })
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('permission denied')
  })
})

describe('GET /api/videos/[id]/products', () => {
  const request = new NextRequest('http://localhost:3000/api/videos/video-1/products')

  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.video = { creator_id: 'u1' }
    state.listError = null
    state.existingLinks = [
      {
        position: 0,
        display_title: 'Фито-лампа',
        display_price: 2990,
        display_image_url: 'https://cdn.example.com/lamp.jpg',
        display_deeplink: 'https://brand.mobz.site/abc',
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
        display_deeplink: null,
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

  it('отдаёт поля редактора и партнёрскую ссылку', async () => {
    const res = await GET(request, { params })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.products[0]).toMatchObject({
      id: 'p1',
      title: 'Фито-лампа',
      price: 2990,
      affiliateUrl: 'https://brand.mobz.site/abc',
      displayTitle: 'Фито-лампа',
      marketplaceLabel: 'Ozon',
      productId: '3555659673',
      isTitleFallback: false,
    })

    // Пустые поля — пустые строки/фолбэк, а не заглушка каталога
    expect(json.products[1]).toMatchObject({
      id: 'p2',
      title: '',
      price: null,
      affiliateUrl: '',
      displayTitle: 'Товар Ozon',
      isTitleFallback: true,
    })
  })

  it('ошибка БД → 500 без подробностей', async () => {
    state.listError = { message: 'permission denied for table video_products' }
    const res = await GET(request, { params })
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('permission denied')
  })
})
