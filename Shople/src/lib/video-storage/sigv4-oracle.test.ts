import { describe, it, expect } from 'vitest'
import { AwsV4Signer } from 'aws4fetch'
import { signRequest, sha256Hex } from './sigv4'

/**
 * Проверка самописной подписи SigV4 независимой реализацией.
 *
 * `aws4fetch` — эталонная библиотека (её же рекомендует документация Cloudflare
 * для R2). Тест ставит свою подпись рядом с её подписью на одинаковых входных
 * данных: совпало на разных запросах — значит канонизация и цепочка ключей верны.
 * Библиотека стоит только в devDependencies, в проде её нет.
 *
 * Важная деталь: по умолчанию aws4fetch не подписывает `content-type` и для S3
 * подставляет `UNSIGNED-PAYLOAD`. Чтобы сравнение было корректным, эталон
 * запускается с `allHeaders: true` и с реальным хэшем тела в заголовке — то есть
 * ровно в том режиме, в котором работает наша реализация.
 */

const CREDENTIALS = {
  accessKeyId: 'AKIDEXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
}

const DATETIME = '20261207T191712Z'
const DATE = new Date('2026-12-07T19:17:12Z')

interface Case {
  name: string
  method: string
  url: string
  headers?: Record<string, string>
  body?: string
  region: string
  service: string
}

/** Подпись нашей реализацией. */
function mine(options: Case) {
  const headers = signRequest({
    method: options.method,
    url: options.url,
    headers: options.headers ?? {},
    payloadHash: sha256Hex(options.body ?? ''),
    region: options.region,
    service: options.service,
    accessKeyId: CREDENTIALS.accessKeyId,
    secretAccessKey: CREDENTIALS.secretAccessKey,
    date: DATE,
  })

  return parseAuthorization(headers.Authorization as string)
}

/** Подпись эталонной библиотекой в сопоставимом режиме. */
async function reference(options: Case) {
  const payloadHash = sha256Hex(options.body ?? '')

  const signer = new AwsV4Signer({
    method: options.method,
    url: options.url,
    headers: {
      ...(options.headers ?? {}),
      'X-Amz-Content-Sha256': payloadHash,
    },
    body: options.body ?? '',
    region: options.region,
    service: options.service,
    accessKeyId: CREDENTIALS.accessKeyId,
    secretAccessKey: CREDENTIALS.secretAccessKey,
    datetime: DATETIME,
    allHeaders: true,
  } as ConstructorParameters<typeof AwsV4Signer>[0])

  return parseAuthorization((await signer.sign()).headers.get('Authorization') as string)
}

function parseAuthorization(header: string): { signed: string; signature: string } {
  return {
    signed: /SignedHeaders=([^,]+)/.exec(header)?.[1] ?? '',
    signature: /Signature=([0-9a-f]+)/.exec(header)?.[1] ?? '',
  }
}

const CASES: Case[] = [
  {
    name: 'GET без тела',
    method: 'GET',
    url: 'https://iam.amazonaws.com/',
    headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' },
    region: 'us-east-1',
    service: 'iam',
  },
  {
    name: 'PUT видео в R2',
    method: 'PUT',
    url: 'https://acc.r2.cloudflarestorage.com/shople-videos/user-1/1700000000-clip.mp4',
    headers: { 'content-type': 'video/mp4' },
    body: 'binary-video-bytes',
    region: 'auto',
    service: 's3',
  },
  {
    name: 'DELETE объекта',
    method: 'DELETE',
    url: 'https://acc.r2.cloudflarestorage.com/shople-videos/user-1/clip.mp4',
    region: 'auto',
    service: 's3',
  },
  {
    name: 'кириллица и пробелы в ключе',
    method: 'PUT',
    url: 'https://acc.r2.cloudflarestorage.com/shople-videos/u/файл с пробелом.mp4',
    headers: { 'content-type': 'video/mp4' },
    body: 'x',
    region: 'auto',
    service: 's3',
  },
  {
    name: 'query-параметры',
    method: 'GET',
    url: 'https://acc.r2.cloudflarestorage.com/shople-videos?list-type=2&prefix=user-1/&max-keys=10',
    region: 'auto',
    service: 's3',
  },
  {
    // Значения заголовков по HTTP — ByteString, поэтому текст только ASCII:
    // пользовательский текст в заголовки не попадает (ключ уходит в путь).
    // Значения заголовков по HTTP — ByteString, поэтому в них только ASCII:
    // пользовательский текст в заголовки не попадает (кириллица — в пути).
    name: 'пользовательские метаданные x-amz-meta-*',
    method: 'PUT',
    url: 'https://acc.r2.cloudflarestorage.com/bucket/key.mp4',
    headers: { 'content-type': 'video/mp4', 'x-amz-meta-author': 'Ivan Petrov' },
    body: 'payload',
    region: 'auto',
    service: 's3',
  },
  {
    name: 'слэши в ключе не кодируются',
    method: 'PUT',
    url: 'https://acc.r2.cloudflarestorage.com/bucket/a/b/c/d.mp4',
    headers: { 'content-type': 'video/mp4' },
    body: 'x',
    region: 'auto',
    service: 's3',
  },
]

describe('SigV4 против aws4fetch', () => {
  for (const testCase of CASES) {
    it(`${testCase.name}: подпись и набор заголовков совпадают`, async () => {
      const [ourResult, referenceResult] = await Promise.all([
        Promise.resolve(mine(testCase)),
        reference(testCase),
      ])

      expect(ourResult.signature).toHaveLength(64)
      expect(ourResult.signed).toBe(referenceResult.signed)
      expect(ourResult.signature).toBe(referenceResult.signature)
    })
  }

  it('подпись меняется вместе с телом — как у эталона', async () => {
    const base: Case = {
      name: 'тело',
      method: 'PUT',
      url: 'https://acc.r2.cloudflarestorage.com/bucket/key.mp4',
      region: 'auto',
      service: 's3',
    }

    const oursA = mine({ ...base, body: 'first' })
    const oursB = mine({ ...base, body: 'second' })

    expect(oursA.signature).not.toBe(oursB.signature)
    expect(oursA.signature).toBe((await reference({ ...base, body: 'first' })).signature)
    expect(oursB.signature).toBe((await reference({ ...base, body: 'second' })).signature)
  })

  it('подписываем ровно host, content-type и x-amz-*', () => {
    // Список из AWS: host обязателен, content-type — если есть, x-amz-* — все.
    // Прочие заголовки (например, cache-control) в подпись не входят: так
    // делает и aws4fetch по умолчанию, и большинство S3-клиентов.
    const headers = signRequest({
      method: 'PUT',
      url: 'https://acc.r2.cloudflarestorage.com/bucket/key.mp4',
      headers: { 'content-type': 'video/mp4', 'cache-control': 'public, max-age=31536000' },
      payloadHash: sha256Hex('x'),
      region: 'auto',
      service: 's3',
      accessKeyId: CREDENTIALS.accessKeyId,
      secretAccessKey: CREDENTIALS.secretAccessKey,
      date: DATE,
    })

    expect(headers.Authorization).toContain(
      'SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date'
    )
    expect(headers.Authorization).not.toContain('cache-control')
  })
})
