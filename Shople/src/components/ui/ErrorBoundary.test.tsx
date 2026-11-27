import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ErrorBoundary } from './ErrorBoundary'

function Boom(): never {
  throw new Error('boom')
}

describe('ErrorBoundary', () => {
  it('рендерит детей, если ошибки нет', () => {
    render(
      <ErrorBoundary>
        <div>Всё хорошо</div>
      </ErrorBoundary>
    )

    expect(screen.getByText('Всё хорошо')).toBeTruthy()
  })

  it('ловит ошибку и показывает запасной экран', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    )

    expect(screen.getByText(/Что-то пошло не так/i)).toBeTruthy()
  })

  it('перезагружает страницу по кнопке', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reload = vi.fn()

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, reload },
    })

    render(
      <ErrorBoundary>
        <Boom />
      </ErrorBoundary>
    )

    const button = screen.getByRole('button', { name: /обновить/i })
    fireEvent.click(button)

    expect(reload).toHaveBeenCalled()
  })
})
