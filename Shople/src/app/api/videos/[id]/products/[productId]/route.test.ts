import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

/**
 * Тесты правки и отвязки товара в видео.
 *
 * Маршрут работает на cookie-сессии: RLS не даст тронуть чужое видео, но
 * понятные 401/404 отдаём сами, до запроса на изменение.
 */

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  video: { creator_id: 'u1' } as { creator_id: string } | null,
  updateResult: { data: [{ video_id: 'video-1' }] as unknown[] | null, error: null as any },
  deleteResult: { data: [{ product_id: '00000000-0000-0000-0000-000000000001' }] as unknown[] | null, error: null as any },
  lastPatch: null as Record<string, unknown> | null,
  revalidateTag: vi.fn(),
}))

vi.mock('next/cache', () => ({
  revalidateTag: state.revalidateTag,
  // Маршрут импортирует тег из модуля ленты, где есть unstable_cache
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

      return {
        update: (patch: Record<string, unknown>) => {
          state.lastPatch = patch
          return {
            eq: () => ({
              eq: () => ({
                select: async () => state.updateResult,
              }),
            }),
          }
        },
        delete: () => ({
          eq: () => ({
            eq: () => ({
              select: async () => state.deleteResult,
            }),
          }),
        }),
      }
    },
  }),
}))

import { DELETE, PATCH } from './route'

function req(method: 'PATCH', body?: unknown) {
  return new NextRequest('http://localhost:3000/api/videos/video-1/products/00000000-0000-0000-0000-000000000001', {
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

const params = Promise.resolve({ id: 'video-1', productId: '00000000-0000-0000-0000-000000000001' })

describe('PATCH /api/videos/[id]/products/[productId]', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.video = { creator_id: 'u1' }
    state.updateResult = { data: [{ video_id: 'video-1' }], error: null }
    state.deleteResult = { data: [{ product_id: '00000000-0000-0000-0000-000000000001' }], error: null }
    state.lastPatch = null
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await PATCH(req('PATCH', { title: 'Лампа' }), { params })
    expect(res.status).toBe(401)
  })

  it('чужое видео → 404 и запрос на изменение не уходит', async () => {
    state.video = { creator_id: 'other' }
    const res = await PATCH(req('PATCH', { title: 'Лампа' }), { params })
    expect(res.status).toBe(404)
    expect(state.lastPatch).toBeNull()
  })

  it('несуществующее видео → 404', async () => {
    state.video = null
    const res = await PATCH(req('PATCH', { title: 'Лампа' }), { params })
    expect(res.status).toBe(404)
  })

  it('невалидная цена → 400', async () => {
    const res = await PATCH(req('PATCH', { price: 'дорого' }), { params })
    expect(res.status).toBe(400)
    expect(state.lastPatch).toBeNull()
  })

  it('фото по http → 400', async () => {
    const res = await PATCH(
      req('PATCH', { imageUrl: 'http://cdn.example.com/a.jpg' }),
      { params }
    )
    expect(res.status).toBe(400)
  })

  it('битый JSON → 400', async () => {
    const request = new NextRequest('http://localhost:3000/api/videos/video-1/products/00000000-0000-0000-0000-000000000001', {
      method: 'PATCH',
      body: '{не json',
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await PATCH(request, { params })
    expect(res.status).toBe(400)
  })

  it('сохраняет оверрайды и сбрасывает кеш ленты', async () => {
    const res = await PATCH(
      req('PATCH', { title: ' Фито-лампа ', price: '2 990', imageUrl: 'https://cdn.example.com/a.jpg' }),
      { params }
    )

    expect(res.status).toBe(200)
    expect(state.lastPatch).toEqual({
      display_title: 'Фито-лампа',
      display_price: 2990,
      display_image_url: 'https://cdn.example.com/a.jpg',
    })
    expect(state.revalidateTag).toHaveBeenCalledWith('feed')

    const json = await res.json()
    expect(json.product).toMatchObject({ videoId: 'video-1', productId: '00000000-0000-0000-0000-000000000001' })
  })

  it('сохраняет партнёрскую ссылку Mobzio', async () => {
    const res = await PATCH(
      req('PATCH', { affiliateUrl: 'https://brand.mobz.site/abc123' }),
      { params }
    )

    expect(res.status).toBe(200)
    expect(state.lastPatch?.display_deeplink).toBe('https://brand.mobz.site/abc123')
  })

  it('пустая строка сбрасывает партнёрскую ссылку', async () => {
    await PATCH(req('PATCH', { affiliateUrl: '' }), { params })
    expect(state.lastPatch?.display_deeplink).toBeNull()
  })

  it('не присланная партнёрская ссылка не затирается', async () => {
    await PATCH(req('PATCH', { title: 'Лампа' }), { params })
    expect(state.lastPatch).not.toHaveProperty('display_deeplink')
  })

  it('партнёрская ссылка на чужом домене → 400 без записи', async () => {
    const res = await PATCH(
      req('PATCH', { affiliateUrl: 'https://mobz.site.evil.com/x' }),
      { params }
    )

    expect(res.status).toBe(400)
    expect(state.lastPatch).toBeNull()
  })

  it('партнёрская ссылка по http → 400', async () => {
    const res = await PATCH(req('PATCH', { affiliateUrl: 'http://brand.mobz.site/x' }), { params })
    expect(res.status).toBe(400)
  })

  it('пустые поля сбрасывают оверрайд в null', async () => {
    await PATCH(req('PATCH', {}), { params })

    expect(state.lastPatch).toEqual({
      display_title: null,
      display_price: null,
      display_image_url: null,
    })
  })

  it('связи нет → 404', async () => {
    state.updateResult = { data: [], error: null }
    const res = await PATCH(req('PATCH', { title: 'Лампа' }), { params })
    expect(res.status).toBe(404)
  })

  it('ошибка БД → 500 без подробностей', async () => {
    state.updateResult = { data: null, error: { message: 'permission denied for table video_products' } }
    const res = await PATCH(req('PATCH', { title: 'Лампа' }), { params })
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('permission denied')
  })
})

describe('DELETE /api/videos/[id]/products/[productId]', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.video = { creator_id: 'u1' }
    state.deleteResult = { data: [{ product_id: '00000000-0000-0000-0000-000000000001' }], error: null }
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await DELETE(req('PATCH'), { params })
    expect(res.status).toBe(401)
  })

  it('чужое видео → 404', async () => {
    state.video = { creator_id: 'other' }
    const res = await DELETE(req('PATCH'), { params })
    expect(res.status).toBe(404)
  })

  it('успех → 204 и сброс кеша', async () => {
    const res = await DELETE(req('PATCH'), { params })
    expect(res.status).toBe(204)
    expect(state.revalidateTag).toHaveBeenCalledWith('feed')
  })

  it('связи нет → 404', async () => {
    state.deleteResult = { data: [], error: null }
    const res = await DELETE(req('PATCH'), { params })
    expect(res.status).toBe(404)
  })
})
