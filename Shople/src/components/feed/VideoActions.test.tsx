import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import VideoActions from './VideoActions'

const mocks = vi.hoisted(() => ({
  likeVideo: vi.fn(),
  saveVideo: vi.fn(),
  trackEvent: vi.fn(),
}))

vi.mock('@/lib/api/social', () => ({
  likeVideo: mocks.likeVideo,
  saveVideo: mocks.saveVideo,
}))

vi.mock('@/lib/analytics', () => ({ trackEvent: mocks.trackEvent }))

vi.mock('@/lib/supabase/client', () => ({
  createBrowserClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
  }),
}))

const item = {
  id: 'v1',
  likeCount: 10,
  saveCount: 2,
  isLiked: false,
  isSaved: false,
}

const baseProps = {
  item,
  commentCount: 0,
  muted: false,
  onToggleMute: vi.fn(),
  onShare: vi.fn(),
  onReport: vi.fn(),
  onComments: vi.fn(),
}

describe('VideoActions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.likeVideo.mockResolvedValue({ liked: true, count: 11 })
    mocks.saveVideo.mockResolvedValue({ saved: true, count: 3 })
  })

  it('рендерит столбец кнопок', () => {
    render(<VideoActions {...baseProps} />)

    expect(screen.getByTestId('action-rail')).toBeInTheDocument()
    expect(screen.getByLabelText('Нравится')).toBeInTheDocument()
  })

  it('оптимистично увеличивает лайк и синхронизирует с сервером', async () => {
    render(<VideoActions {...baseProps} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Нравится'))
    })

    await waitFor(() => expect(mocks.likeVideo).toHaveBeenCalledWith('v1'))
    expect(screen.getByText('11')).toBeInTheDocument()
  })

  it('переключает на вкладку комментариев через onComments', () => {
    const onComments = vi.fn()
    render(<VideoActions {...baseProps} onComments={onComments} />)

    fireEvent.click(screen.getByLabelText('Комментарии'))

    expect(onComments).toHaveBeenCalled()
  })

  it('не запускает второй запрос лайка при быстрых кликах', async () => {
    render(<VideoActions {...baseProps} />)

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

    render(<VideoActions {...baseProps} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Нравится'))
    })

    await waitFor(() => expect(mocks.likeVideo).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText('10')).toBeInTheDocument())
  })

  it('сохраняет видео', async () => {
    render(<VideoActions {...baseProps} />)

    await act(async () => {
      fireEvent.click(screen.getByLabelText('Сохранить'))
    })

    await waitFor(() => expect(mocks.saveVideo).toHaveBeenCalledWith('v1'))
  })

  it('переключает звук через onToggleMute', () => {
    const onToggleMute = vi.fn()
    render(<VideoActions {...baseProps} onToggleMute={onToggleMute} />)

    fireEvent.click(screen.getByLabelText('Выключить звук'))

    expect(onToggleMute).toHaveBeenCalled()
  })

  it('показывает состояние выключенного звука', () => {
    render(<VideoActions {...baseProps} muted />)

    expect(screen.getByLabelText('Включить звук')).toBeInTheDocument()
  })

  it('показывает переданный счётчик комментариев', () => {
    render(<VideoActions {...baseProps} commentCount={7} />)

    expect(screen.getByText('7')).toBeInTheDocument()
  })

  it('синхронизирует состояние при смене видео без перемонтирования', () => {
    const { rerender } = render(<VideoActions {...baseProps} />)
    expect(screen.getByText('10')).toBeInTheDocument()

    // Новое видео: лайк уже стоит, счётчики другие
    rerender(
      <VideoActions
        {...baseProps}
        item={{ id: 'v2', likeCount: 42, saveCount: 5, isLiked: true, isSaved: true }}
      />
    )

    expect(screen.getByText('42')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
    // Кнопка лайка отражает isLiked нового видео
    const like = screen.getByLabelText('Нравится')
    expect(like.className).toContain('group')
  })
})
