import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import LoginForm from './LoginForm'

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  refresh: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}))

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

async function submit(email = 'user@example.ru', password = 'Kx9mtRq2Lp') {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: 'Войти' }))
}

describe('LoginForm', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)
  })

  it('ходит на наш маршрут, а не в Supabase напрямую', async () => {
    render(<LoginForm />)
    await submit()

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/auth/login')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toMatchObject({
      email: 'user@example.ru',
      password: 'Kx9mtRq2Lp',
    })
  })

  it('после успеха переходит на защищённую страницу', async () => {
    render(<LoginForm />)
    await submit()

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/'))
    expect(mocks.refresh).toHaveBeenCalled()
  })

  it('показывает общий текст ошибки от сервера', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: 'Неверный email или пароль', code: 'bad_credentials' }, 401)
    )
    render(<LoginForm />)
    await submit()

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/Неверный email или пароль/)
    )
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('подсказывает про подтверждение email', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: 'Email не подтверждён', code: 'email_not_confirmed' }, 401)
    )
    render(<LoginForm />)
    await submit()

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/проверьте папку «Спам»/i)
    )
  })

  it('при 429 блокирует форму и ведёт обратный отсчёт', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ error: 'Слишком много попыток', retryAfter: 2 }, 429)
    )
    render(<LoginForm />)
    await submit()

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Подождите/ })).toBeDisabled()
    )
    expect(screen.getByLabelText('Email')).toBeDisabled()
  })

  it('сетевой сбой не оставляет форму в подвешенном состоянии', async () => {
    fetchMock.mockRejectedValue(new Error('network'))
    render(<LoginForm />)
    await submit()

    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Ошибка сети/))
    expect(screen.getByRole('button', { name: 'Войти' })).toBeEnabled()
  })

  it('ссылка «Забыли пароль?» ведёт на восстановление', () => {
    render(<LoginForm />)
    expect(screen.getByRole('link', { name: 'Забыли пароль?' }).getAttribute('href')).toBe(
      '/auth/forgot'
    )
  })
})
