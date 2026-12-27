import { createHash, createHmac } from 'node:crypto'

/**
 * Подпись запросов AWS SigV4 (S3 API) без внешних зависимостей.
 *
 * Нужна ровно для одного: PUT/GET/DELETE в Cloudflare R2 по S3-совместимому API.
 * R2 принимает подпись в режиме `region = auto`, `service = s3`.
 * Держим модуль чистым (никакого fetch и env): так его проверяет тест на
 * официальном векторе AWS, а не «на глазок».
 */

export interface SignOptions {
  method: string
  /** Полный URL запроса, включая query. */
  url: string
  headers: Record<string, string>
  /** SHA-256 тела в hex; для пустого тела — хэш пустой строки. */
  payloadHash: string
  region: string
  service: string
  accessKeyId: string
  secretAccessKey: string
  /** Момент подписи. Опционально, чтобы тест был детерминированным. */
  date?: Date
  /**
   * Добавлять заголовок `x-amz-content-sha256`. S3/R2 его требует, а на
   * официальном векторе AWS (служба iam) его нет — поэтому переключаемо.
   */
  payloadHashHeader?: boolean
}

const EMPTY_PAYLOAD_HASH = createHash('sha256').update('').digest('hex')

export function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex')
}

/** `20261207T191712Z` — формат amz-date. */
export function formatAmzDate(date: Date): string {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, '')
}

/** `20261207` — короткая дата для области подписи. */
export function formatDateStamp(date: Date): string {
  return formatAmzDate(date).slice(0, 8)
}

/**
 * Кодирование компонента URI по правилам SigV4 (RFC 3986):
 * не экранируются только `A-Za-z0-9-_.~`, слэш сохраняется в пути.
 */
export function uriEncode(value: string, encodeSlash = true): string {
  let result = ''

  for (const char of value) {
    if (/[A-Za-z0-9\-_.~]/.test(char)) {
      result += char
    } else if (char === '/') {
      result += encodeSlash ? '%2F' : '/'
    } else {
      result += Array.from(new TextEncoder().encode(char))
        .map((byte) => '%' + byte.toString(16).toUpperCase().padStart(2, '0'))
        .join('')
    }
  }

  return result
}

/** Канонический путь: каждый сегмент кодируется, лишние слэши не появляются. */
export function canonicalUri(pathname: string): string {
  if (!pathname || pathname === '/') return '/'

  return pathname
    .split('/')
    .map((segment) => uriEncode(segment))
    .join('/')
}

/**
 * Путь из `new URL(...)` приходит уже процентно-закодированным («%20», «%D1%84»).
 * Если закодировать его повторно, пробел превратится в «%2520» и подпись
 * разойдётся с сервером — поэтому сначала декодируем.
 */
export function decodePathname(pathname: string): string {
  try {
    return decodeURIComponent(pathname)
  } catch {
    // Битая последовательность («%zz») — подписываем как есть
    return pathname
  }
}

/** Канонический query: отсортированные `key=value` с кодированием. */
export function canonicalQuery(searchParams: URLSearchParams): string {
  return Array.from(searchParams.entries())
    .map(([key, value]) => [uriEncode(key), uriEncode(value)] as const)
    .sort(([aKey, aValue], [bKey, bValue]) =>
      aKey === bKey ? (aValue < bValue ? -1 : 1) : aKey < bKey ? -1 : 1
    )
    .map(([key, value]) => `${key}=${value}`)
    .join('&')
}

/** Заголовки, участвующие в подписи: только `host` и `x-amz-*` (плюс явные). */
export function signedHeaders(headers: Record<string, string>): {
  canonical: string
  signed: string
} {
  const entries = Object.entries(headers)
    .map(([key, value]) => [key.toLowerCase(), value.trim().replace(/\s+/g, ' ')] as const)
    .filter(([key]) => key === 'host' || key.startsWith('x-amz-') || key === 'content-type')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

  return {
    canonical: entries.map(([key, value]) => `${key}:${value}\n`).join(''),
    signed: entries.map(([key]) => key).join(';'),
  }
}

/** Промежуточные значения подписи — для отладки и проверки по векторам AWS. */
export interface SigningDebug {
  amzDate: string
  canonicalRequest: string
  canonicalRequestHash: string
  stringToSign: string
  signature: string
  headers: Record<string, string>
}

/** Считает подпись и возвращает все промежуточные значения. */
export function signRequestDebug(options: SignOptions): SigningDebug {
  const date = options.date ?? new Date()
  const amzDate = formatAmzDate(date)
  const dateStamp = formatDateStamp(date)

  const url = new URL(options.url)
  const headers: Record<string, string> = {
    ...options.headers,
    host: url.host,
    ...(options.payloadHashHeader === false ? {} : { 'x-amz-content-sha256': options.payloadHash }),
    'x-amz-date': amzDate,
  }

  const { canonical, signed } = signedHeaders(headers)

  const canonicalRequest = [
    options.method.toUpperCase(),
    canonicalUri(decodePathname(url.pathname)),
    canonicalQuery(url.searchParams),
    canonical,
    signed,
    options.payloadHash,
  ].join('\n')

  const canonicalRequestHash = sha256Hex(canonicalRequest)
  const scope = `${dateStamp}/${options.region}/${options.service}/aws4_request`

  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, canonicalRequestHash].join('\n')

  let signingKey = createHmac('sha256', `AWS4${options.secretAccessKey}`)
    .update(dateStamp)
    .digest()

  for (const part of [options.region, options.service, 'aws4_request']) {
    signingKey = createHmac('sha256', signingKey).update(part).digest()
  }

  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex')

  return {
    amzDate,
    canonicalRequest,
    canonicalRequestHash,
    stringToSign,
    signature,
    headers,
  }
}

/** Итоговые заголовки запроса с `Authorization` и `x-amz-content-sha256`. */
export function signRequest(options: SignOptions): Record<string, string> {
  const debug = signRequestDebug(options)
  const { signed } = signedHeaders(debug.headers)
  const scope = `${formatDateStamp(options.date ?? new Date())}/${options.region}/${options.service}/aws4_request`

  return {
    ...debug.headers,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${options.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signed}, Signature=${debug.signature}`,
  }
}

export { EMPTY_PAYLOAD_HASH }
