import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import VideoScroller from './VideoScroller'
import type { FeedItemData } from '@/types'

// FeedItem тяжёлый (плеер, панели) — для проверки окна рендера достаточно маркера
vi.mock('@/components/player/FeedItem', () => ({
  default: ({ id }: { id: string }) => <div data-testid="feed-item">{id}</div>,
}))

function makeItems(count: number): FeedItemData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `video-${i}`,
    title: `Видео ${i}`,
    hlsUrl: `https://example.com/${i}.mp4`,
  }))
}

/**
 * jsdom не считает layout. Для проверки навигации задаём те же позиции,
 * что даёт реальный контейнер с высотой слайда и зазором между карточками.
 */
function mockSlideOffsets(container: HTMLElement, height = 800, gap = 16) {
  const slides = container.querySelectorAll<HTMLElement>('[data-index]')
  slides.forEach((slide, i) => {
    Object.defineProperty(slide, 'offsetTop', {
      configurable: true,
      value: i * (height + gap),
    })
  })
}

describe('VideoScroller — оконный рендер', () => {
  it('объявляет ленту регионом, а слайды — группами с номерами', () => {
    render(<VideoScroller items={makeItems(3)} activeIndex={0} onActiveChange={vi.fn()} />)

    expect(screen.getByRole('region', { name: 'Лента видео' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Видео 1 из 3: Видео 0' })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Видео 3 из 3: Видео 2' })).toBeInTheDocument()
  })

  it('при 20 видео монтирует активный слайд и двух соседей', () => {
    render(<VideoScroller items={makeItems(20)} activeIndex={0} onActiveChange={vi.fn()} />)

    // Окно ±2 от 0 → 3 элемента (0, 1, 2)
    expect(screen.getAllByTestId('feed-item')).toHaveLength(3)
  })

  it('в середине списка монтирует пять плееров', () => {
    render(<VideoScroller items={makeItems(20)} activeIndex={10} onActiveChange={vi.fn()} />)

    // Окно ±2 → 8..12
    expect(screen.getAllByTestId('feed-item')).toHaveLength(5)
  })

  it('на последнем видео монтирует три плеера', () => {
    render(<VideoScroller items={makeItems(20)} activeIndex={19} onActiveChange={vi.fn()} />)

    // Окно ±2 → 17, 18, 19
    expect(screen.getAllByTestId('feed-item')).toHaveLength(3)
  })

  it('сохраняет высоту слайдов заглушками', () => {
    const { container } = render(
      <VideoScroller items={makeItems(20)} activeIndex={5} onActiveChange={vi.fn()} />
    )

    expect(container.querySelectorAll('.snap-start')).toHaveLength(20)
  })

  it('на десктопе каждый слайд — отдельная скруглённая карточка с зазором', () => {
    const { container } = render(
      <VideoScroller items={makeItems(5)} activeIndex={0} onActiveChange={vi.fn()} />
    )

    const scroller = container.querySelector('[data-testid="feed-scroller"]') as HTMLElement
    expect(scroller.className).toContain('lg:space-y-4')

    const slides = container.querySelectorAll('[data-index]')
    expect(slides.length).toBe(5)

    slides.forEach((slide) => {
      // Скругление должно ехать вместе с карточкой, а не оставаться
      // на вьюпорте: иначе при листании оно «перепрыгивает» на соседнее видео.
      expect(slide.className).toContain('lg:rounded-[2.5rem]')
      expect(slide.className).toContain('lg:overflow-hidden')
    })
  })

  it('помечает активный слайд data-active', () => {
    const { container } = render(
      <VideoScroller items={makeItems(5)} activeIndex={2} onActiveChange={vi.fn()} />
    )

    const active = container.querySelectorAll('[data-active="true"]')
    expect(active).toHaveLength(1)
    expect(active[0].getAttribute('data-index')).toBe('2')
  })

  it('в контейнере нет кнопок действий — они живут в панели', () => {
    const { container } = render(
      <VideoScroller items={makeItems(3)} activeIndex={0} onActiveChange={vi.fn()} />
    )

    expect(container.querySelector('[aria-label="Нравится"]')).toBeNull()
    expect(container.querySelector('[data-testid="action-rail"]')).toBeNull()
    expect(container.querySelector('[data-testid="info-panel"]')).toBeNull()
  })

  it('скролл сообщает новый активный индекс с учётом зазора', () => {
    const onActiveChange = vi.fn()
    const { container } = render(
      <VideoScroller items={makeItems(5)} activeIndex={0} onActiveChange={onActiveChange} />
    )

    const scroller = container.querySelector('[data-testid="feed-scroller"]') as HTMLDivElement
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 800 })
    mockSlideOffsets(container)

    // Позиция третьей карточки: 2 * (800 + 16)
    scroller.scrollTop = 1632
    fireEvent.scroll(scroller)

    expect(onActiveChange).toHaveBeenCalledWith(2)
  })
})

describe('VideoScroller — навигация', () => {
  let consoleError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    consoleError.mockRestore()
  })

  it('прокручивает к слайду, не переключая активный индекс раньше скролла', () => {
    const scrollTo = vi.fn()
    const onActiveChange = vi.fn()
    const scrollRef = { current: null as ((i: number) => void) | null }

    const { container } = render(
      <VideoScroller
        items={makeItems(5)}
        activeIndex={0}
        onActiveChange={onActiveChange}
        scrollToRef={scrollRef}
      />
    )

    const scroller = container.querySelector('[data-testid="feed-scroller"]') as HTMLDivElement
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo
    mockSlideOffsets(container)

    scrollRef.current?.(1)

    // Цель — фактическая позиция карточки: высота слайда + зазор
    expect(scrollTo).toHaveBeenCalledWith({ top: 816, behavior: 'smooth' })
    // Активный слайд и панель меняются только по фактической позиции скролла:
    // иначе панель успевает мигнуть новым видео и вернуться назад.
    expect(onActiveChange).not.toHaveBeenCalled()
  })
})
