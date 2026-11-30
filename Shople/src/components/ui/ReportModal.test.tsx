import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import ReportModal from './ReportModal'

const onClose = vi.fn()

function renderModal(open = true) {
  return render(<ReportModal open={open} videoId="video-1" onClose={onClose} />)
}

describe('ReportModal', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    onClose.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('не рендерится при open = false', () => {
    const { container } = renderModal(false)
    expect(container).toBeEmptyDOMElement()
  })

  it('показывает форму при open = true', () => {
    renderModal()
    expect(screen.getByText('Пожаловаться на видео')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Опишите проблему/i)).toBeInTheDocument()
  })

  it('кнопка заблокирована, пока причина короче 10 символов', () => {
    renderModal()
    const submit = screen.getByRole('button', { name: /Пожаловаться/i })
    expect(submit).toBeDisabled()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Коротко' },
    })
    expect(submit).toBeDisabled()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Достаточно длинная причина жалобы' },
    })
    expect(submit).toBeEnabled()
  })

  it('отправляет жалобу и показывает успех', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
    renderModal()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Нарушает правила платформы' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Пожаловаться/i }))

    await waitFor(() => expect(screen.getByText('Жалоба отправлена')).toBeInTheDocument())

    expect(fetchMock).toHaveBeenCalledWith('/api/videos/video-1/report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: 'Нарушает правила платформы' }),
    })
  })

  it('показывает 409 — уже жаловался', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 409, json: async () => ({}) })
    renderModal()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Нарушает правила платформы' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Пожаловаться/i }))

    await waitFor(() =>
      expect(screen.getByText('Вы уже жаловались на это видео')).toBeInTheDocument()
    )
  })

  it('показывает 403 — своё видео', async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 403, json: async () => ({}) })
    renderModal()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Нарушает правила платформы' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Пожаловаться/i }))

    await waitFor(() =>
      expect(screen.getByText('Нельзя жаловаться на своё видео')).toBeInTheDocument()
    )
  })

  it('показывает текст ошибки сервера', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => ({ error: 'Внутренняя ошибка' }),
    })
    renderModal()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Нарушает правила платформы' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Пожаловаться/i }))

    await waitFor(() => expect(screen.getByText('Внутренняя ошибка')).toBeInTheDocument())
  })

  it('показывает ошибку сети', async () => {
    fetchMock.mockRejectedValue(new Error('offline'))
    renderModal()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Нарушает правила платформы' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Пожаловаться/i }))

    await waitFor(() => expect(screen.getByText('Ошибка сети')).toBeInTheDocument())
  })

  it('закрывается по кнопке «Отмена»', () => {
    renderModal()
    fireEvent.click(screen.getByRole('button', { name: 'Отмена' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('после успешной жалобы следующее открытие снова показывает форму', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true }) })

    const { rerender } = render(<ReportModal open videoId="video-1" onClose={onClose} />)

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Нарушает правила платформы' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Пожаловаться/i }))
    await waitFor(() => expect(screen.getByText('Жалоба отправлена')).toBeInTheDocument())

    // Закрыли и открыли снова (в ленте это один и тот же экземпляр)
    rerender(<ReportModal open={false} videoId="video-1" onClose={onClose} />)
    rerender(<ReportModal open videoId="video-1" onClose={onClose} />)

    await waitFor(() => expect(screen.getByPlaceholderText(/Опишите проблему/i)).toBeInTheDocument())
    expect(screen.queryByText('Жалоба отправлена')).not.toBeInTheDocument()
  })

  it('экран успеха можно закрыть кнопкой', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ success: true }) })
    renderModal()

    fireEvent.change(screen.getByPlaceholderText(/Опишите проблему/i), {
      target: { value: 'Нарушает правила платформы' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Пожаловаться/i }))

    await waitFor(() => expect(screen.getByText('Жалоба отправлена')).toBeInTheDocument())

    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('закрывается по Escape', () => {
    renderModal()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})