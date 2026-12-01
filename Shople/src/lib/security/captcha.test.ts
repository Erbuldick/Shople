import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => ({ fetch: vi.fn(), warn: vi.fn() }))

import { isCaptchaEnabled, resetCaptchaWarning, verifyCaptcha } from './captcha'

/** Подставляет секрет и site key на время теста. */
function withKeys(secret: string | undefined, siteKey: string | undefined) {
  if (secret === undefined) delete process.env.TURNSTILE_SECRET_KEY
  else process.env.TURNSTILE_SECRET_KEY = secret

  if (siteKey === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = siteKey
}

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

describe('verifyCaptcha', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetCaptchaWarning()
    vi.stubGlobal('fetch', mocks.fetch)
    vi.spyOn(console, 'warn').mockImplementation(mocks.warn)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    withKeys(undefined, undefined)
  })

  it('без секрета пропускает и предупреждает один раз', async () => {
    withKeys(undefined, 'site')

    await expect(verifyCaptcha('token')).resolves.toEqual({ ok: true })
    await expect(verifyCaptcha('token')).resolves.toEqual({ ok: true })

    expect(mocks.fetch).not.toHaveBeenCalled()
    expect(mocks.warn).toHaveBeenCalledTimes(1)
  })

  it('при включённой капче требует токен', async () => {
    withKeys('secret', 'site')

    await expect(verifyCaptcha(null)).resolves.toMatchObject({ ok: false, reason: 'missing_token' })
    await expect(verifyCaptcha('')).resolves.toMatchObject({ ok: false })
    expect(mocks.fetch).not.toHaveBeenCalled()
  })

  it('принимает успешную проверку Cloudflare', async () => {
    withKeys('secret', 'site')
    mocks.fetch.mockResolvedValue(jsonResponse({ success: true }))

    await expect(verifyCaptcha('token123')).resolves.toEqual({ ok: true })

    const [url, init] = mocks.fetch.mock.calls[0] as [string, RequestInit]
    expect(url).toContain('siteverify')
    const body = String(init.body)
    expect(body).toContain('secret=secret')
    expect(body).toContain('response=token123')
  })

  it('передаёт IP, если он известен', async () => {
    withKeys('secret', 'site')
    mocks.fetch.mockResolvedValue(jsonResponse({ success: true }))

    await verifyCaptcha('token', '203.0.113.5')

    expect(String((mocks.fetch.mock.calls[0] as [string, RequestInit])[1].body)).toContain(
      'remoteip=203.0.113.5'
    )
  })

  it('отказ Cloudflare возвращает причину', async () => {
    withKeys('secret', 'site')
    mocks.fetch.mockResolvedValue(jsonResponse({ success: false, 'error-codes': ['invalid-input-response'] }))

    await expect(verifyCaptcha('token')).resolves.toEqual({
      ok: false,
      reason: 'invalid-input-response',
    })
  })

  it('HTTP-ошибка Cloudflare — отказ, а не пропуск', async () => {
    withKeys('secret', 'site')
    mocks.fetch.mockResolvedValue(jsonResponse({}, 500))

    await expect(verifyCaptcha('token')).resolves.toEqual({ ok: false, reason: 'http_500' })
  })

  it('сетевой сбой — отказ (нельзя обойти капчу обрывом связи)', async () => {
    withKeys('secret', 'site')
    mocks.fetch.mockRejectedValue(new Error('boom'))

    await expect(verifyCaptcha('token')).resolves.toMatchObject({ ok: false })
  })
})

describe('isCaptchaEnabled', () => {
  afterEach(() => withKeys(undefined, undefined))

  it('включена только при обоих ключах', () => {
    withKeys(undefined, undefined)
    expect(isCaptchaEnabled()).toBe(false)

    withKeys('secret', undefined)
    expect(isCaptchaEnabled()).toBe(false)

    withKeys(undefined, 'site')
    expect(isCaptchaEnabled()).toBe(false)

    withKeys('secret', 'site')
    expect(isCaptchaEnabled()).toBe(true)
  })
})
