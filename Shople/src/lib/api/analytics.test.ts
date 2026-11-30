import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DataLoadError } from './errors'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))

import { fetchProductClicks, mapProductClicks } from './analytics'

const row = {
  product_id: 'p1',
  title: 'Фитолампа',
  marketplace: 'ozon',
  clicks: 7,
  last_clicked_at: '2026-11-30T10:00:00Z',
}

describe('mapProductClicks', () => {
  it('разбирает строки RPC', () => {
    expect(mapProductClicks([row])).toEqual([
      {
        productId: 'p1',
        title: 'Фитолампа',
        marketplace: 'ozon',
        clicks: 7,
        lastClickedAt: '2026-11-30T10:00:00Z',
      },
    ])
  })

  it('не падает на мусоре', () => {
    expect(mapProductClicks(null)).toEqual([])
    expect(mapProductClicks('nope')).toEqual([])
    expect(mapProductClicks([null, 5, 'x'])).toEqual([])
  })

  it('отбрасывает строки без id или с нулевыми кликами', () => {
    expect(
      mapProductClicks([
        { ...row, product_id: null },
        { ...row, clicks: 0 },
        { ...row, clicks: 'много' },
      ])
    ).toEqual([])
  })

  it('неизвестный маркетплейс → null, пустое название → «Товар»', () => {
    const [item] = mapProductClicks([{ ...row, marketplace: 'aliexpress', title: '  ' }])

    expect(item.marketplace).toBeNull()
    expect(item.title).toBe('Товар')
  })
})

describe('fetchProductClicks', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('без Supabase возвращает пустой результат', async () => {
    mocks.createClient.mockResolvedValue(null)

    await expect(fetchProductClicks()).resolves.toEqual({ total: 0, items: [], days: 30 })
  })

  it('считает сумму и передаёт период в RPC', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [row, { ...row, product_id: 'p2', clicks: 3 }],
      error: null,
    })
    mocks.createClient.mockResolvedValue({ rpc })

    const result = await fetchProductClicks(7)

    expect(rpc).toHaveBeenCalledWith('get_creator_product_clicks', { p_days: 7 })
    expect(result.total).toBe(10)
    expect(result.items).toHaveLength(2)
    expect(result.days).toBe(7)
  })

  it('некорректный период приводится к 30 дням', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: [], error: null })
    mocks.createClient.mockResolvedValue({ rpc })

    await expect(fetchProductClicks(0)).resolves.toMatchObject({ days: 30 })
    await expect(fetchProductClicks(Number.NaN)).resolves.toMatchObject({ days: 30 })
  })

  it('ошибку RPC не глотает', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: 'permission denied' } })
    mocks.createClient.mockResolvedValue({ rpc })

    await expect(fetchProductClicks()).rejects.toBeInstanceOf(DataLoadError)
  })
})
