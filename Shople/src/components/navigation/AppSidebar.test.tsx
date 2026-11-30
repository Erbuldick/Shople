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

  it('не меняет разметку пунктов при сворачивании — иконки не переезжают', async () => {
    const { container } = renderSidebar()

    const before = navItems(container).map((item) => item.className)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Свернуть меню'))
    })

    const after = navItems(container).map((item) => item.className)

    // Классы позиционирования не зависят от свёрнутости: меняется только
    // ширина панели и прозрачность подписей, поэтому иконки стоят на месте.
    expect(after).toEqual(before)
  })

  it('держит фиксированные отступы пунктов в обоих режимах', async () => {
    const { container } = renderSidebar()

    const check = () => {
      const items = navItems(container)
      expect(items.length).toBeGreaterThan(3)

      for (const item of items) {
        expect(item.className).toContain('h-11')
        expect(item.className).toContain('px-3')
        expect(item.className).not.toContain('justify-center')
        expect(item.className).not.toContain('px-0')
      }
    }

    check()

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Свернуть меню'))
    })

    check()
  })

  it('держит иконку в фиксированной колонке 24px', async () => {
    renderSidebar()

    const link = screen.getByLabelText('Лента')
    const slot = link.querySelector('span.w-6.h-6')

    expect(slot).not.toBeNull()
    expect(slot?.className).toContain('flex-shrink-0')
  })

  it('прячет подписи прозрачностью, не убирая их из DOM', async () => {
    renderSidebar()

    const label = screen.getByText('Лента')
    expect(label.className).toContain('opacity-100')

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Свернуть меню'))
    })

    // Тот же DOM-узел остаётся на месте — просто гаснет
    expect(screen.getByText('Лента')).toBe(label)
    expect(label.className).toContain('opacity-0')
  })

  it('центрирует логотип без justify-center — позиция не прыгает', async () => {
    const { container } = renderSidebar()

    const expandedToggle = screen.getByLabelText('Свернуть меню')
    const header = container.querySelector('aside')!.children[0] as HTMLElement
    const headerClass = header.className

    expect(expandedToggle.className).toContain('p-2')
    expect(expandedToggle.className).not.toContain('justify-center')
    // Сплюснутость давал p-0/h-9 — кнопка была ниже иконки
    expect(expandedToggle.className).not.toContain('p-0')
    expect(expandedToggle.className).not.toContain('h-9')

    await act(async () => {
      fireEvent.click(expandedToggle)
    })

    const collapsedToggle = screen.getByLabelText('Развернуть меню')
    expect(collapsedToggle.className).toContain('p-2')
    expect(collapsedToggle.className).not.toContain('justify-center')
    expect(collapsedToggle.className).not.toContain('p-0')
    expect(collapsedToggle.className).not.toContain('h-9')
    expect(container.querySelector('aside')?.className).toContain('w-[72px]')
    // Горизонтальные отступы шапки одинаковы в обоих режимах
    expect((container.querySelector('aside')!.children[0] as HTMLElement).className).toBe(
      headerClass
    )
  })

  it('держит фиксированную высоту шапки и карточки профиля', async () => {
    const { container } = renderSidebar()
    const aside = container.querySelector('aside')!

    // Шапка логотипа: высота не зависит от режима
    const header = aside.children[0] as HTMLElement
    expect(header.className).toContain('h-[68px]')

    // Карточка профиля — h-14 в обоих режимах
    const card = aside.querySelector('.bg-\\[\\#222\\]') as HTMLElement
    expect(card.className).toContain('h-14')

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Свернуть меню'))
    })

    const headerCollapsed = aside.children[0] as HTMLElement
    expect(headerCollapsed.className).toContain('h-[68px]')

    const cardCollapsed = aside.querySelector('.bg-\\[\\#222\\]') as HTMLElement
    expect(cardCollapsed.className).toContain('h-14')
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

  it('гостю в свёрнутом виде оставляет видимую иконку входа', async () => {
    const { container } = render(<AppSidebar user={null} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Свернуть меню'))
    })

    const links = Array.from(container.querySelectorAll('nav a')) as HTMLElement[]
    const loginCard = links[links.length - 1]

    expect(loginCard.getAttribute('aria-label')).toBe('Войти')
    expect(loginCard.querySelector('svg')).not.toBeNull()
    expect(loginCard.textContent).toContain('Войти в аккаунт')
  })
})