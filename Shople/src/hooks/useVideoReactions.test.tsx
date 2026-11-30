import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

const mocks = vi.hoisted(() => ({
  likeVideo: vi.fn(),
  saveVideo: vi.fn(),
  requireUser: vi.fn(),
  trackEvent: vi.fn(),
}))

vi.mock('@/lib/api/social', () => ({
  likeVideo: mocks.likeVideo,
  saveVideo: mocks.saveVideo,
}))

vi.mock('@/lib/auth/client-session', () => ({
  requireUser: mocks.requireUser,
}))

vi.mock('@/lib/analytics', () => ({ trackEvent: mocks.trackEvent }))

import { useVideoReactions } from './useVideoReactions'

const item = { id: 'v1', likeCount: 10, saveCount: 3, isLiked: false, isSaved: false }

describe('useVideoReactions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireUser.mockResolvedValue(true)
    mocks.likeVideo.mockResolvedValue({ liked: true, count: 11 })
    mocks.saveVideo.mockResolvedValue({ saved: true, count: 4 })
  })

  it('оптимистично ставит лайк и принимает ответ сервера', async () => {
    const { result } = renderHook(() => useVideoReactions(item))

    await act(async () => {
      await result.current.toggleLike()
    })

    expect(mocks.likeVideo).toHaveBeenCalledWith('v1')
    expect(result.current.liked).toBe(true)
    expect(result.current.likeCount).toBe(11)
    expect(mocks.trackEvent).toHaveBeenCalledWith('v1', 'video_liked')
  })

  it('откатывает лайк при ошибке', async () => {
    mocks.likeVideo.mockRejectedValue(new Error('network'))
    const { result } = renderHook(() => useVideoReactions(item))

    await act(async () => {
      await result.current.toggleLike()
    })

    expect(result.current.liked).toBe(false)
    expect(result.current.likeCount).toBe(10)
  })

  it('не отправляет второй запрос при повторном клике', async () => {
    let resolveLike: (value: unknown) => void = () => {}
    mocks.likeVideo.mockImplementation(
      () => new Promise((resolve) => { resolveLike = resolve })
    )

    const { result } = renderHook(() => useVideoReactions(item))

    act(() => {
      void result.current.toggleLike()
      void result.current.toggleLike()
    })

    await waitFor(() => expect(mocks.likeVideo).toHaveBeenCalledTimes(1))

    await act(async () => {
      resolveLike({ liked: true, count: 11 })
    })

    expect(mocks.likeVideo).toHaveBeenCalledTimes(1)
  })

  it('не ставит лайк гостю, а отправляет на вход', async () => {
    mocks.requireUser.mockResolvedValue(false)
    const { result } = renderHook(() => useVideoReactions(item))

    await act(async () => {
      await result.current.toggleLike()
    })

    expect(mocks.likeVideo).not.toHaveBeenCalled()
    expect(result.current.liked).toBe(false)
  })

  it('игнорирует ответ по видео, с которого уже ушли', async () => {
    let resolveLike: (value: unknown) => void = () => {}
    mocks.likeVideo.mockImplementation(
      () => new Promise((resolve) => { resolveLike = resolve })
    )

    const { result, rerender } = renderHook(
      (props: typeof item) => useVideoReactions(props),
      { initialProps: item }
    )

    act(() => {
      void result.current.toggleLike()
    })

    // Перелистнули на другое видео, пока запрос ещё летел
    rerender({ id: 'v2', likeCount: 5, saveCount: 1, isLiked: false, isSaved: false })
    expect(result.current.likeCount).toBe(5)

    await act(async () => {
      resolveLike({ liked: true, count: 999 })
    })

    // Счётчик нового видео не должен получить 999
    expect(result.current.likeCount).toBe(5)
    expect(result.current.liked).toBe(false)
  })

  it('синхронизируется с новыми данными того же видео', async () => {
    const { result, rerender } = renderHook(
      (props: typeof item) => useVideoReactions(props),
      { initialProps: item }
    )

    rerender({ ...item, isLiked: true, likeCount: 7 })

    await waitFor(() => expect(result.current.liked).toBe(true))
    expect(result.current.likeCount).toBe(7)
  })

  it('сохраняет видео и считает счётчик', async () => {
    const { result } = renderHook(() => useVideoReactions(item))

    await act(async () => {
      await result.current.toggleSave()
    })

    expect(mocks.saveVideo).toHaveBeenCalledWith('v1')
    expect(result.current.saved).toBe(true)
    expect(result.current.saveCount).toBe(4)
    expect(mocks.trackEvent).toHaveBeenCalledWith('v1', 'video_saved')
  })
})
