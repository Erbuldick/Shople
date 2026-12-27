import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ErrorState from './ErrorState'

describe('ErrorState', () => {
  it('объясняет, что случилось, и предлагает повторить', () => {
    const onRetry = vi.fn()
    render(<ErrorState title="Лента не загрузилась" description="Проверьте соединение" onRetry={onRetry} />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('Лента не загрузилась')).toBeInTheDocument()
    expect(screen.getByText('Проверьте соединение')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('без onRetry не показывает кнопку повтора, но оставляет выход', () => {
    render(<ErrorState />)

    expect(screen.queryByRole('button', { name: 'Повторить' })).toBeNull()
    expect(screen.getByRole('link', { name: 'На главную' })).toHaveAttribute('href', '/')
  })

  it('показывает код ошибки для обращения в поддержку', () => {
    render(<ErrorState digest="abc123" />)
    expect(screen.getByText('abc123')).toBeInTheDocument()
  })

  it('без кода ошибки не рисует пустую строку', () => {
    render(<ErrorState />)
    expect(screen.queryByText(/Код ошибки/)).toBeNull()
  })
})
