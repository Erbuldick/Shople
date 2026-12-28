import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createQueryMock } from '@/test/query-mock'

const mocks = vi.hoisted(() => ({ createAnonClient: vi.fn() }))

vi.mock('@/lib/supabase/anon', () => ({
  createAnonClient: mocks.createAnonClient,
}))

import { GET } from './route'

const VIDEO_ID = '1ef5c6b7-ce38-485b-8010-5835cc529be5'

function get(id: string) {
  return GET(new Request(`http://localhost/api/videos/${id}/comments`), {
    params: Promise.resolve({ id }),
  })
}

describe('GET /api/videos/[id]/comments', () => {
  beforeEach(() => {
    mocks.createAnonClient.mockReset()
  })

  it('отклоняет некорректный id', async () => {
    const res = await get('not-a-uuid')
    expect(res.status).toBe(400)
  })

  it('отдаёт пустой список без Supabase', async () => {
    mocks.createAnonClient.mockReturnValue(null)
    const res = await get(VIDEO_ID)
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toEqual([])
  })

  it('маппит комментарии и профиль автора', async () => {
    const builder = createQueryMock({
      data: [
        {
          id: 'c1',
          video_id: VIDEO_ID,
          user_id: 'u1',
          text: 'Привет',
          created_at: '2026-01-01T10:00:00Z',
          profiles: [{ display_name: 'Аня', avatar_url: 'https://cdn/a.png' }],
        },
      ],
      error: null,
    })
    mocks.createAnonClient.mockReturnValue({ from: vi.fn(() => builder) })

    const res = await get(VIDEO_ID)
    const json = await res.json()

    expect(res.status).toBe(200)
    expect(builder.eq).toHaveBeenCalledWith('video_id', VIDEO_ID)
    expect(json[0].text).toBe('Привет')
    expect(json[0].profiles.display_name).toBe('Аня')
  })
})
