import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

/**
 * PUT /api/videos/[id]/products/order
 *
 * Переписывает позиции по присланному порядку. Набор id обязан совпадать с
 * текущими связями видео — иначе можно было бы переставить чужие товары.
 */

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  video: { creator_id: 'u1' } as { creator_id: string } | null,
  links: [] as Array<{ product_id: string }>,
  listError: null as null | { message: string },
  updates: [] as Array<{ product_id: string; position: number }>,
  updateError: null as null | { message: string },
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

      return {
        select: () => {
          const chain: any = {
            eq: () => chain,
            then: (onFulfilled: (value: unknown) => unknown) =>
              Promise.resolve({ data: state.links, error: state.listError }).then(onFulfilled),
          }
          return chain
        },
        update: (patch: { position: number }) => ({
          eq: () => ({
            eq: (_column: string, productId: string) => {
              state.updates.push({ product_id: productId, position: patch.position })
              return Promise.resolve({ error: state.updateError })
            },
          }),
        }),
      }
    },
  }),
}))

import { PUT } from './route'

const params = Promise.resolve({ id: 'video-1' })

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const C = '00000000-0000-4000-8000-00000000000c'
const STRANGER = '00000000-0000-4000-8000-0000000000ff'

function req(body: unknown) {
  return new NextRequest('http://localhost:3000/api/videos/video-1/products/order', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('PUT /api/videos/[id]/products/order', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.video = { creator_id: 'u1' }
    state.links = [{ product_id: A }, { product_id: B }, { product_id: C }]
    state.listError = null
    state.updates = []
    state.updateError = null
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await PUT(req({ order: [A, B, C] }), { params })
    expect(res.status).toBe(401)
  })

  it('чужое видео → 404', async () => {
    state.video = { creator_id: 'other' }
    const res = await PUT(req({ order: [A, B, C] }), { params })
    expect(res.status).toBe(404)
    expect(state.updates).toHaveLength(0)
  })

  it('переписывает позиции по индексам и сбрасывает кеш ленты', async () => {
    const res = await PUT(req({ order: [C, A, B] }), { params })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.order).toEqual([C, A, B])
    expect(state.updates).toEqual([
      { product_id: C, position: 0 },
      { product_id: A, position: 1 },
      { product_id: B, position: 2 },
    ])
    expect(state.revalidateTag).toHaveBeenCalledWith('feed')
  })

  it('дубликаты → 400 без записи', async () => {
    const res = await PUT(req({ order: [A, A, B] }), { params })

    expect(res.status).toBe(400)
    expect(state.updates).toHaveLength(0)
  })

  it('мусор вместо id → 400', async () => {
    const res = await PUT(req({ order: ['order'] }), { params })
    expect(res.status).toBe(400)
  })

  it('пустой список → 400', async () => {
    const res = await PUT(req({ order: [] }), { params })
    expect(res.status).toBe(400)
  })

  it('чужой id в наборе → 409 и ничего не меняется', async () => {
    const res = await PUT(req({ order: [A, B, STRANGER] }), { params })
    const json = await res.json()

    expect(res.status).toBe(409)
    expect(json.error).toMatch(/ровно те товары/i)
    expect(state.updates).toHaveLength(0)
  })

  it('неполный набор → 409', async () => {
    const res = await PUT(req({ order: [A, B] }), { params })

    expect(res.status).toBe(409)
    expect(state.updates).toHaveLength(0)
  })

  it('ошибка обновления → 500 без подробностей', async () => {
    state.updateError = { message: 'permission denied for table video_products' }
    const res = await PUT(req({ order: [B, A, C] }), { params })
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('permission denied')
  })

  it('ошибка чтения связей → 500', async () => {
    state.listError = { message: 'boom' }
    const res = await PUT(req({ order: [A] }), { params })
    expect(res.status).toBe(500)
  })
})
