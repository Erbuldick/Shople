import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { MAX_POSTER_SIZE_BYTES, MAX_VIDEO_SIZE_BYTES, MAX_VIDEO_SIZE_MB } from '@/lib/constants'

/**
 * Тесты маршрута загрузки.
 *
 * Раньше маршрут не был покрыт вовсе: порядок проверок (тело читалось до
 * авторизации), лимит размера и обработка ошибок проверялись только руками.
 */

const state = vi.hoisted(() => ({
  user: { id: 'u1' } as { id: string } | null,
  tables: {} as Record<string, unknown>,
  uploadError: null as null | { message: string },
  posterUploadError: null as null | { message: string },
  videoInsertError: null as null | { message: string; code?: string },
  productInsertError: null as null | { message: string; code?: string },
  videoInsert: null as null | Record<string, unknown>,
  videoProductInserts: [] as Record<string, unknown>[],
  uploadPaths: [] as string[],
  removeCalls: [] as string[],
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: state.user } }),
    },
    storage: {
      from: () => ({
        upload: async (path: string) => {
          state.uploadPaths.push(path)
          if (path.includes('/posters/') && state.posterUploadError) {
            return { error: state.posterUploadError }
          }
          return { error: state.uploadError }
        },
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://proj.supabase.co/storage/v1/object/public/Videos/${path}` },
        }),
        remove: async (paths: string[]) => {
          state.removeCalls.push(...paths)
          return { error: null }
        },
      }),
    },
    from: (table: string) => makeBuilder(table),
  }),
}))

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))

import { POST } from './route'

/** Минимальный фейк PostgREST-билдера: chainable + thenable. */
function makeBuilder(table: string): any {
  const builder: any = {}
  const chain = () => builder

  builder.insert = (payload: Record<string, unknown>) => {
    if (table === 'videos') state.videoInsert = payload
    if (table === 'video_products') state.videoProductInserts.push(payload)
    return builder
  }
  builder.update = chain
  builder.select = chain
  builder.eq = chain
  builder.in = chain
  builder.limit = chain
  builder.order = chain

  builder.single = async () => {
    if (table === 'videos') {
      if (state.videoInsertError) return { data: null, error: state.videoInsertError }
      return {
        data: {
          id: 'video-new',
          title: state.videoInsert?.title ?? '',
          status: 'draft',
          hls_url: state.videoInsert?.hls_url ?? 'https://cdn/v.mp4',
          category: null,
        },
        error: null,
      }
    }
    if (table === 'products') {
      if (state.productInsertError) return { data: null, error: state.productInsertError }
      return { data: { id: 'product-1' }, error: null }
    }
    return { data: null, error: null }
  }

  builder.maybeSingle = async () => ({ data: state.tables[table] ?? null, error: null })

  builder.then = (onFulfilled: any) => Promise.resolve({ data: null, error: null }).then(onFulfilled)
  builder.catch = (onRejected: any) => Promise.resolve({ data: null, error: null }).catch(onRejected)

  return builder
}

/**
 * File с нужными маршруту полями.
 * FormData превращает в строку всё, что не Blob/File, поэтому берём настоящий
 * File и добавляем arrayBuffer (jsdom его не реализует) и нужный size.
 */
function makeFile(name = 'clip.mp4', type = 'video/mp4', size = 1024): File {
  const file = new File(['x'], name, { type })
  Object.defineProperty(file, 'size', { value: size, configurable: true })
  Object.defineProperty(file, 'arrayBuffer', {
    value: async () => new ArrayBuffer(8),
    configurable: true,
  })
  return file
}

/** Обложка: картинка с нужным типом и размером. */
function makePoster(type = 'image/jpeg', size = 20_000): File {
  return makeFile('poster.jpg', type, size)
}

function makeRequest(options: {
  file?: File | null
  description?: string | null
  productUrls?: string[]
  productMeta?: unknown
  poster?: File | null
  category?: string | null
} = {}): NextRequest {
  const formData = new FormData()
  if (options.file !== null) formData.append('video', options.file ?? makeFile())
  if (options.description !== null) formData.append('description', options.description ?? 'Описание видео')
  if (options.category) formData.append('category', options.category)
  if (options.poster) formData.append('poster', options.poster)
  for (const url of options.productUrls ?? []) formData.append('productUrl', url)
  if (options.productMeta !== undefined) {
    formData.append(
      'productMeta',
      typeof options.productMeta === 'string'
        ? options.productMeta
        : JSON.stringify(options.productMeta)
    )
  }

  // Маршруту нужны только заголовки и formData(): jsdom-овский FormData
  // в теле NextRequest не разбирается полифиллом undici, поэтому подменяем
  // ровно используемую поверхность запроса.
  return {
    headers: new Headers(),
    formData: async () => formData,
  } as unknown as NextRequest
}

describe('POST /api/upload', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    state.user = { id: 'u1' }
    state.tables = {}
    state.uploadError = null
    state.videoInsertError = null
    state.productInsertError = null
    state.videoInsert = null
    state.videoProductInserts = []
    state.uploadPaths = []
    state.removeCalls = []
    state.posterUploadError = null
    // Лимит частоты — свой ключ на пользователя; сбрасываем через уникальный id
    state.user = { id: `u-${Math.random().toString(36).slice(2)}` }
  })

  it('без сессии → 401 и тело не разбирается', async () => {
    state.user = null
    const res = await POST(makeRequest())
    expect(res.status).toBe(401)
  })

  it('без файла → 400', async () => {
    const res = await POST(makeRequest({ file: null }))
    expect(res.status).toBe(400)
  })

  it('без описания → 400', async () => {
    const res = await POST(makeRequest({ description: null }))
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toMatch(/описание/i)
  })

  it('слишком длинное описание → 400', async () => {
    const res = await POST(makeRequest({ description: 'а'.repeat(2001) }))
    expect(res.status).toBe(400)
  })

  it('слишком большой файл → 413 с лимитом из общих констант', async () => {
    const res = await POST(makeRequest({ file: makeFile('big.mp4', 'video/mp4', MAX_VIDEO_SIZE_BYTES + 1) }))
    expect(res.status).toBe(413)
    const json = await res.json()
    expect(json.error).toContain(String(MAX_VIDEO_SIZE_MB))
  })

  it('неподдерживаемый тип → 400', async () => {
    const res = await POST(makeRequest({ file: makeFile('doc.pdf', 'application/pdf') }))
    expect(res.status).toBe(400)
    const json = await res.json()
    expect(json.error).toMatch(/формат/i)
  })

  it('пустой MIME с видео-расширением пропускается', async () => {
    const res = await POST(makeRequest({ file: makeFile('clip.mp4', '') }))
    expect(res.status).toBe(200)
  })

  it('обрезает название до 100 символов из описания', async () => {
    const res = await POST(makeRequest({ description: 'я'.repeat(150) }))
    const json = await res.json()
    expect(json.video.title.length).toBe(100)
  })

  it('привязывает только ссылки маркетплейсов и считает отброшенные', async () => {
    state.tables.products = null

    const res = await POST(
      makeRequest({
        productUrls: [
          'https://www.ozon.ru/product/123456/',
          'https://evil.example.com/product/1',
          'https://www.ozon.ru/product/123456/', // дубль
        ],
      })
    )

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.productsLinked).toBe(1)
    expect(json.rejectedProducts).toBe(1)
  })

  it('не привязывает товар, если в ссылке нет id товара', async () => {
    const res = await POST(makeRequest({ productUrls: ['https://www.ozon.ru'] }))

    const json = await res.json()
    expect(json.rejectedProducts).toBe(0)
    expect(json.productsLinked).toBe(0)
  })

  it('пишет название, цену и фото товара в связь', async () => {
    state.tables.products = null

    const res = await POST(
      makeRequest({
        productUrls: ['https://www.ozon.ru/product/123456/'],
        productMeta: [
          {
            index: 0,
            title: 'Фито-лампа',
            price: '2 990',
            imageUrl: 'https://cdn.example.com/lamp.jpg',
          },
        ],
      })
    )

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.productsUpdated).toBe(1)
    expect(state.videoProductInserts[0]).toMatchObject({
      display_title: 'Фито-лампа',
      display_price: 2990,
      display_image_url: 'https://cdn.example.com/lamp.jpg',
    })
  })

  it('без productMeta связи создаются без презентации', async () => {
    state.tables.products = null

    const res = await POST(makeRequest({ productUrls: ['https://www.ozon.ru/product/123456/'] }))

    const json = await res.json()
    expect(json.productsLinked).toBe(1)
    expect(json.productsUpdated).toBe(0)
    expect(state.videoProductInserts[0]).toMatchObject({ display_title: null })
  })

  it('индекс метаданных считается по исходному списку ссылок', async () => {
    state.tables.products = null

    const res = await POST(
      makeRequest({
        productUrls: [
          'https://evil.example.com/product/1', // отбрасывается фильтром
          'https://www.ozon.ru/product/777777/',
        ],
        productMeta: [{ index: 1, title: 'Второй товар' }],
      })
    )

    expect(res.status).toBe(200)
    expect(state.videoProductInserts[0]).toMatchObject({
      display_title: 'Второй товар',
    })
  })

  it('мусор в productMeta не ломает загрузку', async () => {
    state.tables.products = null

    const brokenJson = await POST(
      makeRequest({
        productUrls: ['https://www.ozon.ru/product/123456/'],
        productMeta: '{не json',
      })
    )
    expect(brokenJson.status).toBe(200)

    const badItems = await POST(
      makeRequest({
        productUrls: ['https://www.ozon.ru/product/123456/'],
        productMeta: [
          'строка',
          { index: -1, title: 'Минус' },
          { index: 0, title: 'а'.repeat(500) },
          { index: 0, imageUrl: 'http://insecure.example.com/a.jpg' },
        ],
      })
    )

    const json = await badItems.json()
    expect(badItems.status).toBe(200)
    expect(json.productsUpdated).toBe(0)
    expect(state.videoProductInserts[0]).toMatchObject({ display_title: null })
  })

  it('категория вне allowlist сбрасывается', async () => {
    const res = await POST(makeRequest({ category: 'unknown-category' }))
    expect(res.status).toBe(200)
  })

  it('ошибка Storage → 500 без внутренних деталей', async () => {
    state.uploadError = { message: 'policies violated: service_role secret mismatch' }

    const res = await POST(makeRequest())
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('service_role')
  })

  it('ошибка создания видео удаляет загруженный файл', async () => {
    state.videoInsertError = { message: 'insert failed' }

    const res = await POST(makeRequest())

    expect(res.status).toBe(500)
    expect(state.removeCalls).toHaveLength(1)
    expect(state.removeCalls[0]).toMatch(/^u-/)
  })

  it('ошибка insert товара не ломает загрузку', async () => {
    state.productInsertError = { message: 'boom' }

    const res = await POST(makeRequest({ productUrls: ['https://www.ozon.ru/product/123456/'] }))

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.productsLinked).toBe(0)
  })

  it('не отдаёт клиенту текст исключения', async () => {
    const req = {
      headers: new Headers(),
      formData: async () => {
        throw new TypeError('Failed to parse body as FormData: service_role=secret')
      },
    } as unknown as NextRequest

    const res = await POST(req)
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('service_role')
    expect(json.error).toMatch(/Внутренняя ошибка/)
  })

  describe('обложка видео', () => {
    it('сохраняет обложку и пишет её в thumbnail_url', async () => {
      const res = await POST(makeRequest({ poster: makePoster() }))
      expect(res.status).toBe(200)

      const posterPath = state.uploadPaths.find((path) => path.includes('/posters/'))
      expect(posterPath).toMatch(/^u-[a-z0-9]+\/posters\/poster-\d+\.jpg$/)
      expect(String(state.videoInsert?.thumbnail_url)).toContain('/posters/')
    })

    it('без обложки видео создаётся с пустым thumbnail_url', async () => {
      const res = await POST(makeRequest())
      expect(res.status).toBe(200)

      expect(state.videoInsert?.thumbnail_url).toBeNull()
      expect(state.uploadPaths.some((path) => path.includes('/posters/'))).toBe(false)
    })

    it('обложка больше лимита отбрасывается, видео создаётся', async () => {
      const res = await POST(
        makeRequest({ poster: makePoster('image/jpeg', MAX_POSTER_SIZE_BYTES + 1) })
      )

      expect(res.status).toBe(200)
      expect(state.videoInsert?.thumbnail_url).toBeNull()
    })

    it('неподдерживаемый тип обложки отбрасывается', async () => {
      const res = await POST(makeRequest({ poster: makePoster('image/svg+xml') }))

      expect(res.status).toBe(200)
      expect(state.videoInsert?.thumbnail_url).toBeNull()
    })

    it('сбой загрузки обложки не ломает загрузку видео', async () => {
      state.posterUploadError = { message: 'storage is down' }

      const res = await POST(makeRequest({ poster: makePoster() }))
      expect(res.status).toBe(200)
      expect(state.videoInsert?.thumbnail_url).toBeNull()
    })

    it('при сбое вставки видео удаляются и файл, и обложка', async () => {
      state.videoInsertError = { message: 'insert failed' }

      const res = await POST(makeRequest({ poster: makePoster() }))
      expect(res.status).toBe(500)

      expect(state.removeCalls.some((path) => path.includes('/posters/'))).toBe(true)
      expect(state.removeCalls.some((path) => !path.includes('/posters/'))).toBe(true)
    })
  })
})

/**
 * Видео уходят в Cloudflare R2, когда заданы его переменные.
 *
 * Это главный смысл переезда: трафик просмотров больше не расходует квоту
 * Supabase. Проверяем и обратную сторону — что без ключей R2 маршрут
 * по-прежнему пишет в Supabase Storage (тесты выше).
 */
describe('POST /api/upload → R2', () => {
  const R2_KEYS = [
    'R2_ACCOUNT_ID',
    'R2_ACCESS_KEY_ID',
    'R2_SECRET_ACCESS_KEY',
    'R2_BUCKET',
    'R2_PUBLIC_BASE_URL',
  ] as const

  const fetchMock = vi.fn()

  function enableR2() {
    process.env.R2_ACCOUNT_ID = 'acc'
    process.env.R2_ACCESS_KEY_ID = 'key'
    process.env.R2_SECRET_ACCESS_KEY = 'secret'
    process.env.R2_BUCKET = 'shople-videos'
    process.env.R2_PUBLIC_BASE_URL = 'https://pub-test.r2.dev'
  }

  beforeEach(() => {
    vi.clearAllMocks()
    state.tables = {}
    state.uploadError = null
    state.videoInsertError = null
    state.productInsertError = null
    state.videoInsert = null
    state.videoProductInserts = []
    state.uploadPaths = []
    state.removeCalls = []
    state.posterUploadError = null
    state.user = { id: `u-${Math.random().toString(36).slice(2)}` }

    fetchMock.mockReset()
    fetchMock.mockResolvedValue({ ok: true, status: 200, text: async () => '' })
    vi.stubGlobal('fetch', fetchMock)
    enableR2()
  })

  afterEach(() => {
    for (const key of R2_KEYS) delete process.env[key]
    vi.unstubAllGlobals()
  })

  it('видео уходит в R2, а в базу пишется адрес R2', async () => {
    const res = await POST(makeRequest({ description: 'Ролик в R2' }))

    expect(res.status).toBe(200)

    const putCall = fetchMock.mock.calls.find(([, init]) => (init as RequestInit)?.method === 'PUT')
    expect(putCall).toBeTruthy()

    const [url, init] = putCall as [string, RequestInit]
    expect(url).toContain('acc.r2.cloudflarestorage.com/shople-videos/')
    expect((init.headers as Record<string, string>).Authorization).toContain('AWS4-HMAC-SHA256')

    expect(state.videoInsert?.hls_url).toMatch(/^https:\/\/pub-test\.r2\.dev\//)
    // В Supabase Storage видео не пишем — только обложку, и только если она есть
    expect(state.uploadPaths).toHaveLength(0)
  })

  it('ошибка R2 → 500 без внутренних деталей и без записи в базу', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, text: async () => 'SignatureDoesNotMatch' })

    const res = await POST(makeRequest())
    const body = await res.json()

    expect(res.status).toBe(500)
    expect(body.error).not.toContain('SignatureDoesNotMatch')
    expect(state.videoInsert).toBeNull()
  })

  it('сбой вставки в базу удаляет объект из R2', async () => {
    state.videoInsertError = { message: 'insert failed' }

    const res = await POST(makeRequest())

    expect(res.status).toBe(500)
    const deleteCall = fetchMock.mock.calls.find(
      ([, init]) => (init as RequestInit)?.method === 'DELETE'
    )
    expect(deleteCall).toBeTruthy()
    expect((deleteCall as [string])[0]).toContain('acc.r2.cloudflarestorage.com/shople-videos/')
  })
})
