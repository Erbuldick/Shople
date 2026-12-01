import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import RegisterForm from './RegisterForm'

const mocks = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }),
}))

function jsonResponse(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as Response
}

function fill(email: string, password: string) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: password } })
  return screen.getByRole('button', { name: 'Создать аккаунт' }) as HTMLButtonElement
}

describe('RegisterForm', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true, needsEmailConfirm: true }, 201))
    vi.stubGlobal('fetch', fetchMock)
  })

  it('показывает требования к паролю и блокирует отправку слабого', () => {
    render(<RegisterForm />)
    const submit = fill('user@example.ru', '123456')

    expect(screen.getByText(/Минимум 10 символов/)).toBeInTheDocument()
    expect(submit).toBeDisabled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('подходящий пароль разблокирует кнопку', () => {
    render(<RegisterForm />)
    const submit = fill('user@example.ru', 'Kx9mtRq2Lp')

    expect(screen.getByText('Пароль подходит')).toBeInTheDocument()
    expect(submit).toBeEnabled()
  })

  it('отправляет на наш маршрут и сообщает про письмо', async () => {
    render(<RegisterForm />)
    const submit = fill('new@example.ru', 'Kx9mtRq2Lp')
    fireEvent.click(submit)

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/auth/register')
    expect(JSON.parse(String(init.body))).toMatchObject({ email: 'new@example.ru' })

    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toMatch(/отправили письмо/i)
    )
    // Сессии нет — на главную не переходим, пока email не подтверждён
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('показывает требования сервера при отказе', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: 'Пароль слишком простой', field: 'password', issues: ['too_short', 'common'] },
        400
      )
    )
    render(<RegisterForm />)
    fireEvent.click(fill('user@example.ru', 'Kx9mtRq2Lp'))

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toMatch(/Пароль слишком простой/)
    )
  })

  it('при 429 показывает паузу', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ error: 'Слишком много попыток', retryAfter: 2 }, 429))
    render(<RegisterForm />)
    fireEvent.click(fill('user@example.ru', 'Kx9mtRq2Lp'))

    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Подождите/ })).toBeDisabled()
    )
  })

  it('не отправляет пароль с частью email', () => {
    render(<RegisterForm />)
    const submit = fill('sergeev@example.ru', 'Sergeev2026!x')

    expect(screen.getByText(/Пароль не должен содержать ваш email/)).toBeInTheDocument()
    expect(submit).toBeDisabled()
  })
})
