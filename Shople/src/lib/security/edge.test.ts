import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { checkRequestOrigin } from './edge'

/**
 * Проверка Origin. Тестируем чистую функцию: middleware — тонкая обёртка,
 * а вся логика решения здесь.
 */

function request(
  method: string,
  headers: Record<string, string> = {},
  url = 'http://localhost:3000/api/videos/1'
) {
  return new NextRequest(url, { method, headers })
}

describe('checkRequestOrigin', () => {
  beforeEach(() => {
    vi.unstubAllEnvs()
  })

  it('пропускает безопасные методы без Origin', () => {
    expect(checkRequestOrigin(request('GET')).ok).toBe(true)
    expect(checkRequestOrigin(request('HEAD')).ok).toBe(true)
    expect(checkRequestOrigin(request('OPTIONS')).ok).toBe(true)
  })

  it('пропускает мутирующий запрос со своим Origin', () => {
    const req = request('POST', { origin: 'http://localhost:3000' })
    expect(checkRequestOrigin(req).ok).toBe(true)
  })

  it('отклоняет чужой Origin', () => {
    const req = request('POST', { origin: 'https://evil.com' })
    expect(checkRequestOrigin(req)).toEqual({ ok: false, reason: 'bad_origin' })
  })

  it('отклоняет POST, PATCH, PUT и DELETE с чужим Origin', () => {
    for (const method of ['POST', 'PATCH', 'PUT', 'DELETE']) {
      const req = request(method, { origin: 'https://evil.com' })
      expect(checkRequestOrigin(req).ok, method).toBe(false)
    }
  })

  it('отклоняет межсайтовый запрос по Sec-Fetch-Site', () => {
    const req = request('POST', {
      origin: 'http://localhost:3000',
      'sec-fetch-site': 'cross-site',
    })

    expect(checkRequestOrigin(req)).toEqual({ ok: false, reason: 'cross_site' })
  })

  it('принимает same-origin и none по Sec-Fetch-Site', () => {
    for (const value of ['same-origin', 'same-site', 'none']) {
      const req = request('POST', {
        origin: 'http://localhost:3000',
        'sec-fetch-site': value,
      })
      expect(checkRequestOrigin(req).ok, value).toBe(true)
    }
  })

  it('запрос без Origin (curl, серверный вызов) пропускается', () => {
    expect(checkRequestOrigin(request('POST')).ok).toBe(true)
  })

  it('учитывает NEXT_PUBLIC_SITE_URL как разрешённый источник', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://shople.example')

    // req.url остаётся localhost, но site из env разрешён
    const allowed = request('POST', { origin: 'https://shople.example' })
    expect(checkRequestOrigin(allowed).ok).toBe(true)

    const other = request('POST', { origin: 'https://evil.example' })
    expect(checkRequestOrigin(other).ok).toBe(false)
  })

  it('учитывает RENDER_EXTERNAL_URL', () => {
    vi.stubEnv('RENDER_EXTERNAL_URL', 'https://shople.onrender.com')

    const allowed = request('POST', { origin: 'https://shople.onrender.com' })
    expect(checkRequestOrigin(allowed).ok).toBe(true)
  })

  it('некорректный env не ломает проверку', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'не-url')
    vi.stubEnv('RENDER_EXTERNAL_URL', '::::')

    const req = request('POST', { origin: 'http://localhost:3000' })
    expect(checkRequestOrigin(req).ok).toBe(true)
  })
})
