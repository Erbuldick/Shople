#!/usr/bin/env node
/**
 * Миграция видео из Supabase Storage в Cloudflare R2.
 *
 * Зачем: видео съели квоту кэшированного трафика Supabase, из-за чего проект
 * получил 402 на всех сервисах. Скрипт копирует объекты в R2 и обновляет
 * `videos.hls_url`, после чего Storage можно освободить.
 *
 * Запуск (нужны ключи, иначе скрипт не начнёт работу):
 *
 *   cd Shople
 *   SUPABASE_URL=... SUPABASE_SERVICE_KEY=... \
 *   R2_ACCOUNT_ID=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... \
 *   R2_BUCKET=shople-videos R2_PUBLIC_BASE_URL=https://pub-xxxx.r2.dev \
 *   node scripts/migrate-videos-to-r2.mjs --dry-run
 *
 * Флаги:
 *   --dry-run   ничего не менять, только показать план (по умолчанию включён)
 *   --apply     выполнить перенос и обновить записи
 *   --delete    после успешной загрузки в R2 удалить объект из Supabase Storage
 *
 * Сервисный ключ нужен, потому что скрипт читает все видео, а не только свои;
 * RLS его не ограничивает. Ключ живёт в переменной окружения и нигде не пишется.
 */

import { createHash, createHmac } from 'node:crypto'

const args = new Set(process.argv.slice(2))
const APPLY = args.has('--apply')
const DELETE_SOURCE = args.has('--delete')

const SUPABASE_URL = required('SUPABASE_URL')
const SERVICE_KEY = required('SUPABASE_SERVICE_KEY')

const R2 = {
  accountId: required('R2_ACCOUNT_ID'),
  accessKeyId: required('R2_ACCESS_KEY_ID'),
  secretAccessKey: required('R2_SECRET_ACCESS_KEY'),
  bucket: required('R2_BUCKET'),
  publicBaseUrl: required('R2_PUBLIC_BASE_URL').replace(/\/+$/, ''),
}

const STORAGE_MARKER = '/storage/v1/object/public/Videos/'
const VIDEO_BUCKET = 'Videos'

function required(name) {
  const value = process.env[name]
  if (!value) {
    console.error(`Не задана переменная ${name}`)
    process.exit(1)
  }
  return value.trim()
}

/* --- Подпись SigV4 (та же логика, что в src/lib/video-storage/sigv4.ts) --- */

function sha256Hex(data) {
  return createHash('sha256').update(data).digest('hex')
}

function hmac(key, data) {
  return createHmac('sha256', key).update(data).digest()
}

function encodeRfc3986(value) {
  let result = ''
  for (const char of value) {
    if (/[A-Za-z0-9\-_.~]/.test(char)) result += char
    else if (char === '/') result += '/'
    else {
      result += Array.from(new TextEncoder().encode(char))
        .map((byte) => '%' + byte.toString(16).toUpperCase().padStart(2, '0'))
        .join('')
    }
  }
  return result
}

function signRequest({ method, url, headers, payloadHash }) {
  const target = new URL(url)
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)

  const allHeaders = {
    ...headers,
    host: target.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  }

  const entries = Object.entries(allHeaders)
    .map(([key, value]) => [key.toLowerCase(), String(value).trim().replace(/\s+/g, ' ')])
    .filter(([key]) => key === 'host' || key === 'content-type' || key.startsWith('x-amz-'))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))

  const canonicalHeaders = entries.map(([key, value]) => `${key}:${value}\n`).join('')
  const signedHeaders = entries.map(([key]) => key).join(';')

  const canonicalRequest = [
    method,
    encodeRfc3986(decodeURIComponent(target.pathname)),
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n')

  const scope = `${dateStamp}/auto/s3/aws4_request`
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    scope,
    sha256Hex(canonicalRequest),
  ].join('\n')

  let key = hmac(`AWS4${R2.secretAccessKey}`, dateStamp)
  for (const part of ['auto', 's3', 'aws4_request']) key = hmac(key, part)

  const signature = createHmac('sha256', key).update(stringToSign).digest('hex')

  return {
    ...allHeaders,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${R2.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
}

/* --- Supabase --- */

async function supabase(path, init = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...init,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      ...(init.headers ?? {}),
    },
  })

  if (!response.ok) {
    throw new Error(`Supabase ${path} → ${response.status} ${await response.text()}`)
  }

  return response
}

async function listVideos() {
  const response = await supabase('/rest/v1/videos?select=id,title,hls_url&hls_url=not.is.null')
  return response.json()
}

function storageKeyFromUrl(url) {
  const index = url.indexOf(STORAGE_MARKER)
  if (index === -1) return null

  const raw = url.slice(index + STORAGE_MARKER.length).split('?')[0]
  return raw ? decodeURIComponent(raw) : null
}

async function downloadFromSupabase(key) {
  const response = await supabase(`/storage/v1/object/${VIDEO_BUCKET}/${key}`)
  return Buffer.from(await response.arrayBuffer())
}

async function deleteFromSupabase(key) {
  await supabase(`/storage/v1/object/${VIDEO_BUCKET}/${key}`, { method: 'DELETE' })
}

/* --- R2 --- */

function r2Url(key) {
  const safeKey = key.split('/').map((segment) => encodeURIComponent(segment)).join('/')
  return `https://${R2.accountId}.r2.cloudflarestorage.com/${R2.bucket}/${safeKey}`
}

function r2Public(key) {
  const safeKey = key.split('/').map((segment) => encodeURIComponent(segment)).join('/')
  return `${R2.publicBaseUrl}/${safeKey}`
}

async function uploadToR2(key, body, contentType) {
  const headers = signRequest({
    method: 'PUT',
    url: r2Url(key),
    headers: { 'content-type': contentType, 'if-none-match': '*' },
    payloadHash: sha256Hex(body),
  })

  const response = await fetch(r2Url(key), {
    method: 'PUT',
    headers,
    body: new Uint8Array(body),
  })

  if (!response.ok && response.status !== 412) {
    throw new Error(`R2 PUT ${key} → ${response.status} ${await response.text()}`)
  }
}

async function updateVideoUrl(id, url) {
  await supabase(`/rest/v1/videos?id=eq.${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify({ hls_url: url }),
  })
}

function guessContentType(key) {
  const extension = key.split('.').pop()?.toLowerCase()
  const map = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
    mkv: 'video/x-matroska',
    avi: 'video/x-msvideo',
  }
  return map[extension] ?? 'video/mp4'
}

/* --- Основной проход --- */

async function main() {
  console.log(APPLY ? 'Режим: ПЕРЕНОС' : 'Режим: пробный прогон (добавьте --apply)')

  const videos = await listVideos()
  let migrated = 0
  let skipped = 0
  let failed = 0

  for (const video of videos) {
    const key = storageKeyFromUrl(video.hls_url)

    if (!key) {
      // Уже в R2 или внешний URL
      skipped += 1
      continue
    }

    const publicUrl = r2Public(key)

    if (!APPLY) {
      console.log(`  [план] ${video.id} ${key} → ${publicUrl}`)
      migrated += 1
      continue
    }

    try {
      const body = await downloadFromSupabase(key)
      await uploadToR2(key, body, guessContentType(key))
      await updateVideoUrl(video.id, publicUrl)

      if (DELETE_SOURCE) await deleteFromSupabase(key)

      migrated += 1
      console.log(`  [ок] ${video.id} ${key} (${(body.length / 1024 / 1024).toFixed(1)} МБ)`)
    } catch (error) {
      failed += 1
      console.error(`  [ошибка] ${video.id} ${key}: ${error.message}`)
    }
  }

  console.log(`\nВсего видео: ${videos.length}; к переносу: ${migrated}; пропущено: ${skipped}; ошибок: ${failed}`)

  if (!APPLY) console.log('Ничего не изменено — это пробный прогон.')
}

await main()
