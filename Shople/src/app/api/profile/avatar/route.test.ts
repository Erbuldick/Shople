import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

/**
 * Аватар профиля: загрузка и удаление.
 *
 * Проверяем то, что нельзя сделать на клиенте: сервер сам проверяет тип и
 * размер, пишет публичный URL в профиль и убирает предыдущий файл, чтобы в
 * bucket не копились брошенные картинки.
 */

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  profile: { avatar_url: null } as { avatar_url: string | null } | null,
  uploadError: null as null | { message: string },
  updateError: null as null | { message: string },
  uploads: [] as string[],
  removed: [] as string[],
  lastUpdate: null as Record<string, unknown> | null,
  revalidatePath: vi.fn(),
}))

vi.mock('next/cache', () => ({
  revalidatePath: state.revalidatePath,
  unstable_cache: (fn: unknown) => fn,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          state.uploads.push(path)
          return { error: state.uploadError }
        },
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/Avatars/${path}` },
        }),
        remove: async (paths: string[]) => {
          state.removed.push(...paths)
          return { error: null }
        },
      }),
    },
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: state.profile, error: null }) }),
      }),
      update: (patch: Record<string, unknown>) => {
        state.lastUpdate = patch
        return {
          eq: async () => ({ error: state.updateError }),
        }
      },
    }),
  }),
}))

import { DELETE, POST } from './route'

function makeFile(type = 'image/jpeg', size = 20_000): File {
  const file = new File(['x'], 'avatar.jpg', { type })
  Object.defineProperty(file, 'size', { value: size, configurable: true })
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new ArrayBuffer(8),
    configurable: true,
  })
  return file
}

function requestWith(file: File | null): NextRequest {
  const formData = new FormData()
  if (file) formData.append('avatar', file)

  return {
    headers: new Headers(),
    formData: async () => formData,
  } as unknown as NextRequest
}

describe('POST /api/profile/avatar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.profile = { avatar_url: null }
    state.uploadError = null
    state.updateError = null
    state.uploads = []
    state.removed = []
    state.lastUpdate = null
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await POST(requestWith(makeFile()))
    expect(res.status).toBe(401)
  })

  it('без файла → 400', async () => {
    const res = await POST(requestWith(null))
    expect(res.status).toBe(400)
  })

  it('неподдерживаемый тип → 400 и файл не уходит в Storage', async () => {
    const res = await POST(requestWith(makeFile('image/gif')))

    expect(res.status).toBe(400)
    expect(state.uploads).toHaveLength(0)
  })

  it('слишком большой файл → 400', async () => {
    const res = await POST(requestWith(makeFile('image/jpeg', 3 * 1024 * 1024)))

    expect(res.status).toBe(400)
    expect(state.uploads).toHaveLength(0)
  })

  it('загружает файл, пишет URL в профиль и возвращает его', async () => {
    const res = await POST(requestWith(makeFile()))
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(state.uploads[0]).toMatch(/^u1\/avatar-\d+\.jpg$/)
    expect(state.lastUpdate?.avatar_url).toBe(json.avatarUrl)
    expect(json.avatarUrl).toContain('/Avatars/u1/avatar-')
    expect(state.revalidatePath).toHaveBeenCalled()
  })

  it('удаляет предыдущий файл, если он наш', async () => {
    state.profile = {
      avatar_url: 'https://proj.supabase.co/storage/v1/object/public/Avatars/u1/avatar-old.jpg',
    }

    await POST(requestWith(makeFile()))

    expect(state.removed).toEqual(['u1/avatar-old.jpg'])
  })

  it('не трогает внешнюю картинку в avatar_url', async () => {
    state.profile = { avatar_url: 'https://cdn.example.com/a.jpg' }

    await POST(requestWith(makeFile()))

    expect(state.removed).toHaveLength(0)
  })

  it('сбой загрузки в Storage → 500 без подробностей', async () => {
    state.uploadError = { message: 'Bucket not found: service_role' }
    const res = await POST(requestWith(makeFile()))
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('service_role')
    expect(state.lastUpdate).toBeNull()
  })

  it('сбой записи профиля → 500 и новый файл убирается', async () => {
    state.updateError = { message: 'permission denied for table profiles' }
    const res = await POST(requestWith(makeFile()))

    expect(res.status).toBe(500)
    expect(state.removed).toHaveLength(1)
    expect(state.removed[0]).toMatch(/^u1\/avatar-\d+\.jpg$/)
  })
})

describe('DELETE /api/profile/avatar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.updateError = null
    state.profile = {
      avatar_url: 'https://proj.supabase.co/storage/v1/object/public/Avatars/u1/avatar-old.jpg',
    }
    state.removed = []
    state.lastUpdate = null
  })

  it('без сессии → 401', async () => {
    state.user = null
    const res = await DELETE()
    expect(res.status).toBe(401)
  })

  it('очищает поле и удаляет файл', async () => {
    const res = await DELETE()
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json.avatarUrl).toBeNull()
    expect(state.lastUpdate?.avatar_url).toBeNull()
    expect(state.removed).toEqual(['u1/avatar-old.jpg'])
  })

  it('без аватара просто очищает поле', async () => {
    state.profile = { avatar_url: null }
    const res = await DELETE()

    expect(res.status).toBe(200)
    expect(state.removed).toHaveLength(0)
  })
})
