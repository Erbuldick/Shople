import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import BottomBar from './BottomBar'

describe('BottomBar', () => {
  it('рисует плавающий островок и отмечает текущую вкладку', () => {
    render(<BottomBar />)

    const nav = screen.getByRole('navigation', { name: 'Мобильная навигация' })
    expect(nav.className).toContain('pointer-events-none')
    expect(screen.getByTestId('nav-pill')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Лента' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Топ' })).not.toHaveAttribute('aria-current')
  })

  it('для вошедшего показывает профиль вместо входа', () => {
    render(<BottomBar user={{ id: 'u1', name: 'Аня' }} />)

    expect(screen.getByRole('link', { name: 'Профиль' })).toHaveAttribute('href', '/profile/u1')
    expect(screen.getByRole('link', { name: 'Подписки' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Войти' })).not.toBeInTheDocument()
  })
})
