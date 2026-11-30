import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createBrowserClient: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: mocks.createBrowserClient,
}))

type Module = typeof import('./client-session')

let mod: Module

beforeEach(async () => {
  vi.resetModules()
  mocks.createBrowserClient.mockReset()
  mod = await import('./client-session')
  mod.resetClientUserIdCache()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('loadClientUserId', () => {
  it('запрашивает пользователя один раз и кеширует результат', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock({ id: 'u1' }) })

    await expect(mod.loadClientUserId()).resolves.toBe('u1')
    await expect(mod.loadClientUserId()).resolves.toBe('u1')

    expect(mocks.createBrowserClient).toHaveBeenCalledTimes(1)
  })

  it('возвращает null для гостя', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock(null) })

    await expect(mod.loadClientUserId()).resolves.toBeNull()
    expect(mod.isClientUserIdCached()).toBe(true)
  })

  it('возвращает null, если Supabase не настроен', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(mod.loadClientUserId()).resolves.toBeNull()
  })
})

describe('requireUser', () => {
  it('пропускает авторизованного пользователя', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock({ id: 'u1' }) })
    const hrefSetter = vi.fn()
    vi.stubGlobal('window', {
      location: { pathname: '/feed', search: '', set href(value: string) { hrefSetter(value) } },
    })

    await expect(mod.requireUser()).resolves.toBe(true)
    expect(hrefSetter).not.toHaveBeenCalled()
  })

  it('перенаправляет гостя на вход с возвратом на текущую страницу', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock(null) })
    let redirected = ''
    vi.stubGlobal('window', {
      location: {
        pathname: '/video/1',
        search: '?from=feed',
        set href(value: string) {
          redirected = value
        },
      },
    })

    await expect(mod.requireUser()).resolves.toBe(false)
    expect(redirected).toBe('/login?redirect=%2Fvideo%2F1%3Ffrom%3Dfeed')
  })

  it('уважает явный путь возврата', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock(null) })
    let redirected = ''
    vi.stubGlobal('window', {
      location: {
        pathname: '/feed',
        search: '',
        set href(value: string) {
          redirected = value
        },
      },
    })

    await mod.requireUser('/profile')

    expect(redirected).toBe('/login?redirect=%2Fprofile')
  })
})

describe('loginUrl', () => {
  it('кодирует путь', () => {
    vi.stubGlobal('window', { location: { pathname: '/video/1', search: '' } })
    expect(mod.loginUrl()).toBe('/login?redirect=%2Fvideo%2F1')
    expect(mod.loginUrl('/x')).toBe('/login?redirect=%2Fx')
  })
})
