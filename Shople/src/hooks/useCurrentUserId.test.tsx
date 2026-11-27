import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createBrowserClient: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: mocks.createBrowserClient,
  createClient: mocks.createBrowserClient,
}))

type HookModule = typeof import('./useCurrentUserId')

let mod: HookModule

beforeEach(async () => {
  // Модуль кеширует id на уровне модуля — для изоляции перезагружаем его
  vi.resetModules()
  mocks.createBrowserClient.mockReset()
  mod = await import('./useCurrentUserId')
  mod.resetCurrentUserCache()
})

describe('useCurrentUserId', () => {
  it('возвращает null для гостя и помечает загрузку завершённой', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock(null) })

    const { result } = renderHook(() => mod.useCurrentUserId())

    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.userId).toBeNull()
  })

  it('возвращает id авторизованного пользователя', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock({ id: 'u1' }) })

    const { result } = renderHook(() => mod.useCurrentUserId())

    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.userId).toBe('u1')
  })

  it('делает один запрос на несколько подписчиков хука (кеш модуля)', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock({ id: 'u1' }) })

    const { result } = renderHook(() => ({
      first: mod.useCurrentUserId(),
      second: mod.useCurrentUserId(),
    }))

    await waitFor(() => expect(result.current.first.ready).toBe(true))
    await waitFor(() => expect(result.current.second.ready).toBe(true))

    expect(result.current.first.userId).toBe('u1')
    expect(result.current.second.userId).toBe('u1')
    expect(mocks.createBrowserClient).toHaveBeenCalledTimes(1)
  })

  it('возвращает null, если Supabase не настроен', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    const { result } = renderHook(() => mod.useCurrentUserId())

    await waitFor(() => expect(result.current.ready).toBe(true))
    expect(result.current.userId).toBeNull()
  })

  it('после сброса кеша запрашивает пользователя заново', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock({ id: 'u1' }) })

    const first = renderHook(() => mod.useCurrentUserId())
    await waitFor(() => expect(first.result.current.userId).toBe('u1'))
    first.unmount()

    mod.resetCurrentUserCache()

    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock({ id: 'u2' }) })

    const second = renderHook(() => mod.useCurrentUserId())
    await waitFor(() => expect(second.result.current.userId).toBe('u2'))

    expect(mocks.createBrowserClient).toHaveBeenCalledTimes(2)
  })
})
