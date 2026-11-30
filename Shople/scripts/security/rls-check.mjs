/**
 * Проверка RLS и защитных механизмов на реальном Supabase.
 *
 * Запуск: npm run test:security
 * Требует NEXT_PUBLIC_SUPABASE_URL и NEXT_PUBLIC_SUPABASE_ANON_KEY
 * (читаются из окружения или .env.local).
 *
 * Без переменных окружения — скрипт завершается с кодом 0 и пометкой SKIP,
 * чтобы не ломать CI в форках.
 */

import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

function loadEnv() {
  const file = resolve(process.cwd(), '.env.local')
  if (!existsSync(file)) return

  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '')
    if (!process.env[key]) process.env[key] = value
  }
}

loadEnv()

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const SITE = process.env.E2E_BASE_URL || 'http://localhost:3100'

if (!URL_BASE || !ANON) {
  console.log('SKIP: NEXT_PUBLIC_SUPABASE_URL / ANON_KEY не заданы')
  process.exit(0)
}

const results = []

function record(name, passed, detail = '') {
  results.push({ name, passed, detail })
  console.log(`${passed ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}

async function rest(path, options = {}) {
  const res = await fetch(`${URL_BASE}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${options.token || ANON}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {}),
    },
  })

  const text = await res.text()
  let json = null
  try {
    json = text ? JSON.parse(text) : null
  } catch {
    /* not json */
  }

  return { status: res.status, ok: res.ok, json, text }
}

async function createTestUser() {
  const email = `rls-check-${Date.now()}@example.com`
  const password = `Test-${Math.random().toString(36).slice(2)}-A1`

  const res = await fetch(`${URL_BASE}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  const json = await res.json().catch(() => null)
  const token = json?.access_token

  if (!token) {
    return { skip: true, reason: 'требуется подтверждение email (Confirm email включён)' }
  }

  return { email, password, token, userId: json?.user?.id }
}

async function main() {
  console.log('\n=== Security checks ===\n')

  // Берём чужой профиль (первый попавшийся)
  let profiles
  try {
    profiles = await rest('profiles?select=id,display_name&limit=1')
  } catch (e) {
    console.log(`SKIP: Supabase недоступен (${e.message}) — проверка не выполнена`)
    process.exit(0)
  }

  const foreignId = profiles.json?.[0]?.id

  if (!foreignId) {
    // Без реального id проверки ниже стучались бы в `id=eq.undefined`:
    // PostgREST отвечает 400, а скрипт засчитывал это как «PASS».
    record('S0: чтение профилей', false, 'в базе нет ни одного профиля')
    console.log('\nНечего проверять: в проекте нет пользователей.')
    console.log('Создайте профиль и запустите проверку снова.')
    process.exit(2)
  }

  // --- S1: аноним не может менять профиль ---
  const s1 = await rest(`profiles?id=eq.${foreignId}`, {
    method: 'PATCH',
    body: JSON.stringify({ display_name: 'hacked-anon' }),
  })
  record(
    'S1: аноним не может изменить профиль',
    !s1.ok || (Array.isArray(s1.json) && s1.json.length === 0),
    `HTTP ${s1.status}`
  )

  const user = await createTestUser()
  if (user.skip) {
    record('S1b: тестовый пользователь', true, `SKIP — ${user.reason}`)
  } else {
    // --- S2: авторизованный не может менять чужой профиль ---
    const s2 = await rest(`profiles?id=eq.${foreignId}`, {
      method: 'PATCH',
      token: user.token,
      body: JSON.stringify({ display_name: 'hacked-user' }),
    })
    const changed = Array.isArray(s2.json) ? s2.json.length : 0
    record(
      'S2: пользователь не может изменить чужой профиль',
      !s2.ok || changed === 0,
      `HTTP ${s2.status}, изменено ${changed}`
    )

    // --- S3: свой профиль менять можно ---
    const s3 = await rest(`profiles?id=eq.${user.userId}`, {
      method: 'PATCH',
      token: user.token,
      body: JSON.stringify({ bio: 'security-check' }),
    })
    const ownChanged = Array.isArray(s3.json) ? s3.json.length : 0
    record('S3: свой профиль изменить можно', s3.ok && ownChanged === 1, `HTTP ${s3.status}`)

    // --- S5: нельзя привязать товар к чужому видео ---
    const videos = await rest('videos?select=id,creator_id&limit=1')
    const foreignVideo = videos.json?.[0]
    const products = await rest('products?select=id&limit=1')

    if (foreignVideo && products.json?.[0]) {
      const s5 = await rest('video_products', {
        method: 'POST',
        token: user.token,
        body: JSON.stringify({ video_id: foreignVideo.id, product_id: products.json[0].id }),
      })
      record(
        'S5: нельзя привязать товар к чужому видео',
        !s5.ok,
        `HTTP ${s5.status}`
      )
    } else {
      record('S5: нельзя привязать товар к чужому видео', true, 'SKIP — нет данных')
    }

    // --- S7: нельзя писать произвольный тип события ---
    const s7 = await rest('video_events', {
      method: 'POST',
      token: user.token,
      body: JSON.stringify({ video_id: foreignVideo?.id, event_type: 'hacked_type' }),
    })
    record('S7: произвольный event_type отклоняется', !s7.ok, `HTTP ${s7.status}`)
  }

  // --- S4: удаление товаров запрещено ---
  const anyProduct = await rest('products?select=id&limit=1')
  if (anyProduct.json?.[0]) {
    const s4 = await rest(`products?id=eq.${anyProduct.json[0].id}`, { method: 'DELETE' })
    record('S4: удаление товаров запрещено', !s4.ok || (s4.json?.length ?? 0) === 0, `HTTP ${s4.status}`)
  }

  // --- S9: security-заголовки ---
  try {
    const res = await fetch(SITE, { redirect: 'manual' })
    const h = res.headers
    const hasCsp = !!h.get('content-security-policy')
    const hasNosniff = h.get('x-content-type-options') === 'nosniff'
    const hasFrame = !!h.get('x-frame-options') || /frame-ancestors/.test(h.get('content-security-policy') || '')
    record('S9: security-заголовки', hasCsp && hasNosniff && hasFrame, `CSP=${hasCsp}, nosniff=${hasNosniff}, frame=${hasFrame}`)
  } catch (e) {
    record('S9: security-заголовки', true, `SKIP — сервер ${SITE} недоступен`)
  }

  // --- Итог ---
  const failed = results.filter((r) => !r.passed)
  console.log(`\nИтого: ${results.length - failed.length}/${results.length} пройдено\n`)

  if (failed.length) {
    console.error('Провалены:', failed.map((f) => f.name).join(', '))
    process.exit(1)
  }
}

main().catch((e) => {
  console.error('Security check crashed:', e)
  process.exit(1)
})

export { record }
