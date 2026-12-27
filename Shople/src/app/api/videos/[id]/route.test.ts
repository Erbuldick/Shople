import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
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

/**
 * Видео из R2 удаляются через S3 API, а не через Supabase Storage: записи,
 * созданные до переезда, и после него лежат в разных местах, и маршрут
 * определяет хранилище по домену в `hls_url`.
 */
describe('DELETE /api/videos/[id] → видео в R2', () => {
  const R2_KEYS = [
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_BUCKET',
    'R2_PUBLIC_BASE_URL',
  ] as const

  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.deleteError = null
    state.removeError = null
    state.removeCalls = []

    process.env.R2_ACCOUNT_ID = 'acc'
    process.env.R2_ACCESS_KEY_ID = 'key'
    process.env.R2_SECRET_ACCESS_KEY = 'secret'
    process.env.R2_BUCKET = 'shople-videos'
    process.env.R2_PUBLIC_BASE_URL = 'https://pub-test.r2.dev'

    state.video = {
      id: 'video-1',
      creator_id: 'u1',
      hls_url: 'https://pub-test.r2.dev/u1/123-clip.mp4',
      thumbnail_url: `${BASE}/u1/posters/poster-456.jpg`,
    }

    fetchMock.mockReset()
    fetchMock.mockResolvedValue({ ok: true, status: 204, text: async () => '' })
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    for (const key of R2_KEYS) delete process.env[key]
    vi.unstubAllGlobals()
  })

  it('видео удаляется из R2, обложка — из Supabase Storage', async () => {
    const res = await DELETE(request, { params })
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.storageCleaned).toBe(true)

    // R2 — через S3 API
    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit)?.method === 'DELETE'
    )
    expect(deleteCall).toBeTruthy()
    expect((deleteCall as [string])[0]).toContain(
      'acc.r2.cloudflarestorage.com/shople-videos/u1/123-clip.mp4'
    )

    // Обложка остаётся в Supabase Storage
    expect(state.removeCalls).toEqual([['u1/posters/poster-456.jpg']])
  })

  it('ошибка R2 не мешает удалить запись и обложку', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, text: async () => 'internal' })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const res = await DELETE(request, { params })

    expect(res.status).toBe(200)
    expect(state.removeCalls).toEqual([['u1/posters/poster-456.jpg']])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('старое видео из Supabase удаляется прежним способом', async () => {
    state.video = {
      ...state.video,
      hls_url: `${BASE}/u1/123-clip.mp4`,
    }

    await DELETE(request, { params })

    expect(fetchMock).not.toHaveBeenCalled()
    expect(state.removeCalls).toEqual([['u1/123-clip.mp4', 'u1/posters/poster-456.jpg']])
  })
})
