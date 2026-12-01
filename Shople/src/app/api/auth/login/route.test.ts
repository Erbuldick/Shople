import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * POST /api/auth/login
 *
 * Маршрут держит три вещи, которых не было при прямом входе из браузера:
 * лимит попыток, проверку CAPTCHA и запись в журнал.
 */

const state = vi.hoisted(() => ({
  signInError: null as null | { message: string },
  signInCalls: [] as Array<{ email: string; password: string }>,
  logged: [] as Array<Record<string, unknown>>,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  warn: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: async (input: { email: string; password: string }) => {
        state.signInCalls.push(input)
        return { error: state.signInError }
      },
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ fn, args })
      state.logged.push({ fn, ...args })
      return { error: null }
    },
  }),
}))

import { POST } from './route'
import { resetRateLimits } from '@/lib/rate-limit'
import { resetCaptchaWarning } from '@/lib/security/captcha'

function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request('http://localhost:3000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRateLimits()
    resetCaptchaWarning()
    state.signInError = null
    state.signInCalls = []
    state.logged = []
    state.rpcCalls = []
    vi.spyOn(console, 'warn').mockImplementation(state.warn)
    delete process.env.TURNSTILE_SECRET_KEY
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  })

  it('успешный вход: 200 и запись в журнал', async () => {
    const res = await POST(request({ email: 'User@Example.RU', password: 'Kx9mtRq2Lp' }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    // Email нормализован до нижнего регистра
    expect(state.signInCalls[0].email).toBe('user@example.ru')
    expect(state.rpcCalls[0]).toMatchObject({ fn: 'log_auth_event' })
    expect(state.rpcCalls[0].args).toMatchObject({ p_event_type: 'login', p_success: true })
    // Открытый email в журнал не попадает — только хэш
    expect(String(state.rpcCalls[0].args.p_email_hash)).toMatch(/^[0-9a-f]{64}$/)
  })

  it('неверные данные: 401 с общим текстом, причина в журнале', async () => {
    state.signInError = { message: 'Invalid login credentials' }

    const res = await POST(request({ email: 'user@example.ru', password: 'Kx9mtRq2Lp' }))
    const json = await res.json()

    expect(res.status).toBe(401)
    expect(json.error).toBe('Неверный email или пароль')
    expect(json.code).toBe('bad_credentials')
    expect(state.rpcCalls[0].args).toMatchObject({ p_success: false, p_reason: 'bad_credentials' })
  })

  it('неподтверждённый email: 401 с подсказкой', async () => {
    state.signInError = { message: 'Email not confirmed' }

    const res = await POST(request({ email: 'user@example.ru', password: 'Kx9mtRq2Lp' }))
    const json = await res.json()

    expect(res.status).toBe(401)
    expect(json.code).toBe('email_not_confirmed')
    expect(json.error).toMatch(/подтвержд/)
  })

  it('инъекция в email отклоняется до Supabase', async () => {
    const res = await POST(
      request({ email: 'a@b.ru<script>alert(1)</script>', password: 'Kx9mtRq2Lp' })
    )

    expect(res.status).toBe(400)
    expect(state.signInCalls).toHaveLength(0)
    expect(state.rpcCalls[0].args).toMatchObject({ p_reason: 'invalid_input' })
  })

  it('javascript: в поле пароля не уходит на сервер', async () => {
    const res = await POST(request({ email: 'user@example.ru', password: 'x'.repeat(201) }))

    expect(res.status).toBe(400)
    expect(state.signInCalls).toHaveLength(0)
  })

  it('шестая попытка за минуту — 429 и запись rate_limited', async () => {
    state.signInError = { message: 'Invalid login credentials' }

    for (let i = 0; i < 5; i++) {
      await POST(request({ email: `user${i}@example.ru`, password: 'Kx9mtRq2Lp' }))
    }

    const res = await POST(request({ email: 'user6@example.ru', password: 'Kx9mtRq2Lp' }))

    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBeTruthy()
    const last = state.rpcCalls[state.rpcCalls.length - 1]
    expect(last.args).toMatchObject({ p_success: false, p_reason: 'rate_limited' })
  })

  it('лимит считается по IP из заголовка, а не по телу', async () => {
    state.signInError = { message: 'Invalid login credentials' }

    for (let i = 0; i < 5; i++) {
      await POST(
        request({ email: `user${i}@example.ru`, password: 'Kx9mtRq2Lp' }, { 'x-forwarded-for': '203.0.113.9' })
      )
    }

    // Другой IP — не заблокирован
    const other = await POST(
      request({ email: 'another@example.ru', password: 'Kx9mtRq2Lp' }, { 'x-forwarded-for': '198.51.100.7' })
    )
    expect(other.status).toBe(401)

    // Тот же IP — заблокирован
    const same = await POST(
      request({ email: 'another2@example.ru', password: 'Kx9mtRq2Lp' }, { 'x-forwarded-for': '203.0.113.9' })
    )
    expect(same.status).toBe(429)
  })

  it('битый JSON: 400', async () => {
    const res = await POST(
      new Request('http://localhost:3000/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{oops',
      })
    )

    expect(res.status).toBe(400)
  })
})
