import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { buildCsp, generateNonce, STATIC_SECURITY_HEADERS } from './csp'

describe('generateNonce', () => {
  it('возвращает base64 из 16 байт', () => {
    const nonce = generateNonce()

    expect(nonce).toMatch(/^[A-Za-z0-9+/]+=*$/)
    // 16 байт в base64 — 24 символа с выравниванием
    expect(Buffer.from(nonce, 'base64')).toHaveLength(16)
  })

  it('не повторяется между вызовами', () => {
    const nonces = new Set(Array.from({ length: 50 }, () => generateNonce()))
    expect(nonces.size).toBe(50)
  })
})

describe('buildCsp', () => {
  it('подставляет nonce и запрещает inline-скрипты', () => {
    const csp = buildCsp({ nonce: 'abc123', devExtras: false })

    expect(csp).toContain("'nonce-abc123'")
    expect(csp).toContain("'strict-dynamic'")
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'")

    const scriptSrc = csp.split('; ').find((part) => part.startsWith('script-src'))
    expect(scriptSrc).not.toContain("'unsafe-inline'")
  })

  it('разрешает unsafe-eval только в dev', () => {
    expect(buildCsp({ nonce: 'n', devExtras: true })).toContain("'unsafe-eval'")
    expect(buildCsp({ nonce: 'n', devExtras: false })).not.toContain("'unsafe-eval'")
  })

  it('закрывает опасные директивы', () => {
    const csp = buildCsp({ nonce: 'n', devExtras: false })

    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("base-uri 'self'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("form-action 'self'")
  })

  it('разрешает connect и frame для Supabase и Turnstile', () => {
    const csp = buildCsp({ nonce: 'n', devExtras: false })

    expect(csp).toContain('https://*.supabase.co')
    expect(csp).toContain('wss://*.supabase.co')
    expect(csp).toContain('https://challenges.cloudflare.com')
  })

  it('в dev добавляет локальные сокеты', () => {
    const dev = buildCsp({ nonce: 'n', devExtras: true })
    const prod = buildCsp({ nonce: 'n', devExtras: false })

    expect(dev).toContain('ws://localhost:*')
    expect(prod).not.toContain('ws://localhost:*')
  })

  it('каждая директива отделена точкой с запятой', () => {
    const csp = buildCsp({ nonce: 'n', devExtras: false })
    const directives = csp.split('; ')

    expect(directives.length).toBeGreaterThan(10)
    expect(directives.every((part) => part.includes(' '))).toBe(true)
  })
})

describe('STATIC_SECURITY_HEADERS', () => {
  const original = process.env.NODE_ENV

  afterEach(() => {
    vi.stubEnv('NODE_ENV', original as string)
    vi.unstubAllEnvs()
  })

  it('содержит базовые заголовки', () => {
    const keys = STATIC_SECURITY_HEADERS.map((header) => header.key)

    expect(keys).toContain('X-Content-Type-Options')
    expect(keys).toContain('X-Frame-Options')
    expect(keys).toContain('Referrer-Policy')
    expect(keys).toContain('Permissions-Policy')
  })

  it('не дублирует CSP — она ставится в middleware', () => {
    const keys = STATIC_SECURITY_HEADERS.map((header) => header.key)
    expect(keys).not.toContain('Content-Security-Policy')
  })

  it('ограничивает доступ к камере и микрофону', () => {
    const policy = STATIC_SECURITY_HEADERS.find((h) => h.key === 'Permissions-Policy')
    expect(policy?.value).toContain('camera=()')
    expect(policy?.value).toContain('microphone=()')
  })
})
