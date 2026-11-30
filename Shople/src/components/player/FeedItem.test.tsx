import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  registerView: vi.fn(),
  likeVideo: vi.fn(),
  saveVideo: vi.fn(),
  requireUser: vi.fn(),
  trackEvent: vi.fn(),
}))

vi.mock('@/lib/api/views', () => ({ registerView: mocks.registerView }))
vi.mock('@/lib/api/social', () => ({
  likeVideo: mocks.likeVideo,
  saveVideo: mocks.saveVideo,
}))
vi.mock('@/lib/auth/client-session', () => ({ requireUser: mocks.requireUser }))
vi.mock('@/lib/analytics', () => ({ trackEvent: mocks.trackEvent }))

// Плеер и панель в этом тесте не нужны
vi.mock('./HlsPlayer', () => ({
  default: () => <div data-testid="hls-player" />,
}))
vi.mock('@/components/feed/InfoPanel', () => ({
  default: () => <div data-testid="info-panel" />,
}))

import FeedItem from './FeedItem'

const baseProps = {
  id: 'v1',
  title: 'Видео',
  hlsUrl: 'https://cdn/v1.mp4',
  isActive: false,
  onVisible: vi.fn(),
  onHidden: vi.fn(),
  authorId: 'a1',
  authorName: 'Аня',
  description: 'Описание',
  viewCount: 1,
  products: [],
  likeCount: 0,
  saveCount: 0,
  commentCount: 0,
}

describe('FeedItem', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue(true)
  })

  it('учитывает просмотр активного слайда', async () => {
    const { rerender } = render(<FeedItem {...baseProps} isActive={false} />)

    expect(mocks.registerView).not.toHaveBeenCalled()

    rerender(<FeedItem {...baseProps} isActive />)

    await waitFor(() => expect(mocks.registerView).toHaveBeenCalledWith('v1'))
    expect(mocks.registerView).toHaveBeenCalledTimes(1)
  })

  it('правильно склоняет «просмотр»', () => {
    const { rerender } = render(<FeedItem {...baseProps} viewCount={1} />)
    expect(screen.getByText(/1 просмотр$/)).toBeInTheDocument()

    rerender(<FeedItem {...baseProps} viewCount={3} />)
    expect(screen.getByText(/3 просмотра$/)).toBeInTheDocument()

    rerender(<FeedItem {...baseProps} viewCount={11} />)
    expect(screen.getByText(/11 просмотров$/)).toBeInTheDocument()
  })

  it('открывает комментарии мобильной кнопкой', async () => {
    const onCommentsRequest = vi.fn()
    render(<FeedItem {...baseProps} onCommentsRequest={onCommentsRequest} />)

    // Кнопка-пилюля под видео (у иконки в рейле своя подпись)
    fireEvent.click(screen.getByRole('button', { name: /💬 Комментарии/i }))

    await waitFor(() => expect(onCommentsRequest).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByTestId('info-panel')).toBeInTheDocument())
  })
})
