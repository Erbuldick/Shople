import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import AppSidebar from './AppSidebar'

const user = { id: 'u1', name: 'Аня', username: 'anya' }

function renderSidebar() {
  return render(<AppSidebar user={user} onLogout={vi.fn()} />)
}

/** Все пункты навигации (ссылки и кнопки внутри nav). */
function navItems(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll('nav a, nav button')) as HTMLElement[]
}

describe('AppSidebar', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('рендерит основные пункты навигации', () => {
    renderSidebar()
    expect(screen.getByLabelText('Лента')).toBeInTheDocument()
    expect(screen.getByLabelText('Топ')).toBeInTheDocument()
    expect(screen.getByLabelText('Поиск')).toBeInTheDocument()
    expect(screen.getByLabelText('Загрузить')).toBeInTheDocument()
  })

  it('переключает свёрнутое состояние и запоминает его', async () => {
    renderSidebar()

    const toggle = screen.getByLabelText('Свернуть меню')
    await act(async () => {
      fireEvent.click(toggle)
    })

    expect(screen.getByLabelText('Развернуть меню')).toBeInTheDocument()
    expect(localStorage.getItem('shople:sidebar:collapsed')).toBe('1')
  })

  it('восстанавливает свёрнутое состояние из localStorage', async () => {
    localStorage.setItem('shople:sidebar:collapsed', '1')
    renderSidebar()

    expect(await screen.findByLabelText('Развернуть меню')).toBeInTheDocument()
  })

  it('в свёрнутом виде все пункты одной высоты — кнопки не дёргаются', async () => {
    const { container } = renderSidebar()

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Свернуть меню'))
    })

    const items = navItems(container)
    expect(items.length).toBeGreaterThan(3)

    for (const item of items) {
      expect(item.className).toContain('h-11')
      expect(item.className).toContain('justify-center')
    }
  })

  it('в развёрнутом виде пункты той же высоты h-11', () => {
    const { container } = renderSidebar()

    for (const item of navItems(container)) {
      expect(item.className).toContain('h-11')
    }
  })

  it('центрирует логотип в свёрнутом виде', async () => {
    renderSidebar()

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Свернуть меню'))
    })

    const toggle = screen.getByLabelText('Развернуть меню')
    expect(toggle.className).toContain('justify-center')
  })

  it('показывает кнопку выхода и вызывает onLogout', async () => {
    const onLogout = vi.fn()
    render(<AppSidebar user={user} onLogout={onLogout} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Выйти'))
    })

    expect(onLogout).toHaveBeenCalled()
  })

  it('гостю показывает ссылку «Войти в аккаунт»', () => {
    const { container } = render(<AppSidebar user={null} />)
    // В навигации есть «Войти», а внизу — карточка «Войти в аккаунт»
    expect(container.textContent).toContain('Войти в аккаунт')
  })
})