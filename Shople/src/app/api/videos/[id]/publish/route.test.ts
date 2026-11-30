import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { HIDDEN_BY_REPORTS_REASON, REPORT_HIDE_THRESHOLD } from '@/lib/moderation'

// --- мок Supabase ---
const maybeSingle = vi.fn()
const updateEq2 = vi.fn()
const updateEq1 = vi.fn(() => ({ eq: updateEq2 }))
const update = vi.fn(() => ({ eq: updateEq1 }))
const selectEq = vi.fn((): Record<string, unknown> => ({ maybeSingle }))
const select = vi.fn(() => ({ eq: selectEq }))
const from = vi.fn(() => ({ select, update }))
const getUser = vi.fn()

vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ auth: { getUser }, from }),
}))

vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))

import { revalidateTag } from 'next/cache'
import { POST } from './route'

function req() {
  return new NextRequest('http://localhost:3000/api/videos/video-1/publish', { method: 'POST' })
}

const params = Promise.resolve({ id: 'video-1' })

describe('POST /api/videos/[id]/publish', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateEq2.mockResolvedValue({ error: null })
    // Счётчик жалоб по умолчанию — ноль
    selectEq.mockImplementation(() => ({ maybeSingle }))
  })

  it('без сессии → 401', async () => {
    getUser.mockResolvedValue({ data: { user: null } })

    const res = await POST(req(), { params })
    expect(res.status).toBe(401)
  })

  it('видео не найдено → 404', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    maybeSingle.mockResolvedValue({ data: null, error: null })

    const res = await POST(req(), { params })
    expect(res.status).toBe(404)
  })

  it('чужое видео → 403', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    maybeSingle.mockResolvedValue({ data: { id: 'video-1', creator_id: 'other' }, error: null })

    const res = await POST(req(), { params })
    expect(res.status).toBe(403)
  })

  it('своё видео → 200 без тела запроса', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    maybeSingle.mockResolvedValue({ data: { id: 'video-1', creator_id: 'u1' }, error: null })

    const res = await POST(req(), { params })

    expect(res.status).toBe(200)
    const json = await res.json()
    expect(json).toEqual({ success: true, status: 'published' })
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'published' })
    )
    expect(revalidateTag).toHaveBeenCalledWith('feed')
  })

  it('id берётся из URL, а не из тела', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    maybeSingle.mockResolvedValue({ data: { id: 'video-1', creator_id: 'u1' }, error: null })

    await POST(req(), { params })

    expect(selectEq).toHaveBeenCalledWith('id', 'video-1')
    expect(updateEq1).toHaveBeenCalledWith('id', 'video-1')
  })

  it('ошибка БД → 500 без деталей', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    maybeSingle.mockResolvedValue({ data: { id: 'video-1', creator_id: 'u1' }, error: null })
    updateEq2.mockResolvedValue({ error: { message: 'duplicate key value violates constraint' } })

    const res = await POST(req(), { params })
    const json = await res.json()

    expect(res.status).toBe(500)
    expect(json.error).not.toContain('duplicate key')
  })

  it('не публикует видео, скрытое по жалобам', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    maybeSingle.mockResolvedValue({
      data: {
        id: 'video-1',
        creator_id: 'u1',
        status: 'draft',
        rejection_reason: HIDDEN_BY_REPORTS_REASON,
      },
      error: null,
    })

    const res = await POST(req(), { params })

    expect(res.status).toBe(403)
    expect(update).not.toHaveBeenCalled()
  })

  it('не публикует видео с 3+ жалобами', async () => {
    getUser.mockResolvedValue({ data: { user: { id: 'u1' } } })
    maybeSingle.mockResolvedValue({
      data: { id: 'video-1', creator_id: 'u1', status: 'draft', rejection_reason: null },
      error: null,
    })
    // content_reports: count приходит из того же select-мока
    selectEq.mockReturnValue({ maybeSingle, count: REPORT_HIDE_THRESHOLD })

    const res = await POST(req(), { params })

    expect(res.status).toBe(403)
  })
})
