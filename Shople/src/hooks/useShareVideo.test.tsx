import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'

const mocks = vi.hoisted(() => ({ shareVideo: vi.fn() }))

vi.mock('@/lib/share', () => ({
  shareVideo: mocks.shareVideo,
  videoShareUrl: (id: string) => `https://shople.app/video/${id}`,
}))

import { useShareVideo } from './useShareVideo'

describe('useShareVideo', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    mocks.shareVideo.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('делится ссылкой и сообщает, что она скопирована', async () => {
    mocks.shareVideo.mockResolvedValue('copied')
    const { result } = renderHook(() => useShareVideo())

    await act(async () => {
      await result.current.share('v1', 'Видео')
    })

    expect(mocks.shareVideo).toHaveBeenCalledWith({
      url: 'https://shople.app/video/v1',
      title: 'Видео',
    })
    expect(result.current.notice).toBe('Ссылка скопирована')

    // Подсказка сама исчезает
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500)
    })
    expect(result.current.notice).toBeNull()
  })

  it('не показывает подсказку после системного шер-шита', async () => {
    mocks.shareVideo.mockResolvedValue('shared')
    const { result } = renderHook(() => useShareVideo())

    await act(async () => {
      await result.current.share('v1')
    })

    expect(result.current.notice).toBeNull()
  })

  it('сообщает, если поделиться не удалось', async () => {
    mocks.shareVideo.mockResolvedValue('unsupported')
    const { result } = renderHook(() => useShareVideo())

    await act(async () => {
      await result.current.share('v1')
    })

    expect(result.current.notice).toBe('Не удалось поделиться')
  })

  it('не дёргает состояние после размонтирования', async () => {
    mocks.shareVideo.mockResolvedValue('copied')
    const { result, unmount } = renderHook(() => useShareVideo())

    await act(async () => {
      await result.current.share('v1')
    })
    unmount()

    // Таймер очищен — исключений и предупреждений нет
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500)
    })
  })
})
