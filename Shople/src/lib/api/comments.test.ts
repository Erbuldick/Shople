import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { createQueryMock, createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createBrowserClient: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: mocks.createBrowserClient,
  createClient: mocks.createBrowserClient,
}))

import {
  fetchComments,
  postComment,
  deleteComment,
  getUserProfile,
} from './comments'

const profileRow = { display_name: 'Аня', avatar_url: 'https://cdn/a.png' }

const commentRow = {
  id: 'c1',
  video_id: 'v1',
  user_id: 'u1',
  text: 'Привет',
  created_at: '2026-01-01T10:00:00Z',
  profiles: profileRow,
}

const expectedProfile = {
  id: 'u1',
  display_name: 'Аня',
  avatar_url: 'https://cdn/a.png',
  bio: null,
  created_at: '',
  updated_at: '',
}

describe('fetchComments', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('возвращает пустой массив, если клиент не создан', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(fetchComments('v1')).resolves.toEqual([])
  })

  it('маппит профиль автора комментария', async () => {
    const builder = createQueryMock({ data: [commentRow], error: null })
    mocks.createBrowserClient.mockReturnValue({ from: vi.fn(() => builder) })

    const result = await fetchComments('v1')

    expect(builder.eq).toHaveBeenCalledWith('video_id', 'v1')
    expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: true })
    expect(builder.limit).toHaveBeenCalledWith(100)
    expect(result).toEqual([
      {
        id: 'c1',
        video_id: 'v1',
        user_id: 'u1',
        text: 'Привет',
        created_at: '2026-01-01T10:00:00Z',
        profiles: expectedProfile,
      },
    ])
  })

  it('оставляет profiles пустым, если связи нет', async () => {
    const builder = createQueryMock({
      data: [{ ...commentRow, profiles: null }],
      error: null,
    })
    mocks.createBrowserClient.mockReturnValue({ from: vi.fn(() => builder) })

    const [comment] = await fetchComments('v1')

    expect(comment.profiles).toBeUndefined()
  })

  it('возвращает пустой массив при ошибке запроса', async () => {
    const builder = createQueryMock({ data: null, error: { message: 'boom' } })
    mocks.createBrowserClient.mockReturnValue({ from: vi.fn(() => builder) })

    await expect(fetchComments('v1')).resolves.toEqual([])
    expect(consoleError).toHaveBeenCalled()
  })
})

describe('postComment', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('возвращает null без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(postComment('v1', 'текст')).resolves.toBeNull()
  })

  it('не отправляет пустой комментарий', async () => {
    const from = vi.fn()
    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(postComment('v1', '   ')).resolves.toBeNull()
    expect(from).not.toHaveBeenCalled()
  })

  it('не отправляет комментарий длиннее 2000 символов', async () => {
    const from = vi.fn()
    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(postComment('v1', 'a'.repeat(2001))).resolves.toBeNull()
    expect(from).not.toHaveBeenCalled()
  })

  it('возвращает null для гостя', async () => {
    const from = vi.fn()
    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock(null),
    })

    await expect(postComment('v1', 'текст')).resolves.toBeNull()
    expect(from).not.toHaveBeenCalled()
  })

  it('отправляет обрезанный текст и возвращает созданный комментарий', async () => {
    const builder = createQueryMock({ data: commentRow, error: null })
    const from = vi.fn(() => builder)
    mocks.createBrowserClient.mockReturnValue({
      from,
      auth: createAuthMock({ id: 'u1' }),
    })

    const result = await postComment('v1', '  Привет  ')

    expect(from).toHaveBeenCalledWith('comments')
    expect(builder.insert).toHaveBeenCalledWith({
      video_id: 'v1',
      user_id: 'u1',
      text: 'Привет',
    })
    expect(result).toEqual({
      id: 'c1',
      video_id: 'v1',
      user_id: 'u1',
      text: 'Привет',
      created_at: '2026-01-01T10:00:00Z',
      profiles: expectedProfile,
    })
  })

  it('поддерживает ответ, где profiles пришёл массивом', async () => {
    const builder = createQueryMock({
      data: { ...commentRow, profiles: [profileRow] },
      error: null,
    })
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    const result = await postComment('v1', 'Привет')

    expect(result?.profiles?.display_name).toBe('Аня')
  })

  it('возвращает null при ошибке вставки', async () => {
    const builder = createQueryMock({ data: null, error: { message: 'rls' } })
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(() => builder),
      auth: createAuthMock({ id: 'u1' }),
    })

    await expect(postComment('v1', 'Привет')).resolves.toBeNull()
    expect(consoleError).toHaveBeenCalled()
  })
})

describe('deleteComment', () => {
  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
  })

  it('возвращает false без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(deleteComment('c1')).resolves.toBe(false)
  })

  it('возвращает true после успешного удаления', async () => {
    const builder = createQueryMock({ data: [{ id: 'c1' }], error: null })
    mocks.createBrowserClient.mockReturnValue({ from: vi.fn(() => builder) })

    await expect(deleteComment('c1')).resolves.toBe(true)
    expect(builder.delete).toHaveBeenCalled()
    expect(builder.eq).toHaveBeenCalledWith('id', 'c1')
    // select нужен, чтобы отличить удаление от «RLS не дал ничего удалить»
    expect(builder.select).toHaveBeenCalledWith('id')
  })

  it('возвращает false, если RLS не удалил ни одной строки', async () => {
    const builder = createQueryMock({ data: [], error: null })
    mocks.createBrowserClient.mockReturnValue({ from: vi.fn(() => builder) })

    await expect(deleteComment('c1')).resolves.toBe(false)
  })

  it('возвращает false при ошибке', async () => {
    const builder = createQueryMock({ data: null, error: { message: 'denied' } })
    mocks.createBrowserClient.mockReturnValue({ from: vi.fn(() => builder) })

    await expect(deleteComment('c1')).resolves.toBe(false)
  })
})

describe('getUserProfile', () => {
  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
  })

  it('возвращает null без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(getUserProfile()).resolves.toBeNull()
  })

  it('возвращает null без пользователя', async () => {
    mocks.createBrowserClient.mockReturnValue({ auth: createAuthMock(null) })

    await expect(getUserProfile()).resolves.toBeNull()
  })

  it('берёт display_name из метаданных', async () => {
    mocks.createBrowserClient.mockReturnValue({
      auth: createAuthMock({
        id: 'u1',
        email: 'a@b.c',
        user_metadata: { display_name: 'Сергей' },
      }),
    })

    await expect(getUserProfile()).resolves.toEqual({
      id: 'u1',
      displayName: 'Сергей',
    })
  })

  it('берёт префикс email, если метаданных нет', async () => {
    mocks.createBrowserClient.mockReturnValue({
      auth: createAuthMock({ id: 'u2', email: 'sergey@example.com' }),
    })

    await expect(getUserProfile()).resolves.toEqual({
      id: 'u2',
      displayName: 'sergey',
    })
  })

  it('возвращает заглушку, если нет ни метаданных, ни email', async () => {
    mocks.createBrowserClient.mockReturnValue({
      auth: createAuthMock({ id: 'u3' }),
    })

    await expect(getUserProfile()).resolves.toEqual({
      id: 'u3',
      displayName: 'Пользователь',
    })
  })
})
