import { describe, it, expect } from 'vitest'
import { createHash } from 'node:crypto'
import {
  canonicalQuery,
  canonicalUri,
  formatAmzDate,
  formatDateStamp,
  sha256Hex,
  signRequest,
  signRequestDebug,
  uriEncode,
} from './sigv4'

/**
 * Подпись SigV4 проверяем в двух местах:
 * - здесь: форматы, кодирование и структура канонического запроса;
 * - в `sigv4-oracle.test.ts`: сверка подписи с эталонной библиотекой aws4fetch
 *   на семи разных запросах (включая кириллицу в пути и query-параметры).
 * Сверка с библиотекой — основной тест корректности, здесь — детали.
 */
describe('сигнатура канонического запроса', () => {
  const date = new Date('2015-08-30T12:36:00Z')

  const base = {
    method: 'GET',
    url: 'https://iam.amazonaws.com/',
    headers: { 'content-type': 'application/x-www-form-urlencoded; charset=utf-8' },
    payloadHash: sha256Hex(''),
    region: 'us-east-1',
    service: 'iam',
    accessKeyId: 'AKIDEXAMPLE',
    secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY',
    date,
  }

  it('строит канонический запрос по формату AWS', () => {
    const debug = signRequestDebug({ ...base, payloadHashHeader: false })
    const lines = debug.canonicalRequest.split('\n')

    // Метод, путь, query, заголовки, пустая строка, список подписанных, хэш тела
    expect(lines[0]).toBe('GET')
    expect(lines[1]).toBe('/')
    expect(lines[2]).toBe('')
    expect(lines[3]).toBe('content-type:application/x-www-form-urlencoded; charset=utf-8')
    expect(lines[4]).toBe('host:iam.amazonaws.com')
    expect(lines[5]).toBe('x-amz-date:20150830T123600Z')
    expect(lines[6]).toBe('')
    expect(lines[7]).toBe('content-type;host;x-amz-date')
    expect(lines[8]).toBe(sha256Hex(''))
  })

  it('строка на подпись не заканчивается переводом строки', () => {
    const debug = signRequestDebug(base)

    expect(debug.stringToSign.endsWith('\n')).toBe(false)
    expect(debug.stringToSign.split('\n')).toHaveLength(4)
    expect(debug.stringToSign.startsWith('AWS4-HMAC-SHA256\n20150830T123600Z\n')).toBe(true)
    expect(debug.stringToSign).toContain('20150830/us-east-1/iam/aws4_request\n')
  })

  it('хэш канонического запроса совпадает со строкой на подпись', () => {
    const debug = signRequestDebug(base)

    expect(debug.stringToSign.split('\n')[3]).toBe(debug.canonicalRequestHash)
    expect(debug.canonicalRequestHash).toBe(sha256Hex(debug.canonicalRequest))
  })

  it('область подписи входит в Authorization', () => {
    const headers = signRequest(base)

    expect(headers.Authorization).toContain(
      'Credential=AKIDEXAMPLE/20150830/us-east-1/iam/aws4_request'
    )
  })

  it('двойное кодирование пути не происходит', () => {
    // `new URL()` уже кодирует пробел и кириллицу — повторное кодирование
    // превратило бы «%20» в «%2520» и сломало подпись
    const debug = signRequestDebug({
      ...base,
      method: 'PUT',
      url: 'https://acc.r2.cloudflarestorage.com/bucket/50 МБ.mp4',
      region: 'auto',
      service: 's3',
    })

    expect(debug.canonicalRequest).toContain('/bucket/50%20%D0%9C%D0%91.mp4')
    expect(debug.canonicalRequest).not.toContain('%2520')
  })

  it('подпись зависит от тела запроса', () => {
    const put = {
      method: 'PUT',
      url: 'https://acc.r2.cloudflarestorage.com/bucket/key.mp4',
      headers: { 'content-type': 'video/mp4' },
      region: 'auto',
      service: 's3',
      accessKeyId: 'AKIDEXAMPLE',
      secretAccessKey: 'secret',
      date,
    }

    expect(signRequest({ ...put, payloadHash: sha256Hex('') }).Authorization).not.toBe(
      signRequest({ ...put, payloadHash: sha256Hex('video') }).Authorization
    )
  })

  it('детерминирован при одинаковой дате', () => {
    const options = {
      method: 'PUT',
      url: 'https://acc.r2.cloudflarestorage.com/bucket/key.mp4',
      headers: {},
      payloadHash: sha256Hex('x'),
      region: 'auto',
      service: 's3',
      accessKeyId: 'AKIDEXAMPLE',
      secretAccessKey: 'secret',
      date,
    }

    expect(signRequest(options).Authorization).toBe(signRequest(options).Authorization)
  })

  it('ставит x-amz-date и content-sha256', () => {
    const headers = signRequest({
      method: 'PUT',
      url: 'https://acc.r2.cloudflarestorage.com/bucket/key.mp4',
      headers: {},
      payloadHash: sha256Hex('data'),
      region: 'auto',
      service: 's3',
      accessKeyId: 'AKIDEXAMPLE',
      secretAccessKey: 'secret',
      date,
    })

    expect(headers['x-amz-date']).toBe('20150830T123600Z')
    expect(headers['x-amz-content-sha256']).toBe(sha256Hex('data'))
    expect(headers.host).toBe('acc.r2.cloudflarestorage.com')
  })
})

describe('formatAmzDate / formatDateStamp', () => {
  it('форматирует по правилам AWS', () => {
    const date = new Date('2026-12-07T19:17:12.345Z')

    expect(formatAmzDate(date)).toBe('20261207T191712Z')
    expect(formatDateStamp(date)).toBe('20261207')
  })
})

describe('uriEncode', () => {
  it('не трогает безопасные символы', () => {
    expect(uriEncode('abcXYZ019-_.~')).toBe('abcXYZ019-_.~')
  })

  it('экранирует пробелы, кириллицу и спецсимволы', () => {
    expect(uriEncode('a b')).toBe('a%20b')
    expect(uriEncode('файл.mp4')).toBe('%D1%84%D0%B0%D0%B9%D0%BB.mp4')
    expect(uriEncode('a+b')).toBe('a%2Bb')
    expect(uriEncode('100%')).toBe('100%25')
  })

  it('слэш сохраняет только при encodeSlash = false', () => {
    expect(uriEncode('a/b')).toBe('a%2Fb')
    expect(uriEncode('a/b', false)).toBe('a/b')
  })
})

describe('canonicalUri', () => {
  it('корень остаётся слэшем', () => {
    expect(canonicalUri('/')).toBe('/')
    expect(canonicalUri('')).toBe('/')
  })

  it('кодирует сегменты, но сохраняет структуру пути', () => {
    expect(canonicalUri('/user id/50 МБ.mp4')).toBe('/user%20id/50%20%D0%9C%D0%91.mp4')
  })
})

describe('canonicalQuery', () => {
  it('сортирует параметры по имени и значению', () => {
    const params = new URLSearchParams('b=2&a=1&a=0')

    expect(canonicalQuery(params)).toBe('a=0&a=1&b=2')
  })

  it('кодирует значения', () => {
    expect(canonicalQuery(new URLSearchParams('prefix=a b/'))).toBe('prefix=a%20b%2F')
  })

  it('пустой список — пустая строка', () => {
    expect(canonicalQuery(new URLSearchParams(''))).toBe('')
  })
})

describe('sha256Hex', () => {
  it('считает хэш как node:crypto', () => {
    const value = 'shople'
    expect(sha256Hex(value)).toBe(createHash('sha256').update(value).digest('hex'))
  })
})
