import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

/**
 * DELETE /api/videos/[id].
 *
 * Проверяем главное: удаление видео освобождает Storage — и файл, и обложку.
 * Раньше политики DELETE у bucket не было, `remove()` молча ничего не удалял.
 */

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  video: null as Record<string, unknown> | null,
  deleteError: null as null | { message: string },
  removeCalls: [] as string[][],
  removeError: null as null | { message: string },
  revalidateTag: vi.fn(),
}))

vi.mock('next/cache', () => ({
  revalidateTag: state.revalidateTag,
  unstable_cache: (fn: unknown) => fn,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    storage: {
      from: () => ({
        remove: async (paths: string[]) => {
          state.removeCalls.push(paths)
          return { error: state.removeError }
        },
      }),
    },
    from: (table: string) => {
      if (table === 'videos') {
        const builder: any = {
          select: () => builder,
          eq: () => builder,
          maybeSingle: async () => ({ data: state.video, error: null }),
          delete: () => {
            const chain: any = {
              eq: () => chain,
              then: (onFulfilled: (value: unknown) => unknown) =>
                Promise.resolve({ error: state.deleteError }).then(onFulfilled),
            }
            return chain
          },
        }
        return builder
      }
      throw new Error(`unexpected table ${table}`)
    },
  }),
}))

import { DELETE } from './route'

const request = new NextRequest('http://localhost:3000/api/videos/video-1', { method: 'DELETE' })
const params = Promise.resolve({ id: 'video-1' })

const BASE = 'https://proj.supabase.co/storage/v1/object/public/Videos'

describe('DELETE /api/videos/[id]', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.deleteError = null
    state.removeError = null
    state.removeCalls = []
    state.video = {
      id: 'video-1',
      creator_id: 'u1',
      hls_url: `${BASE}/u1/123-clip.mp4`,
      thumbnail_url: `${BASE}/u1/posters/poster-456.jpg`,
    }
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await DELETE(request, { params })
    expect(res.status).toBe(401)
  })

  it('видео не найдено → 404', async () => {
    state.video = null
    const res = await DELETE(request, { params })
    expect(res.status).toBe(404)
  })

  it('чужое видео → 403 и ничего не удаляет', async () => {
    state.video = { ...state.video, creator_id: 'other' }
    const res = await DELETE(request, { params })

    expect(res.status).toBe(403)
    expect(state.removeCalls).toHaveLength(0)
  })

  it('удаляет файл видео и обложку одним запросом', async () => {
    const res = await DELETE(request, { params })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.storageCleaned).toBe(true)
    expect(state.removeCalls).toEqual([['u1/123-clip.mp4', 'u1/posters/poster-456.jpg']])
    expect(state.revalidateTag).toHaveBeenCalledWith('feed')
  })

  it('без обложки удаляет только видео', async () => {
    state.video = { ...state.video, thumbnail_url: null }
    await DELETE(request, { params })

    expect(state.removeCalls).toEqual([['u1/123-clip.mp4']])
  })

  it('внешняя обложка не попадает в список удаления', async () => {
    state.video = { ...state.video, thumbnail_url: 'https://cdn.example.com/poster.jpg' }
    await DELETE(request, { params })

    expect(state.removeCalls).toEqual([['u1/123-clip.mp4']])
  })

  it('ошибка удаления записи → 400, файлы не трогаем', async () => {
    state.deleteError = { message: 'permission denied' }
    const res = await DELETE(request, { params })

    expect(res.status).toBe(400)
    expect(state.removeCalls).toHaveLength(0)
  })

  it('ошибка Storage не ломает ответ', async () => {
    state.removeError = { message: 'storage unavailable' }
    const res = await DELETE(request, { params })

    expect(res.status).toBe(200)
  })
})
