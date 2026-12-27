import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import LoginHistorySection from './LoginHistorySection'
import type { AuthEvent } from '@/lib/api/auth-events'

const mocks = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}))

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

const events: AuthEvent[] = [
  {
    id: 'e1',
    eventType: 'login',
    success: true,
    reason: null,
    device: 'Chrome · Windows',
    ip: '203.0.113.5',
    createdAt: '2026-12-01T20:00:00Z',
  },
  {
    id: 'e2',
    eventType: 'login',
    success: false,
    reason: 'bad_credentials',
    device: 'Firefox · Linux',
    ip: '198.51.100.2',
    createdAt: '2026-12-01T19:00:00Z',
  },
]

describe('LoginHistorySection', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock = vi.fn().mockResolvedValue(jsonResponse({ events }))
    vi.stubGlobal('fetch', fetchMock)
  })

  it('загружает историю и показывает устройства', async () => {
    render(<LoginHistorySection />)

    await waitFor(() => expect(screen.getAllByTestId('auth-event-row')).toHaveLength(2))
    expect(screen.getByText('Вход выполнен')).toBeInTheDocument()
    expect(screen.getByText(/Chrome · Windows/)).toBeInTheDocument()
    expect(screen.getByText(/203\.0\.113\.5/)).toBeInTheDocument()
  })

  it('отличает неудачную попытку', async () => {
    render(<LoginHistorySection />)

    await waitFor(() => expect(screen.getByText('Неудачная попытка входа')).toBeInTheDocument())
  })

  it('пустая история — понятный текст', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ events: [] }))
    render(<LoginHistorySection />)

    await waitFor(() => expect(screen.getByText('Записей пока нет.')).toBeInTheDocument())
  })

  it('ошибка загрузки — мягкая подсказка, а не пустота', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'boom' }, 500))
    render(<LoginHistorySection />)

    await waitFor(() =>
      expect(screen.getByText(/Не удалось загрузить историю входов/)).toBeInTheDocument()
    )
  })

  it('выход со всех устройств требует подтверждения и ведёт ко входу', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }))

    render(<LoginHistorySection />)
    await waitFor(() => expect(screen.getAllByTestId('auth-event-row')).toHaveLength(2))

    fireEvent.click(screen.getByRole('button', { name: 'Выйти на всех устройствах' }))
    expect(screen.getByText('Завершить все сессии?')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Да' }))

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/login'))
    const [url, init] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(url).toBe('/api/auth/logout-all')
    expect(init.method).toBe('POST')
  })

  it('отмена не отправляет запрос', async () => {
    render(<LoginHistorySection />)
    await waitFor(() => expect(screen.getAllByTestId('auth-event-row')).toHaveLength(2))

    fireEvent.click(screen.getByRole('button', { name: 'Выйти на всех устройствах' }))
    fireEvent.click(screen.getByRole('button', { name: 'Нет' }))

    expect(screen.queryByText('Завершить все сессии?')).toBeNull()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('ошибка завершения сессий показывается пользователю', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ events }))
      .mockResolvedValueOnce(jsonResponse({ error: 'Не удалось завершить сессии' }, 500))

    render(<LoginHistorySection />)
    await waitFor(() => expect(screen.getAllByTestId('auth-event-row')).toHaveLength(2))

    fireEvent.click(screen.getByRole('button', { name: 'Выйти на всех устройствах' }))
    fireEvent.click(screen.getByRole('button', { name: 'Да' }))

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/Не удалось завершить сессии/)
    )
    expect(mocks.push).not.toHaveBeenCalled()
  })
})
