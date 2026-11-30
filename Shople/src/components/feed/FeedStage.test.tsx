import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import FeedStage from './FeedStage'
import type { FeedItemData } from '@/types'

vi.mock('./VideoScroller', () => ({
  default: ({
    items,
    activeIndex,
    onActiveChange,
  }: {
    items: FeedItemData[]
    activeIndex: number
    onActiveChange: (index: number) => void
  }) => (
    <div data-testid="video-scroller">
      {items.map((item, i) => (
        <div key={item.id} data-active={i === activeIndex} data-testid={`slide-${item.id}`} />
      ))}
      <button data-testid="feed-next" onClick={() => onActiveChange(1)}>
        next
      </button>
    </div>
  ),
}))

vi.mock('./VideoActions', () => ({
  default: ({ item }: { item: { id: string } }) => (
    <div data-testid="video-actions">{item.id}</div>
  ),
}))

vi.mock('./InfoPanel', () => ({
  default: ({
    authorName,
    videoId,
    activeTab,
  }: {
    authorName?: string | null
    videoId: string
    activeTab: string
  }) => (
    <div data-testid="info-panel">
      <span data-testid="panel-video">{videoId}</span>
      <span data-testid="panel-author">{authorName}</span>
      <span data-testid="panel-tab">{activeTab}</span>
    </div>
  ),
}))

vi.mock('@/components/ui/ReportModal', () => ({
  default: () => null,
}))

const sound = vi.hoisted(() => ({
  muted: false,
  setMuted: vi.fn(),
  toggleMute: vi.fn(),
}))

vi.mock('@/hooks/useFeedSound', () => ({
  useFeedSound: () => ({ muted: sound.muted, setMuted: sound.setMuted, toggleMute: sound.toggleMute }),
}))

function makeItems(count: number): FeedItemData[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `video-${i}`,
    title: `Видео ${i}`,
    authorName: `Автор ${i}`,
    hlsUrl: `https://example.com/${i}.mp4`,
    products: [],
    likeCount: 0,
    saveCount: 0,
    commentCount: 0,
    isLiked: false,
    isSaved: false,
  }))
}

describe('FeedStage', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  it('рендерит скроллер видео и панель', () => {
    render(<FeedStage items={makeItems(3)} />)

    expect(screen.getByTestId('video-scroller')).toBeInTheDocument()
    expect(screen.getByTestId('video-actions')).toBeInTheDocument()
    expect(screen.getByTestId('info-panel')).toBeInTheDocument()
  })

  it('панель одна на всю ленту, а не на каждый слайд', () => {
    render(<FeedStage items={makeItems(5)} />)

    expect(screen.getAllByTestId('video-actions')).toHaveLength(1)
    expect(screen.getAllByTestId('info-panel')).toHaveLength(1)
    expect(screen.getAllByTestId('video-scroller')).toHaveLength(1)
  })

  it('панель показывает первое видео при старте', () => {
    render(<FeedStage items={makeItems(3)} />)

    expect(screen.getByTestId('panel-video')).toHaveTextContent('video-0')
    expect(screen.getByTestId('panel-author')).toHaveTextContent('Автор 0')
  })

  it('выбирает вкладку по новому видео сразу, без промежуточного рендера', () => {
    const items = makeItems(2)
    items[0].products = [
      {
        id: 'p1',
        title: 'Товар',
        price: '100 ₽',
        imageUrl: '',
        deeplink: 'https://ozon.ru/product/1',
      },
    ]

    render(<FeedStage items={items} />)
    expect(screen.getByTestId('panel-tab')).toHaveTextContent('products')

    fireEvent.click(screen.getByTestId('feed-next'))

    // У второго видео товаров нет — вкладка должна стать «Комментарии»
    // тем же рендером, без кадра с «Товаров пока нет».
    expect(screen.getByTestId('panel-video')).toHaveTextContent('video-1')
    expect(screen.getByTestId('panel-tab')).toHaveTextContent('comments')
  })

  it('подгружает следующую страницу у конца ленты', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: [...makeItems(3).map((i) => ({ ...i, id: `${i.id}-next` }))], nextOffset: null }),
    })

    render(<FeedStage items={makeItems(3)} initialNextOffset={3} />)

    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/feed?sort=recent&offset=3'))
    await waitFor(() => expect(screen.getByTestId('slide-video-2-next')).toBeInTheDocument())
  })

  it('не подгружает, если nextOffset = null', async () => {
    render(<FeedStage items={makeItems(3)} initialNextOffset={null} />)

    await new Promise((r) => setTimeout(r, 30))
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('не дублирует уже загруженные видео', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ items: makeItems(3), nextOffset: null }),
    })

    const { container } = render(<FeedStage items={makeItems(3)} initialNextOffset={3} />)

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 30))

    expect(container.querySelectorAll('[data-testid^="slide-"]')).toHaveLength(3)
  })

  it('останавливается при ошибке сети', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) })

    render(<FeedStage items={makeItems(3)} initialNextOffset={3} />)

    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 30))

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
