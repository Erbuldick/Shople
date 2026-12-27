import { describe, it, expect, vi, beforeEach } from 'vitest'
import { DataLoadError } from './errors'

const mocks = vi.hoisted(() => ({ createClient: vi.fn() }))

vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }))

import { describeAuthEvent, describeDevice, mapAuthEvents } from './auth-events'
import { fetchAuthEvents } from './auth-events-data'

const row = {
  id: 'e1',
  event_type: 'login',
  success: true,
  reason: null,
  ip: '203.0.113.5',
  user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0 Safari/537.36',
  created_at: '2026-12-01T20:00:00Z',
}

describe('describeDevice', () => {
  it('узнаёт браузер и ОС', () => {
    expect(describeDevice('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537')).toBe(
      'Chrome · Windows'
    )
    expect(describeDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Version/17 Safari/604')).toBe(
      'Safari · iOS'
    )
    expect(describeDevice('Mozilla/5.0 (X11; Linux x86_64) Firefox/121')).toBe('Firefox · Linux')
    expect(describeDevice('Mozilla/5.0 (Macintosh) Edg/120')).toBe('Edge · macOS')
  })

  it('перебирает известные браузеры по порядку', () => {
    // Opera содержит «chrome» в UA — должен остаться Opera
    expect(describeDevice('Mozilla/5.0 (Windows) Chrome/120 OPR/105')).toContain('Opera')
    // Edge содержит «chrome» и «safari» — должен остаться Edge
    expect(describeDevice('Mozilla/5.0 (Windows) Chrome/120 Safari/537 Edg/120')).toContain('Edge')
  })

  it('без UA — «Неизвестное устройство»', () => {
    expect(describeDevice(null)).toBe('Неизвестное устройство')
    expect(describeDevice(undefined)).toBe('Неизвестное устройство')
    expect(describeDevice('')).toBe('Неизвестное устройство')
  })

  it('не падает на экзотике', () => {
    expect(describeDevice('curl/8.0')).toBe('curl')
    expect(describeDevice('какой-то агент')).toBe('Браузер')
  })
})

describe('mapAuthEvents', () => {
  it('разбирает строки БД', () => {
    const [event] = mapAuthEvents([row])

    expect(event).toMatchObject({
      id: 'e1',
      eventType: 'login',
      success: true,
      ip: '203.0.113.5',
      device: 'Chrome · Windows',
    })
  })

  it('отбрасывает мусор и неизвестные типы', () => {
    expect(mapAuthEvents(null)).toEqual([])
    expect(mapAuthEvents([null, 5, 'x'])).toEqual([])
    expect(mapAuthEvents([{ ...row, event_type: 'hack' }])).toEqual([])
    expect(mapAuthEvents([{ ...row, id: null }])).toEqual([])
    expect(mapAuthEvents([{ ...row, created_at: null }])).toEqual([])
  })

  it('не-булев success трактуется как неуспех', () => {
    const [event] = mapAuthEvents([{ ...row, success: 'yes' }])
    expect(event.success).toBe(false)
  })
})

describe('describeAuthEvent', () => {
  const base = {
    id: 'e',
    success: true,
    reason: null,
    device: 'Chrome',
    ip: null,
    createdAt: '2026-12-01T20:00:00Z',
  }

  it('описывает вход', () => {
    expect(describeAuthEvent({ ...base, eventType: 'login' })).toBe('Вход выполнен')
    expect(describeAuthEvent({ ...base, eventType: 'login', success: false })).toBe(
      'Неудачная попытка входа'
    )
    expect(
      describeAuthEvent({ ...base, eventType: 'login', success: false, reason: 'rate_limited' })
    ).toMatch(/слишком много попыток/i)
    expect(
      describeAuthEvent({ ...base, eventType: 'login', success: false, reason: 'captcha_failed' })
    ).toMatch(/я не робот/i)
  })

  it('описывает регистрацию, сброс и выход', () => {
    expect(describeAuthEvent({ ...base, eventType: 'register' })).toBe('Аккаунт создан')
    expect(describeAuthEvent({ ...base, eventType: 'register', success: false })).toMatch(
      /Неудачная/
    )
    expect(describeAuthEvent({ ...base, eventType: 'reset' })).toMatch(/сброс пароля/i)
    expect(describeAuthEvent({ ...base, eventType: 'logout' })).toMatch(/Выход/)
  })
})

describe('fetchAuthEvents', () => {
  beforeEach(() => {
    mocks.createClient.mockReset()
  })

  it('без Supabase возвращает пустой список', async () => {
    mocks.createClient.mockResolvedValue(null)
    await expect(fetchAuthEvents()).resolves.toEqual([])
  })

  it('ограничивает лимит разумными рамками', async () => {
    // Цепочка: from().select().order().limit()
    const limit = vi.fn().mockResolvedValue({ data: [row], error: null })
    const order = vi.fn().mockReturnValue({ limit })
    const select = vi.fn().mockReturnValue({ order })
    mocks.createClient.mockResolvedValue({ from: () => ({ select }) })

    await fetchAuthEvents(1000)
    expect(limit).toHaveBeenCalledWith(100)

    await fetchAuthEvents(0)
    expect(limit).toHaveBeenLastCalledWith(1)
  })

  it('ошибку не глотает', async () => {
    mocks.createClient.mockResolvedValue({
      from: () => ({
        select: () => ({
          order: () => ({
            limit: async () => ({ data: null, error: { message: 'permission denied' } }),
          }),
        }),
      }),
    })

    await expect(fetchAuthEvents()).rejects.toBeInstanceOf(DataLoadError)
  })
})
