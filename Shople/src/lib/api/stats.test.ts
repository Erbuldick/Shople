import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({
  createClient: mocks.createClient,
}))

import { mapStatsRows, fetchVideoStats, fetchVideoStatsWith } from './stats'

describe('mapStatsRows', () => {
  it('возвращает пустую карту для null и undefined', () => {
    expect(mapStatsRows(null).size).toBe(0)
    expect(mapStatsRows(undefined).size).toBe(0)
  })

  it('маппит строки RPC в числа', () => {
    const map = mapStatsRows([
      { video_id: 'v1', likes: 3, saves: 2, comments: 1 },
    ])

    expect(map.get('v1')).toEqual({ likes: 3, saves: 2, comments: 1 })
  })

  it('приводит строковые значения и null к числам', () => {
    const map = mapStatsRows([
      { video_id: 'v1', likes: '5', saves: null, comments: undefined as never },
    ])

    expect(map.get('v1')).toEqual({ likes: 5, saves: 0, comments: 0 })
  })

  it('пропускает строки без video_id', () => {
    const map = mapStatsRows([
      { video_id: '', likes: 1, saves: 1, comments: 1 },
      { likes: 2, saves: 2, comments: 2 } as never,
      { video_id: 'v2', likes: 1, saves: 1, comments: 1 },
    ])

    expect(map.size).toBe(1)
    expect(map.get('v2')).toEqual({ likes: 1, saves: 1, comments: 1 })
  })
})

describe('fetchVideoStatsWith', () => {
  let consoleWarn: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleWarn.mockRestore()
  })

  it('возвращает пустую карту без клиента', async () => {
    await expect(fetchVideoStatsWith(null, ['v1'])).resolves.toEqual(new Map())
  })

  it('не вызывает RPC для пустого списка', async () => {
    const rpc = vi.fn()
    const client = { rpc } as never

    const result = await fetchVideoStatsWith(client, [])

    expect(result.size).toBe(0)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('вызывает RPC с массивом id и маппит ответ', async () => {
    const rpc = vi.fn(async () => ({
      data: [{ video_id: 'v1', likes: 4, saves: 3, comments: 2 }],
      error: null,
    }))

    const result = await fetchVideoStatsWith({ rpc } as never, ['v1'])

    expect(rpc).toHaveBeenCalledWith('get_video_stats', { p_video_ids: ['v1'] })
    expect(result.get('v1')).toEqual({ likes: 4, saves: 3, comments: 2 })
  })

  it('возвращает пустую карту при ошибке RPC', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { message: 'no function' } }))

    const result = await fetchVideoStatsWith({ rpc } as never, ['v1'])

    expect(result.size).toBe(0)
    expect(consoleWarn).toHaveBeenCalled()
  })

  it('не падает, если RPC выбросил исключение', async () => {
    const rpc = vi.fn(async () => {
      throw new Error('network')
    })

    const result = await fetchVideoStatsWith({ rpc } as never, ['v1'])

    expect(result.size).toBe(0)
    expect(consoleWarn).toHaveBeenCalledWith('get_video_stats threw:', expect.any(Error))
  })
})

describe('fetchVideoStats', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('возвращает пустую карту без клиента', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchVideoStats(['v1'])).resolves.toEqual(new Map())
  })

  it('использует серверный клиент', async () => {
    const rpc = vi.fn(async () => ({
      data: [{ video_id: 'v1', likes: 1, saves: 1, comments: 1 }],
      error: null,
    }))
    mocks.createClient.mockResolvedValue({ rpc })

    const result = await fetchVideoStats(['v1'])

    expect(rpc).toHaveBeenCalled()
    expect(result.get('v1')).toEqual({ likes: 1, saves: 1, comments: 1 })
  })
})
