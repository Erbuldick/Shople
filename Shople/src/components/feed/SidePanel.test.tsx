import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import SidePanel from './SidePanel'

const mocks = vi.hoisted(() => ({
  likeVideo: vi.fn(),
  saveVideo: vi.fn(),
  trackEvent: vi.fn(),
  fetchComments: vi.fn(),
}))

vi.mock('@/lib/api/social', () => ({
  likeVideo: mocks.likeVideo,
  saveVideo: mocks.saveVideo,
}))

vi.mock('@/lib/analytics', () => ({ trackEvent: mocks.trackEvent }))

vi.mock('@/lib/api/comments', () => ({
  fetchComments: mocks.fetchComments,
  postComment: vi.fn(),
  deleteComment: vi.fn(),
  getUserProfile: vi.fn(async () => ({ id: 'u1' })),
}))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  }),
}))

vi.mock('@/components/social/FollowButton', () => ({
  default: () => <button data-testid="follow-button">Подписаться</button>,
}))

const item = {
  id: 'v1',
  authorId: 'author-1',
  authorName: 'Аня',
  authorUsername: 'anya',
  authorAvatar: null,
  products: [
    {
      id: 'p1',
      title: 'Кроссовки',
      price: '2 990 ₽',
      imageUrl: '',
      deeplink: 'https://ozon.ru/product/1',
      marketplace: 'ozon' as const,
      productId: '1',
    },
  ],
  likeCount: 10,
  saveCount: 2,
  commentCount: 0,
  isLiked: false,
  isSaved: false,
}

const baseProps = {
  item,
  muted: false,
  onToggleMute: vi.fn(),
  onShare: vi.fn(),
  onReport: vi.fn(),
}

describe('SidePanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.likeVideo.mockResolvedValue({ liked: true, count: 11 })
    mocks.saveVideo.mockResolvedValue({ saved: true, count: 3 })
    mocks.fetchComments.mockResolvedValue([])
  })

  it('рендерит рейл кнопок и информацию об авторе', () => {
    render(<SidePanel {...baseProps} />)

    expect(screen.getByTestId('action-rail')).toBeInTheDocument()
    expect(screen.getByText('Аня')).toBeInTheDocument()
    expect(screen.getByText('Кроссовки')).toBeInTheDocument()
  })

  it('оптимистично увеличивает лайк и синхронизирует с сервером', async () => {
    render(<SidePanel {...baseProps} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Нравится'))
    })

    await waitFor(() => expect(mocks.likeVideo).toHaveBeenCalledWith('v1'))
    expect(screen.getByText('11')).toBeInTheDocument()
  })

  it('переключает на вкладку комментариев по кнопке рейла', async () => {
    render(<SidePanel {...baseProps} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Комментарии'))
    })

    await waitFor(() =>
      expect(screen.getByRole('tab', { name: 'Комментарии' })).toHaveAttribute(
        'aria-selected',
        'true'
      )
    )
  })

  it('не запускает второй запрос лайка при быстрых кликах', async () => {
    render(<SidePanel {...baseProps} />)

    const like = screen.getByLabelText('Нравится')
    await act(async () => {
      fireEvent.click(like)
      fireEvent.click(like)
      fireEvent.click(like)
    })

    await waitFor(() => expect(mocks.likeVideo).toHaveBeenCalled())
    expect(mocks.likeVideo).toHaveBeenCalledTimes(1)
  })

  it('откатывает лайк при ошибке сервера', async () => {
    mocks.likeVideo.mockRejectedValue(new Error('network'))

    render(<SidePanel {...baseProps} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Нравится'))
    })

    await waitFor(() => expect(mocks.likeVideo).toHaveBeenCalled())
    // Счётчик вернулся к исходному значению
    await waitFor(() => expect(screen.getByText('10')).toBeInTheDocument())
  })

  it('сохраняет видео', async () => {
    render(<SidePanel {...baseProps} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Сохранить'))
    })

    await waitFor(() => expect(mocks.saveVideo).toHaveBeenCalledWith('v1'))
  })

  it('переключает звук через onToggleMute', () => {
    const onToggleMute = vi.fn()
    render(<SidePanel {...baseProps} onToggleMute={onToggleMute} />)

    fireEvent.click(screen.getByLabelText('Выключить звук'))

    expect(onToggleMute).toHaveBeenCalled()
  })

  it('показывает состояние выключенного звука', () => {
    render(<SidePanel {...baseProps} muted />)

    expect(screen.getByLabelText('Включить звук')).toBeInTheDocument()
  })
})
