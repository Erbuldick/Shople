import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import RootError from './error'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('app/error.tsx', () => {
  it('показывает состояние ошибки и перезапрашивает данные через reset', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const reset = vi.fn()

    render(<RootError error={new Error('boom')} reset={reset} />)

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getByText('Страница не загрузилась')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }))
    expect(reset).toHaveBeenCalledTimes(1)
  })

  it('логирует ошибку на клиенте и показывает digest', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = Object.assign(new Error('db down'), { digest: 'xyz' })

    render(<RootError error={error} reset={vi.fn()} />)

    expect(consoleError).toHaveBeenCalled()
    expect(screen.getByText('xyz')).toBeInTheDocument()
  })
})
