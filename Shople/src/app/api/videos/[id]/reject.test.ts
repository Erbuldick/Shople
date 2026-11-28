import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const maybeSingle = vi.fn()
const updateEq2 = vi.fn()
const updateEq1 = vi.fn(() => ({ eq: updateEq2 }))
const update = vi.fn(() => ({ eq: updateEq1 }))
const selectEq = vi.fn(() => ({ maybeSingle }))
const select = vi.fn(() => ({ eq: selectEq }))
const from = vi.fn(() => ({ select, update }))
const getUser = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser }, from }),
}))

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))

import { revalidateTag } from 'next/cache'
import { PUT } from './publish/route'

function req(body?: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/videos/video-1/reject', {
    method: 'PUT',
    body: body ? JSON.stringify(body) : undefined,
  })
}

const params = Promise.resolve({ id: 'video-1' })

describe('PUT /api/videos/[id]/reject', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateEq2.mockResolvedValue({ error: null })
    maybeSingle.mockResolvedValue({ data: { id: 'video-1', creator_id: 'u1' }, error: null })
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
  })

  it('без сессии → 401', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    const res = await PUT(req({ reason: 'Тест' }), { params })
    expect(res.status).toBe(401)
  })

  it('видео не найдено → 404', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null })
    const res = await PUT(req({ reason: 'Тест' }), { params })
    expect(res.status).toBe(404)
  })

  it('чужое видео → 403', async () => {
    maybeSingle.mockResolvedValue({ data: { id: 'video-1', creator_id: 'other' }, error: null })
    const res = await PUT(req({ reason: 'Тест' }), { params })
    expect(res.status).toBe(403)
  })

  it('отклоняет своё видео без причины', async () => {
    const res = await PUT(req({}), { params })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json).toEqual({ success: true, status: 'rejected' })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'rejected', rejection_reason: null })
    )
    expect(revalidateTag).toHaveBeenCalledWith('feed')
  })

  it('отклоняет с причиной', async () => {
    const res = await PUT(req({ reason: 'Не соответствует правилам' }), { params })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.status).toBe('rejected')
    const updateArg = (update.mock.calls[0] as unknown[])[0] as Record<string, unknown>
    expect(updateArg.rejection_reason).toBe('Не соответствует правилам')
  })

  it('обрезает причину до 500 символов', async () => {
    const longReason = 'а'.repeat(1000)
    const res = await PUT(req({ reason: longReason }), { params })
    expect(res.status).toBe(200)
    const updateArg = (update.mock.calls[0] as unknown[])[0] as Record<string, unknown>
    expect((updateArg.rejection_reason as string).length).toBeLessThanOrEqual(500)
  })

  it('400 на неверный JSON', async () => {
    const req2 = new NextRequest('http://localhost:3000/api/videos/video-1/reject', {
      method: 'PUT',
      body: 'not json',
      headers: { 'Content-Type': 'application/json' },
    })
    const res = await PUT(req2, { params })
    expect(res.status).toBe(400)
  })
})