import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createQueryMock, createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createBrowserClient: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: mocks.createBrowserClient,
  createClient: mocks.createBrowserClient,
}))

import { followAuthor, unfollowAuthor, isFollowing } from './follows'

describe('followAuthor', () => {
  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
  })

  it('бросает ошибку без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(followAuthor('author-1')).rejects.toThrow('Supabase not configured')
  })

  it('бросает ошибку для гостя', async () => {
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(followAuthor('author-1')).rejects.toThrow('Not authenticated')
  })

  it('запрещает подписку на самого себя', async () => {
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(),
      auth: createAuthMock({ id: 'author-1' }),
    })

    await expect(followAuthor('author-1')).rejects.toThrow('Cannot follow yourself')
  })

  it('подписывается и возвращает количество подписчиков', async () => {
    const mutation = createQueryMock({ data: null, error: null })
    const counter = createQueryMock({ data: null, error: null, count: 12 })
    const from = vi.fn().mockReturnValueOnce(mutation).mockReturnValueOnce(counter)

    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    const result = await followAuthor('author-1')

    expect(mutation.insert).toHaveBeenCalledWith({
      follower_id: 'u1',
      following_id: 'author-1',
    })
    expect(counter.eq).toHaveBeenCalledWith('following_id', 'author-1')
    expect(result).toEqual({ following: true, followers: 12 })
  })

  it('не считает ошибкой дубликат подписки (23505)', async () => {
    const mutation = createQueryMock({
      data: null,
      error: { message: 'duplicate key', code: '23505' },
    })
    const counter = createQueryMock({ data: null, error: null, count: 5 })
    const from = vi.fn().mockReturnValueOnce(mutation).mockReturnValueOnce(counter)

    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(followAuthor('author-1')).resolves.toEqual({
      following: true,
      followers: 5,
    })
  })

  it('пробрасывает прочие ошибки вставки', async () => {
    const mutation = createQueryMock({
      data: null,
      error: { message: 'rls', code: '42501' },
    })
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(() => mutation),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(followAuthor('author-1')).rejects.toThrow('rls')
  })

  it('возвращает 0, если count недоступен', async () => {
    const mutation = createQueryMock({ data: null, error: null })
    const counter = createQueryMock({ data: null, error: null, count: null })
    const from = vi.fn().mockReturnValueOnce(mutation).mockReturnValueOnce(counter)

    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(followAuthor('author-1')).resolves.toEqual({
      following: true,
      followers: 0,
    })
  })
})

describe('unfollowAuthor', () => {
  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
  })

  it('бросает ошибку без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(unfollowAuthor('author-1')).rejects.toThrow('Supabase not configured')
  })

  it('бросает ошибку для гостя', async () => {
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(unfollowAuthor('author-1')).rejects.toThrow('Not authenticated')
  })

  it('отписывается и возвращает новое количество подписчиков', async () => {
    const mutation = createQueryMock({ data: null, error: null })
    const counter = createQueryMock({ data: null, error: null, count: 3 })
    const from = vi.fn().mockReturnValueOnce(mutation).mockReturnValueOnce(counter)

    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    const result = await unfollowAuthor('author-1')

    expect(mutation.delete).toHaveBeenCalled()
    expect(mutation.eq).toHaveBeenCalledWith('follower_id', 'u1')
    expect(mutation.eq).toHaveBeenCalledWith('following_id', 'author-1')
    expect(result).toEqual({ following: false, followers: 3 })
  })

  it('пробрасывает ошибку удаления', async () => {
    const mutation = createQueryMock({ data: null, error: { message: 'denied' } })
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(() => mutation),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(unfollowAuthor('author-1')).rejects.toThrow('denied')
  })
})

describe('isFollowing', () => {
  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
  })

  it('возвращает false без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(isFollowing('author-1')).resolves.toBe(false)
  })

  it('возвращает false для гостя', async () => {
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(isFollowing('author-1')).resolves.toBe(false)
  })

  it('возвращает true, если подписка найдена', async () => {
    const builder = createQueryMock({ data: { follower_id: 'u1' }, error: null })
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(isFollowing('author-1')).resolves.toBe(true)
    expect(builder.eq).toHaveBeenCalledWith('follower_id', 'u1')
    expect(builder.eq).toHaveBeenCalledWith('following_id', 'author-1')
  })

  it('возвращает false, если подписки нет', async () => {
    const builder = createQueryMock({ data: null, error: null })
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(isFollowing('author-1')).resolves.toBe(false)
  })
})
