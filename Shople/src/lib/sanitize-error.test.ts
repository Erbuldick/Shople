import { describe, it, expect, vi, afterEach } from 'vitest'
import { publicError, logAndSanitize } from './sanitize-error'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('publicError', () => {
  it('возвращает понятный текст без технических деталей', () => {
    expect(publicError('bad_request')).toBe('Некорректный запрос')
    expect(publicError('internal')).toBe('Внутренняя ошибка. Попробуйте позже')
    expect(publicError('forbidden')).toBe('Недостаточно прав')
  })

  it('не содержит SQL/PostgREST-терминов', () => {
    const all = (['bad_request', 'unauthorized', 'forbidden', 'not_found', 'conflict', 'internal'] as const)
      .map(publicError)
      .join(' ')

    expect(all).not.toMatch(/relation|column|constraint|pg_|postgres|duplicate key/i)
  })
})

describe('logAndSanitize', () => {
  it('логирует детали и возвращает безопасный текст', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    const message = logAndSanitize(
      new Error('duplicate key value violates unique constraint "profiles_username_key"'),
      'conflict',
      'profile'
    )

    expect(message).toBe('Конфликт данных')
    expect(spy).toHaveBeenCalledTimes(1)
    expect(String(spy.mock.calls[0].join(' '))).toContain('duplicate key')
  })

  it('не отдаёт текст PostgREST клиенту', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const message = logAndSanitize('column users.password does not exist', 'internal')

    expect(message).not.toContain('column')
    expect(message).not.toContain('password')
  })

  it('принимает строку и объект без исключения', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(logAndSanitize('boom', 'bad_request')).toBe('Некорректный запрос')
    expect(logAndSanitize({ code: 500 }, 'internal')).toBe('Внутренняя ошибка. Попробуйте позже')
  })
})
