import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const fetchMock = vi.hoisted(() => vi.fn())

vi.mock('@/lib/supabase/server', () => ({}))

import {
  normalizeBaseUrl,
  r2Endpoint,
  r2PublicUrl,
  readR2Config,
  videoObjectKey,
  videoStorageProvider,
} from './config'
import { R2Error, deleteFromR2, uploadToR2 } from './r2'

const ENV_KEYS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_PUBLIC_BASE_URL',
] as const

function setFullEnv(overrides: Partial<Record<(typeof ENV_KEYS)[number], string>> = {}) {
  const values: Record<string, string> = {
    R2_ACCOUNT_ID: 'acc123',
    R2_ACCESS_KEY_ID: 'key123',
    R2_SECRET_ACCESS_KEY: 'secret123',
    R2_BUCKET: 'shople-videos',
    R2_PUBLIC_BASE_URL: 'https://pub-abc.r2.dev',
    ...overrides,
  }

  for (const key of ENV_KEYS) process.env[key] = values[key]
}

function clearEnv() {
  for (const key of ENV_KEYS) delete process.env[key]
}

describe('readR2Config', () => {
  afterEach(clearEnv)

  it('без переменных возвращает null', () => {
    clearEnv()
    expect(readR2Config()).toBeNull()
    expect(videoStorageProvider()).toBe('supabase')
  })

  it('требует все пять переменных', () => {
    for (const missing of ENV_KEYS) {
      setFullEnv()
      delete process.env[missing]

      expect(readR2Config(), `без ${missing}`).toBeNull()
    }

    setFullEnv()
    expect(readR2Config()).not.toBeNull()
  })

  it('пустую строку считает отсутствием значения', () => {
    setFullEnv({ R2_BUCKET: '   ' })
    expect(readR2Config()).toBeNull()
  })

  it('собирает конфиг и убирает слэши у домена', () => {
    setFullEnv({ R2_PUBLIC_BASE_URL: 'https://cdn.shople.ru///' })

    expect(readR2Config()).toMatchObject({
      accountId: 'acc123',
      bucket: 'shople-videos',
      publicBaseUrl: 'https://cdn.shople.ru',
    })
    expect(videoStorageProvider()).toBe('r2')
  })
})

describe('normalizeBaseUrl', () => {
  it('убирает завершающие слэши', () => {
    expect(normalizeBaseUrl('https://cdn.test/')).toBe('https://cdn.test')
    expect(normalizeBaseUrl('https://cdn.test///')).toBe('https://cdn.test')
    expect(normalizeBaseUrl('https://cdn.test')).toBe('https://cdn.test')
  })
})

describe('адреса объекта', () => {
  const config = {
    accountId: 'acc123',
    accessKeyId: 'key',
    secretAccessKey: 'secret',
    bucket: 'shople-videos',
    publicBaseUrl: 'https://pub-abc.r2.dev',
  }

  it('endpoint ведёт на S3-API R2', () => {
    expect(r2Endpoint(config, 'user-1/1700000000-clip.mp4')).toBe(
      'https://acc123.r2.cloudflarestorage.com/shople-videos/user-1/1700000000-clip.mp4'
    )
  })

  it('публичный URL собирается из домена и ключа', () => {
    expect(r2PublicUrl(config, 'user-1/clip.mp4')).toBe(
      'https://pub-abc.r2.dev/user-1/clip.mp4'
    )
  })

  it('сегменты ключа кодируются, слэши остаются', () => {
    const key = 'user 1/файл +.mp4'

    expect(r2Endpoint(config, key)).toContain('/user%201/%D1%84%D0%B0%D0%B9%D0%BB%20%2B.mp4')
    expect(r2PublicUrl(config, key)).toContain('/user%201/%D1%84%D0%B0%D0%B9%D0%BB%20%2B.mp4')
  })
})

describe('videoObjectKey', () => {
  it('складывает ключ как <user>/<время>-<имя>', () => {
    expect(videoObjectKey('u-1', 'clip.mp4', 1700000000000)).toBe('u-1/1700000000000-clip.mp4')
  })

  it('чистит опасные символы в имени', () => {
    expect(videoObjectKey('u-1', '../../etc/passwd', 1)).toBe('u-1/1-.._.._etc_passwd')
    expect(videoObjectKey('u-1', 'клип №1.mp4', 1)).toBe('u-1/1-______1.mp4')
  })

  it('пустое имя заменяется на безопасное', () => {
    expect(videoObjectKey('u-1', '', 1)).toBe('u-1/1-video.mp4')
    expect(videoObjectKey('u-1', '///', 1)).toBe('u-1/1-video.mp4')
  })
})

describe('uploadToR2', () => {
  const config = {
    accountId: 'acc123',
    accessKeyId: 'key123',
    secretAccessKey: 'secret123',
    bucket: 'shople-videos',
    publicBaseUrl: 'https://pub-abc.r2.dev',
  }

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('отправляет PUT с подписью и возвращает публичный URL', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => '' })

    const result = await uploadToR2(config, 'u-1/clip.mp4', Buffer.from('video'), 'video/mp4')

    expect(result).toEqual({ url: 'https://pub-abc.r2.dev/u-1/clip.mp4', key: 'u-1/clip.mp4' })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }]
    expect(url).toContain('acc123.r2.cloudflarestorage.com/shople-videos/u-1/clip.mp4')
    expect(init.method).toBe('PUT')
    expect(init.headers.Authorization).toContain('AWS4-HMAC-SHA256')
    expect(init.headers['content-type']).toBe('video/mp4')
    expect(init.headers['cache-control']).toContain('immutable')
    // Имя объекта уникально — перезапись запрещаем
    expect(init.headers['if-none-match']).toBe('*')
  })

  it('ошибку R2 превращает в R2Error со статусом', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, text: async () => 'SignatureDoesNotMatch' })

    await expect(uploadToR2(config, 'u-1/clip.mp4', Buffer.from('v'), 'video/mp4')).rejects.toThrow(
      R2Error
    )

    try {
      await uploadToR2(config, 'u-1/clip.mp4', Buffer.from('v'), 'video/mp4')
    } catch (error) {
      expect((error as R2Error).status).toBe(403)
      expect((error as R2Error).detail).toContain('SignatureDoesNotMatch')
    }
  })

  it('сетевой сбой не глотает', async () => {
    fetchMock.mockRejectedValue(new Error('network down'))

    await expect(uploadToR2(config, 'u-1/clip.mp4', Buffer.from('v'), 'video/mp4')).rejects.toThrow(
      'network down'
    )
  })
})

describe('deleteFromR2', () => {
  const config = {
    accountId: 'acc123',
    accessKeyId: 'key',
    secretAccessKey: 'secret',
    bucket: 'shople-videos',
    publicBaseUrl: 'https://pub-abc.r2.dev',
  }

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('удаляет без тела, с подписью', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 204, text: async () => '' })

    await deleteFromR2(config, 'u-1/clip.mp4')

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit & { headers: Record<string, string> }]
    expect(url).toContain('/shople-videos/u-1/clip.mp4')
    expect(init.method).toBe('DELETE')
    expect(init.headers.Authorization).toContain('AWS4-HMAC-SHA256')
  })

  it('404 — это успех: файла уже нет', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 404, text: async () => 'NoSuchKey' })

    await expect(deleteFromR2(config, 'u-1/clip.mp4')).resolves.toBeUndefined()
  })

  it('прочие ошибки — исключение', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500, text: async () => 'internal' })

    await expect(deleteFromR2(config, 'u-1/clip.mp4')).rejects.toThrow(R2Error)
  })
})
