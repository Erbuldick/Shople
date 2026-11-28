import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const maybeSingle = vi.fn()
const eq = vi.fn(() => ({ eq, maybeSingle }))
const select = vi.fn(() => ({ eq }))
const insert = vi.fn(() => ({ error: null }))
const from = vi.fn(() => ({ select, insert }))
const getUser = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser }, from }),
}))

import { POST } from './route'

function req(body?: Record<string, unknown>) {
  return new NextRequest('http://localhost:3000/api/videos/video-1/report', {
    method: 'POST',
    body: body ? JSON.stringify(body) : undefined,
    headers: { 'Content-Type': 'application/json' },
  })
}

const params = Promise.resolve({ id: 'video-1' })

describe('POST /api/videos/[id]/report', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    // Существующее видео, не своё
    maybeSingle.mockResolvedValue({ data: { creator_id: 'author-1' }, error: null })
  })

  it('без сессии → 401', async () => {
    getUser.mockResolvedValue({ data: { user: null } })
    const res = await POST(req({ reason: 'Нарушает правила' }), { params })
    expect(res.status).toBe(401)
  })

  it('видео не найдено → 404', async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null })
    const res = await POST(req({ reason: 'Нарушает правила' }), { params })
    expect(res.status).toBe(404)
  })

  it('нельзя жаловаться на своё видео → 403', async () => {
    maybeSingle.mockResolvedValue({ data: { creator_id: 'u1' }, error: null })
    const res = await POST(req({ reason: 'Нарушает правила' }), { params })
    expect(res.status).toBe(403)
  })

  it('повторная жалоба → 409', async () => {
    maybeSingle.mockResolvedValueOnce({ data: { creator_id: 'author-1' }, error: null })
    maybeSingle.mockResolvedValueOnce({ data: { id: 'existing' }, error: null })
    const res = await POST(req({ reason: 'Нарушает правила' }), { params })
    expect(res.status).toBe(409)
  })

  it('пустая причина → 400', async () => {
    const res = await POST(req({ reason: '' }), { params })
    expect(res.status).toBe(400)
  })

  it('короткая причина → 400', async () => {
    const res = await POST(req({ reason: 'Коротко' }), { params })
    expect(res.status).toBe(400)
  })

  it('успешная жалоба → 200', async () => {
    maybeSingle.mockResolvedValueOnce({ data: { creator_id: 'author-1' }, error: null })
    maybeSingle.mockResolvedValueOnce({ data: null, error: null }) // нет существующей жалобы

    const res = await POST(req({ reason: 'Это видео нарушает правила платформы' }), { params })
    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json.success).toBe(true)
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ video_id: 'video-1', user_id: 'u1', reason: 'Это видео нарушает правила платформы' })
    )
  })
})