import { r2Endpoint, r2PublicUrl, type R2Config } from './config'
import { sha256Hex, signRequest } from './sigv4'

/**
 * Загрузка и удаление объектов в Cloudflare R2 по S3-совместимому API.
 *
 * Подпись считаем сами (`sigv4.ts`): нужен один PUT и один DELETE, тянуть ради
 * этого AWS SDK не хочется. Корректность подписи закреплена тестом-эталоном
 * (`sigv4-oracle.test.ts`).
 */

const R2_REGION = 'auto'
const R2_SERVICE = 's3'
const REQUEST_TIMEOUT_MS = 60_000

/**
 * Файлы неизменяемы: имя содержит таймстамп, объект никогда не перезаписывается.
 * Год кэша на CDN — меньше запросов к бакету. В подпись этот заголовок не входит.
 */
const CACHE_CONTROL = 'public, max-age=31536000, immutable'

export interface UploadResult {
  url: string
  key: string
}

/** Загружает объект и возвращает публичный адрес. */
export async function uploadToR2(
  config: R2Config,
  key: string,
  body: Buffer,
  contentType: string
): Promise<UploadResult> {
  const payloadHash = sha256Hex(body)

  const headers = signRequest({
    method: 'PUT',
    url: r2Endpoint(config, key),
    headers: {
      'content-type': contentType,
      'cache-control': CACHE_CONTROL,
      // Имя объекта уникально: перезапись существующего — признак ошибки
      'if-none-match': '*',
    },
    payloadHash,
    region: R2_REGION,
    service: R2_SERVICE,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  })

  const response = await fetch(r2Endpoint(config, key), {
    method: 'PUT',
    headers,
    body: new Uint8Array(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  if (!response.ok) {
    const detail = await safeText(response)
    throw new R2Error(`R2 upload failed: ${response.status}`, response.status, detail)
  }

  return { url: r2PublicUrl(config, key), key }
}

/** Удаляет объект. 404 считаем успехом: файла нет — цель достигнута. */
export async function deleteFromR2(config: R2Config, key: string): Promise<void> {
  const headers = signRequest({
    method: 'DELETE',
    url: r2Endpoint(config, key),
    headers: {},
    payloadHash: sha256Hex(''),
    region: R2_REGION,
    service: R2_SERVICE,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  })

  const response = await fetch(r2Endpoint(config, key), {
    method: 'DELETE',
    headers,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  if (!response.ok && response.status !== 404) {
    const detail = await safeText(response)
    throw new R2Error(`R2 delete failed: ${response.status}`, response.status, detail)
  }
}

/** Проверка конфигурации: HEAD публичного URL после загрузки. */
export async function isR2ObjectReachable(config: R2Config, key: string): Promise<boolean> {
  try {
    const response = await fetch(r2PublicUrl(config, key), {
      method: 'HEAD',
      signal: AbortSignal.timeout(10_000),
    })
    return response.ok
  } catch {
    return false
  }
}

export class R2Error extends Error {
  readonly status: number
  readonly detail: string

  constructor(message: string, status: number, detail: string) {
    super(message)
    this.name = 'R2Error'
    this.status = status
    this.detail = detail
  }
}

/** Тело ошибки от R2 — короткое и обрезанное, в логи и клиенту идёт отдельно. */
async function safeText(response: Response): Promise<string> {
  try {
    const text = await response.text()
    return text.slice(0, 300)
  } catch {
    return ''
  }
}
