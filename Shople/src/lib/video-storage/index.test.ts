import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'

const fetchMock = vi.hoisted(() => vi.fn())

vi.stubGlobal('fetch', fetchMock)

import { saveVideo, removeVideo, VideoStorageError } from './index'

const ENV_KEYS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_PUBLIC_BASE_URL',
] as const

function clearEnv() {
  for (const key of ENV_KEYS) delete process.env[key]
}

function setR2Env() {
  process.env.R2_ACCOUNT_ID = 'acc'
  process.env.R2_ACCESS_KEY_ID = 'key'
  process.env.R2_SECRET_ACCESS_KEY = 'secret'
  process.env.R2_BUCKET = 'shople-videos'
  process.env.R2_PUBLIC_BASE_URL = 'https://pub.r2.dev'
}

/** Минимальный двойник Supabase Storage. */
function fakeSupabase(behaviour: { uploadError?: string; publicUrl?: string | null } = {}) {
  const upload = vi.fn().mockResolvedValue({ error: behaviour.uploadError ? { message: behaviour.uploadError } : null })
  const remove = vi.fn().mockResolvedValue({ error: null })
  const getPublicUrl = vi.fn().mockReturnValue({
    data: { publicUrl: behaviour.publicUrl === undefined ? 'https://xpf.supabase.co/storage/v1/object/public/Videos/u/clip.mp4' : behaviour.publicUrl },
  })

  return {
    client: { storage: { from: () => ({ upload, remove, getPublicUrl }) } } as unknown as SupabaseClient,
    upload,
    remove,
    getPublicUrl,
  }
}

const input = {
  userId: 'u-1',
  fileName: 'clip.mp4',
  body: Buffer.from('video-bytes'),
  contentType: 'video/mp4',
  timestamp: 1700000000000,
}

describe('saveVideo с настроенным R2', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    setR2Env()
  })

  afterEach(clearEnv)

  it('файл уходит в R2, возвращается публичный адрес R2', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => '' })
    const { client, upload } = fakeSupabase()

    const stored = await saveVideo({ supabase: client, ...input })

    expect(stored).toEqual({
      url: 'https://pub.r2.dev/u-1/1700000000000-clip.mp4',
      key: 'u-1/1700000000000-clip.mp4',
      provider: 'r2',
    })
    // В Supabase Storage при этом ничего не пишем
    expect(upload).not.toHaveBeenCalled()
  })

  it('ключ объекта совпадает с прежним путём в Storage', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => '' })
    const { client } = fakeSupabase()

    const stored = await saveVideo({ supabase: client, ...input })

    expect(stored.key).toBe('u-1/1700000000000-clip.mp4')
    const [url] = fetchMock.mock.calls[0] as [string]
    expect(url).toContain('/shople-videos/u-1/1700000000000-clip.mp4')
  })

  it('ошибка R2 не подменяется успехом', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, text: async () => 'denied' })
    const { client } = fakeSupabase()

    await expect(saveVideo({ supabase: client, ...input })).rejects.toThrow(/R2 upload failed/)
  })
})

describe('saveVideo без R2 (аварийный откат)', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    clearEnv()
  })

  it('использует Supabase Storage и ставит год кэша', async () => {
    const { client, upload, getPublicUrl } = fakeSupabase()

    const stored = await saveVideo({ supabase: client, ...input })

    expect(stored.provider).toBe('supabase')
    expect(stored.url).toContain('xpf.supabase.co')
    expect(upload).toHaveBeenCalledWith(
      'u-1/1700000000000-clip.mp4',
      input.body,
      expect.objectContaining({ cacheControl: '31536000', upsert: false, contentType: 'video/mp4' })
    )
    expect(getPublicUrl).toHaveBeenCalledWith('u-1/1700000000000-clip.mp4')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ошибка Storage — доменная ошибка с провайдером', async () => {
    const { client } = fakeSupabase({ uploadError: 'Bucket not found' })

    await expect(saveVideo({ supabase: client, ...input })).rejects.toBeInstanceOf(VideoStorageError)
  })

  it('без публичного URL — ошибка, а не пустая ссылка в базе', async () => {
    const { client } = fakeSupabase({ publicUrl: null })

    await expect(saveVideo({ supabase: client, ...input })).rejects.toThrow(/публичный URL/)
  })
})

describe('removeVideo', () => {
  beforeEach(() => {
    fetchMock.mockReset()
  })

  afterEach(clearEnv)

  it('для R2 удаляет через S3 API', async () => {
    setR2Env()
    fetchMock.mockResolvedValue({ ok: true, status: 204, text: async () => '' })
    const { client, remove } = fakeSupabase()

    await removeVideo(client, 'u-1/clip.mp4', 'r2')

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('acc.r2.cloudflarestorage.com')
    expect(init.method).toBe('DELETE')
    expect(remove).not.toHaveBeenCalled()
  })

  it('для R2 без настроек — предупреждение, но не падение', async () => {
    clearEnv()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { client, remove } = fakeSupabase()

    await expect(removeVideo(client, 'u-1/clip.mp4', 'r2')).resolves.toBeUndefined()

    expect(warn).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(remove).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('для Supabase удаляет из бакета', async () => {
    const { client, remove } = fakeSupabase()

    await removeVideo(client, 'u-1/clip.mp4', 'supabase')

    expect(remove).toHaveBeenCalledWith(['u-1/clip.mp4'])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ошибку удаления в Supabase не роняет наружу', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const client = {
      storage: { from: () => ({ remove: vi.fn().mockResolvedValue({ error: { message: 'нет прав' } }) }) },
    } as unknown as SupabaseClient

    await expect(removeVideo(client, 'u-1/clip.mp4', 'supabase')).resolves.toBeUndefined()
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })
})
