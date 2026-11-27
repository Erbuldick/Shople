import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import VideoThumb from './VideoThumb'

const play = vi.fn().mockResolvedValue(undefined)
const pause = vi.fn()

beforeEach(() => {
  play.mockClear()
  pause.mockClear()

  Object.defineProperty(HTMLMediaElement.prototype, 'play', {
    configurable: true,
    value: play,
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
    configurable: true,
    value: pause,
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
    configurable: true,
    writable: true,
    value: 5,
  })
})

describe('VideoThumb', () => {
  it('показывает poster, если он передан', () => {
    const { container } = render(
      <VideoThumb src="https://cdn/video.mp4" poster="https://cdn/poster.jpg" title="Видео" />
    )

    const img = container.querySelector('img')
    expect(img?.getAttribute('src')).toBe('https://cdn/poster.jpg')
  })

  it('показывает букву, если нет ни poster, ни видео', () => {
    render(<VideoThumb title="Заголовок" />)
    expect(screen.getByText('З')).toBeTruthy()
  })

  it('рендерит <video> с muted/loop/playsInline', () => {
    const { container } = render(<VideoThumb src="https://cdn/video.mp4" title="Видео" />)
    const video = container.querySelector('video') as HTMLVideoElement

    expect(video).toBeTruthy()
    expect(video.muted).toBe(true)
    expect(video.loop).toBe(true)
    expect(video.getAttribute('playsinline')).not.toBeNull()
  })

  it('при hoverPlay запускает видео при наведении и ставит паузу при уходе', async () => {
    const { container } = render(
      <VideoThumb src="https://cdn/video.mp4" title="Видео" hoverPlay />
    )
    const wrapper = container.firstElementChild as HTMLElement

    await act(async () => {
      fireEvent.mouseEnter(wrapper)
    })
    expect(play).toHaveBeenCalled()

    await act(async () => {
      fireEvent.mouseLeave(wrapper)
    })
    expect(pause).toHaveBeenCalled()
    expect((container.querySelector('video') as HTMLVideoElement).currentTime).toBe(0)
  })

  it('в управляемом режиме слушается prop playing', async () => {
    const { container, rerender } = render(
      <VideoThumb src="https://cdn/video.mp4" title="Видео" playing={false} />
    )

    expect(pause).toHaveBeenCalled()

    await act(async () => {
      rerender(<VideoThumb src="https://cdn/video.mp4" title="Видео" playing />)
    })
    expect(play).toHaveBeenCalled()

    // В управляемом режиме hover игнорируется
    play.mockClear()
    await act(async () => {
      fireEvent.mouseEnter(container.firstElementChild as HTMLElement)
    })
    expect(play).not.toHaveBeenCalled()
  })
})
