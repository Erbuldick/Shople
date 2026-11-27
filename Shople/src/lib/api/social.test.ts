import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createQueryMock, createAuthMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createBrowserClient: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: mocks.createBrowserClient,
  createClient: mocks.createBrowserClient,
}))

import { likeVideo, saveVideo } from './social'

interface Built {
  existing: any
  mutation: any
  counter: any
  client: any
}

/** Собирает клиент с тремя последовательными обращениями к одной таблице. */
function buildClient(options: {
  table: string
  user: Record<string, unknown> | null
  existing: unknown
  mutationError?: { message: string } | null
  count?: number | null
}): Built {
  const existing = createQueryMock({ data: options.existing, error: null })
  const mutation = createQueryMock({
    data: null,
    error: options.mutationError ?? null,
  })
  const counter = createQueryMock({
    data: null,
    error: null,
    count: options.count ?? null,
  })

  const from = vi
    .fn()
    .mockReturnValueOnce(existing)
    .mockReturnValueOnce(mutation)
    .mockReturnValueOnce(counter)

  const client = {
    from,
    auth: createAuthMock(options.user),
  }

  return { existing, mutation, counter, client }
}

describe('likeVideo', () => {
  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
  })

  it('бросает ошибку без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(likeVideo('v1')).rejects.toThrow('Supabase not configured')
  })

  it('бросает ошибку для гостя', async () => {
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(likeVideo('v1')).rejects.toThrow('Not authenticated')
  })

  it('ставит лайк, если его ещё нет, и возвращает новый счётчик', async () => {
    const { mutation, existing, client, counter } = buildClient({
      table: 'video_likes',
      user: { id: 'u1' },
      existing: null,
      count: 7,
    })
    mocks.createBrowserClient.mockReturnValue(client)

    const result = await likeVideo('v1')

    expect(existing.eq).toHaveBeenCalledWith('video_id', 'v1')
    expect(existing.eq).toHaveBeenCalledWith('user_id', 'u1')
    expect(mutation.insert).toHaveBeenCalledWith({ video_id: 'v1', user_id: 'u1' })
    expect(counter.select).toHaveBeenCalledWith('*', { count: 'exact', head: true })
    expect(result).toEqual({ liked: true, count: 7 })
  })

  it('снимает лайк, если он уже стоит', async () => {
    const { mutation, client } = buildClient({
      table: 'video_likes',
      user: { id: 'u1' },
      existing: { id: 'like-1' },
      count: 2,
    })
    mocks.createBrowserClient.mockReturnValue(client)

    const result = await likeVideo('v1')

    expect(mutation.delete).toHaveBeenCalled()
    expect(mutation.eq).toHaveBeenCalledWith('id', 'like-1')
    expect(mutation.insert).not.toHaveBeenCalled()
    expect(result).toEqual({ liked: false, count: 2 })
  })

  it('возвращает 0, если count пришёл null', async () => {
    const { client } = buildClient({
      table: 'video_likes',
      user: { id: 'u1' },
      existing: null,
      count: null,
    })
    mocks.createBrowserClient.mockReturnValue(client)

    await expect(likeVideo('v1')).resolves.toEqual({ liked: true, count: 0 })
  })

  it('пробрасывает ошибку вставки', async () => {
    const { client } = buildClient({
      table: 'video_likes',
      user: { id: 'u1' },
      existing: null,
      mutationError: { message: 'rls violation' },
    })
    mocks.createBrowserClient.mockReturnValue(client)

    await expect(likeVideo('v1')).rejects.toThrow('rls violation')
  })

  it('пробрасывает ошибку удаления', async () => {
    const { client } = buildClient({
      table: 'video_likes',
      user: { id: 'u1' },
      existing: { id: 'like-1' },
      mutationError: { message: 'delete denied' },
    })
    mocks.createBrowserClient.mockReturnValue(client)

    await expect(likeVideo('v1')).rejects.toThrow('delete denied')
  })
})

describe('saveVideo', () => {
  beforeEach(() => {
    mocks.createBrowserClient.mockReset()
  })

  it('бросает ошибку без клиента', async () => {
    mocks.createBrowserClient.mockReturnValue(null)

    await expect(saveVideo('v1')).rejects.toThrow('Supabase not configured')
  })

  it('бросает ошибку для гостя', async () => {
    mocks.createBrowserClient.mockReturnValue({
      from: vi.fn(),
      auth: createAuthMock(null),
    })

    await expect(saveVideo('v1')).rejects.toThrow('Not authenticated')
  })

  it('сохраняет видео, если сохранения ещё нет', async () => {
    const { mutation, client } = buildClient({
      table: 'video_saves',
      user: { id: 'u1' },
      existing: null,
      count: 4,
    })
    mocks.createBrowserClient.mockReturnValue(client)

    const result = await saveVideo('v1')

    expect(mutation.insert).toHaveBeenCalledWith({ video_id: 'v1', user_id: 'u1' })
    expect(result).toEqual({ saved: true, count: 4 })
  })

  it('удаляет сохранение, если оно уже есть', async () => {
    const { mutation, client } = buildClient({
      table: 'video_saves',
      user: { id: 'u1' },
      existing: { id: 'save-1' },
      count: 0,
    })
    mocks.createBrowserClient.mockReturnValue(client)

    const result = await saveVideo('v1')

    expect(mutation.delete).toHaveBeenCalled()
    expect(result).toEqual({ saved: false, count: 0 })
  })

  it('пробрасывает ошибку вставки', async () => {
    const { client } = buildClient({
      table: 'video_saves',
      user: { id: 'u1' },
      existing: null,
      mutationError: { message: 'insert failed' },
    })
    mocks.createBrowserClient.mockReturnValue(client)

    await expect(saveVideo('v1')).rejects.toThrow('insert failed')
  })
})
