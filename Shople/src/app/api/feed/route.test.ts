import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const fetchFeedPage = vi.fn()

vi.mock('@/lib/api/videos', () => ({
  fetchFeedPage: (...args: unknown[]) => fetchFeedPage(...args),
  FEED_PAGE_SIZE: 20,
}))

import { GET } from './route'

function req(query: string) {
  return new NextRequest(`http://localhost:3000/api/feed${query}`)
}

describe('GET /api/feed', () => {
  beforeEach(() => {
    fetchFeedPage.mockReset()
    fetchFeedPage.mockResolvedValue({ items: [{ id: 'v1' }], nextOffset: 20 })
  })

  it('отдаёт страницу по умолчанию', async () => {
    const res = await GET(req(''))
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(json).toEqual({ items: [{ id: 'v1' }], nextOffset: 20 })
    expect(fetchFeedPage).toHaveBeenCalledWith({ sort: 'recent', offset: 0, limit: 20 })
  })

  it('пробрасывает sort=trending', async () => {
    await GET(req('?sort=trending&offset=20&limit=10'))

    expect(fetchFeedPage).toHaveBeenCalledWith({ sort: 'trending', offset: 20, limit: 10 })
  })

  it('неизвестный sort → recent', async () => {
    await GET(req('?sort=hacked'))

    expect(fetchFeedPage).toHaveBeenCalledWith({ sort: 'recent', offset: 0, limit: 20 })
  })

  it('400 на отрицательный offset', async () => {
    const res = await GET(req('?offset=-5'))
    expect(res.status).toBe(400)
    expect(fetchFeedPage).not.toHaveBeenCalled()
  })

  it('400 на нечисловой offset', async () => {
    const res = await GET(req('?offset=abc'))
    expect(res.status).toBe(400)
  })

  it('400 на limit < 1', async () => {
    const res = await GET(req('?limit=0'))
    expect(res.status).toBe(400)
  })

  it('500 при исключении', async () => {
    fetchFeedPage.mockRejectedValue(new Error('db down'))
    const res = await GET(req(''))
    expect(res.status).toBe(500)
  })
})