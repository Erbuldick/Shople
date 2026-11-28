import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import PublicFeedContent from './PublicFeedContent'
import type { FeedItemData } from '@/types'

// FeedItem тяжёлый (плеер, панели) — для проверки окна рендера достаточно маркера
vi.mock('./FeedItem', () => ({
  default: ({ id }: { id: string }) => <div data-testid="feed-item">{id}</div>,
}))

vi.mock('@/lib/analytics', () => ({ trackEvent: vi.fn() }))
vi.mock('@/lib/api/views', () => ({ registerView: vi.fn() }))

function makeItems(count: number): FeedItemData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `video-${i}`,
    title: `Видео ${i}`,
    hlsUrl: `https://example.com/${i}.mp4`,
  }))
}

describe('PublicFeedContent — оконный рендер', () => {
  it('при 20 видео монтирует только активный слайд и соседей', () => {
    render(<PublicFeedContent items={makeItems(20)} activeIndex={0} setActiveIndex={vi.fn()} />)

    // Окно [−1, +1] от 0 → 2 элемента (индексы 0 и 1)
    const rendered = screen.getAllByTestId('feed-item')
    expect(rendered.length).toBeLessThanOrEqual(3)
    expect(rendered.length).toBe(2)
  })

  it('в середине списка монтирует три плеера', () => {
    render(<PublicFeedContent items={makeItems(20)} activeIndex={10} setActiveIndex={vi.fn()} />)

    expect(screen.getAllByTestId('feed-item')).toHaveLength(3)
  })

  it('на последнем видео монтирует два плеера', () => {
    render(<PublicFeedContent items={makeItems(20)} activeIndex={19} setActiveIndex={vi.fn()} />)

    expect(screen.getAllByTestId('feed-item')).toHaveLength(2)
  })

  it('сохраняет высоту слайдов заглушками (20 контейнеров в DOM)', () => {
    const { container } = render(
      <PublicFeedContent items={makeItems(20)} activeIndex={5} setActiveIndex={vi.fn()} />
    )

    // Скролл-снап требует, чтобы все слайды присутствовали в разметке
    const slides = container.querySelectorAll('.snap-start')
    expect(slides).toHaveLength(20)
  })
})

describe('PublicFeedContent — пагинация', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('подгружает следующую страницу у конца ленты', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: makeItems(5).map((i) => ({ ...i, id: `${i.id}-next` })), nextOffset: null }),
    })

    const { container } = render(
      <PublicFeedContent
        items={makeItems(20)}
        activeIndex={19}
        setActiveIndex={vi.fn()}
        initialNextOffset={20}
      />
    )

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith('/api/feed?sort=recent&offset=20')
    })

    await waitFor(() => {
      expect(container.querySelectorAll('.snap-start')).toHaveLength(25)
    })
  })

  it('не подгружает, если nextOffset = null', async () => {
    render(
      <PublicFeedContent
        items={makeItems(20)}
        activeIndex={19}
        setActiveIndex={vi.fn()}
        initialNextOffset={null}
      />
    )

    // Даём эффекту шанс выполниться
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('не подгружает, пока пользователь далеко от конца', async () => {
    render(
      <PublicFeedContent
        items={makeItems(20)}
        activeIndex={3}
        setActiveIndex={vi.fn()}
        initialNextOffset={20}
      />
    )

    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('не дублирует видео с теми же id', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: makeItems(2), nextOffset: null }),
    })

    const { container } = render(
      <PublicFeedContent
        items={makeItems(20)}
        activeIndex={19}
        setActiveIndex={vi.fn()}
        initialNextOffset={20}
      />
    )

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))

    // Все id уже были — новых слайдов не добавилось
    expect(container.querySelectorAll('.snap-start')).toHaveLength(20)
  })

  it('останавливается, если API вернул ошибку', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) })

    const { container } = render(
      <PublicFeedContent
        items={makeItems(20)}
        activeIndex={19}
        setActiveIndex={vi.fn()}
        initialNextOffset={20}
      />
    )

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))

    expect(container.querySelectorAll('.snap-start')).toHaveLength(20)
  })
})
