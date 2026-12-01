import { describe, it, expect, vi, beforeEach } from 'vitest'

/**
 * POST /api/auth/register и /api/auth/reset
 *
 * Проверяем то, чего не было при прямом вызове Supabase из браузера:
 * серверную политику пароля, лимиты, CAPTCHA и одинаковый ответ на
 * существующий и несуществующий email.
 */

const state = vi.hoisted(() => ({
  signUpError: null as null | { message: string },
  signUpData: { session: null as unknown },
  signUpCalls: [] as Array<{ email: string; password: string }>,
  resetError: null as null | { message: string },
  resetCalls: [] as string[],
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
}))

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      signUp: async (input: { email: string; password: string }) => {
        state.signUpCalls.push(input)
        return { data: state.signUpData, error: state.signUpError }
      },
      resetPasswordForEmail: async (email: string) => {
        state.resetCalls.push(email)
        return { error: state.resetError }
      },
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ fn, args })
      return { error: null }
    },
  }),
}))

import { POST as register } from '../register/route'
import { POST as reset } from '../reset/route'
import { resetRateLimits } from '@/lib/rate-limit'
import { resetCaptchaWarning } from '@/lib/security/captcha'

function jsonRequest(route: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://localhost:3000/api/auth/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

const GOOD_PASSWORD = 'Kx9mtRq2Lp'

describe('POST /api/auth/register', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRateLimits()
    resetCaptchaWarning()
    state.signUpError = null
    state.signUpData = { session: null }
    state.signUpCalls = []
    state.rpcCalls = []
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    delete process.env.TURNSTILE_SECRET_KEY
  })

  it('создаёт аккаунт: 201 и запись в журнал', async () => {
    const res = await register(jsonRequest('register', { email: 'new@example.ru', password: GOOD_PASSWORD }))

    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({ ok: true, needsEmailConfirm: true })
    expect(state.signUpCalls[0].email).toBe('new@example.ru')
    expect(state.rpcCalls[0].args).toMatchObject({ p_event_type: 'register', p_success: true })
  })

  it('слабый пароль не уходит в Supabase', async () => {
    const res = await register(jsonRequest('register', { email: 'new@example.ru', password: '123456' }))
    const json = await res.json()

    expect(res.status).toBe(400)
    expect(json.field).toBe('password')
    expect(json.issues).toContain('too_short')
    expect(state.signUpCalls).toHaveLength(0)
  })

  it('пароль с частью email отклоняется', async () => {
    const res = await register(
      jsonRequest('register', { email: 'sergeev@example.ru', password: 'Sergeev2026!x' })
    )

    expect(res.status).toBe(400)
    expect((await res.json()).issues).toContain('contains_email')
  })

  it('HTML в email отклоняется', async () => {
    const res = await register(
      jsonRequest('register', { email: '<img src=x onerror=alert(1)>@b.ru', password: GOOD_PASSWORD })
    )

    expect(res.status).toBe(400)
    expect(state.signUpCalls).toHaveLength(0)
  })

  it('существующий email: тот же ответ, что при успехе (без утечки)', async () => {
    state.signUpError = { message: 'User already registered' }

    const res = await register(jsonRequest('register', { email: 'old@example.ru', password: GOOD_PASSWORD }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, needsEmailConfirm: true })
    expect(state.rpcCalls[0].args).toMatchObject({ p_reason: 'already_registered' })
  })

  it('лимит: четвёртая регистрация с одного IP — 429', async () => {
    const ip = { 'x-forwarded-for': '203.0.113.50' }

    for (let i = 0; i < 3; i++) {
      await register(jsonRequest('register', { email: `u${i}@example.ru`, password: GOOD_PASSWORD }, ip))
    }

    const res = await register(jsonRequest('register', { email: 'u9@example.ru', password: GOOD_PASSWORD }, ip))

    expect(res.status).toBe(429)
    expect(state.rpcCalls[state.rpcCalls.length - 1].args).toMatchObject({ p_reason: 'rate_limited' })
  })
})

describe('POST /api/auth/reset', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetRateLimits()
    resetCaptchaWarning()
    state.resetError = null
    state.resetCalls = []
    state.rpcCalls = []
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    delete process.env.TURNSTILE_SECRET_KEY
  })

  it('просит Supabase отправить письмо', async () => {
    const res = await reset(jsonRequest('reset', { email: 'user@example.ru' }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(state.resetCalls).toEqual(['user@example.ru'])
  })

  it('для несуществующего адреса ответ тот же', async () => {
    state.resetError = { message: 'User not found' }

    const res = await reset(jsonRequest('reset', { email: 'nobody@example.ru' }))

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true })
    expect(state.rpcCalls[0].args).toMatchObject({ p_success: false })
  })

  it('мусор вместо email — 400 без обращения к Supabase', async () => {
    const res = await reset(jsonRequest('reset', { email: 'не почта' }))

    expect(res.status).toBe(400)
    expect(state.resetCalls).toHaveLength(0)
  })
})
