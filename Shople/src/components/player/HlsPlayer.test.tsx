import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, waitFor, act } from '@testing-library/react'

// hls.js подменяем: важно, создаётся ли он для MP4
const hlsConstructor = vi.fn()

vi.mock('hls.js', () => {
  class HlsMock {
    static isSupported = () => true
    static Events = { MANIFEST_PARSED: 'manifest', ERROR: 'error' }
    static ErrorTypes = { NETWORK_ERROR: 'network', MEDIA_ERROR: 'media' }
    loadSource = vi.fn()
    attachMedia = vi.fn()
    on = vi.fn()
    destroy = vi.fn()
    startLoad = vi.fn()
    recoverMediaError = vi.fn()
    constructor(...args: unknown[]) {
      hlsConstructor(...args)
    }
  }
  return { default: HlsMock }
})

vi.mock('@/hooks/useVideoVisibility', () => ({
  useVideoVisibility: (onVisible: () => void) => ({
    ref: { current: null },
    isVisible: true,
  }),
}))

import HlsPlayer from './HlsPlayer'

// jsdom не реализует воспроизведение
beforeEach(() => {
  hlsConstructor.mockClear()
  Object.defineProperty(HTMLMediaElement.prototype, 'play', {
    configurable: true,
    value: vi.fn().mockResolvedValue(undefined),
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'pause', {
    configurable: true,
    value: vi.fn(),
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'load', {
    configurable: true,
    value: vi.fn(),
  })
  Object.defineProperty(HTMLMediaElement.prototype, 'muted', {
    configurable: true,
    writable: true,
    value: true,
  })
})

describe('HlsPlayer', () => {
  it('для MP4 не создаёт hls.js и ставит прямой src', async () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    await waitFor(() => {
      expect(video.getAttribute('src')).toBe('https://cdn.example.com/video.mp4')
    })
    expect(hlsConstructor).not.toHaveBeenCalled()
  })

  it('для .m3u8 подключает hls.js', async () => {
    render(<HlsPlayer hlsUrl="https://cdn.example.com/stream.m3u8" isActive onPlay={() => {}} />)

    await waitFor(() => {
      expect(hlsConstructor).toHaveBeenCalledTimes(1)
    })
  })

  it('не ставит src и не создаёт hls.js, пока слайд неактивен', async () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/stream.m3u8" isActive={false} onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    expect(video.getAttribute('src')).toBeNull()
    expect(hlsConstructor).not.toHaveBeenCalled()
  })

  it('снимает источник, когда слайд перестаёт быть активным', async () => {
    const { container, rerender } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    await waitFor(() => {
      expect(video.getAttribute('src')).toBe('https://cdn.example.com/video.mp4')
    })

    await act(async () => {
      rerender(
        <HlsPlayer
          hlsUrl="https://cdn.example.com/video.mp4"
          isActive={false}
          onPlay={() => {}}
        />
      )
    })

    expect(video.getAttribute('src')).toBeNull()
  })

  it('возвращает источник, когда слайд снова становится активным', async () => {
    const { container, rerender } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    await waitFor(() => {
      expect(video.getAttribute('src')).toBe('https://cdn.example.com/video.mp4')
    })

    await act(async () => {
      rerender(
        <HlsPlayer
          hlsUrl="https://cdn.example.com/video.mp4"
          isActive={false}
          onPlay={() => {}}
        />
      )
    })

    await act(async () => {
      rerender(
        <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
      )
    })

    await waitFor(() => {
      expect(video.getAttribute('src')).toBe('https://cdn.example.com/video.mp4')
    })
  })

  it('показывает кнопку Play на паузе и прячет при воспроизведении', async () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement

    await act(async () => {
      video.dispatchEvent(new Event('pause'))
    })
    await waitFor(() => {
      expect(container.querySelector('[aria-label="Включить звук"], [aria-label="Выключить звук"]')).toBeTruthy()
    })

    await act(async () => {
      video.dispatchEvent(new Event('playing'))
    })
    await waitFor(() => {
      expect(container.querySelector('[aria-label="Посмотреть видео"]')).toBeNull()
    })
  })

  it('оверлей паузы не затемняет кадр', async () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    await act(async () => {
      video.dispatchEvent(new Event('pause'))
    })

    // При переключении видео полупрозрачный слой выглядел как мигание —
    // оверлей должен быть без bg-black/*
    const overlays = Array.from(container.querySelectorAll('div')).filter((d) =>
      d.className.includes('absolute inset-0') && d.className.includes('items-center')
    )
    expect(overlays.length).toBeGreaterThan(0)
    for (const overlay of overlays) {
      expect(overlay.className).not.toMatch(/bg-black/)
    }
  })

  it('ручное выключение звука не сбрасывается кликом по странице', async () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    await act(async () => {
      video.dispatchEvent(new Event('playing'))
    })

    // Выключаем звук кнопкой
    const muteButton = container.querySelector('[aria-label="Выключить звук"]') as HTMLButtonElement
    await act(async () => {
      muteButton.click()
    })

    // Клик в любом месте страницы не должен возвращать звук
    await act(async () => {
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    })

    expect(video.muted).toBe(true)
    expect(container.querySelector('[aria-label="Включить звук"]')).toBeTruthy()
  })

  it('кнопка звука включает его обратно после выключения', async () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive onPlay={() => {}} />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    await act(async () => {
      video.dispatchEvent(new Event('playing'))
    })

    const mute = container.querySelector('[aria-label="Выключить звук"]') as HTMLButtonElement
    await act(async () => {
      mute.click()
    })
    expect(video.muted).toBe(true)

    const unmute = container.querySelector('[aria-label="Включить звук"]') as HTMLButtonElement
    await act(async () => {
      unmute.click()
    })

    expect(video.muted).toBe(false)
  })

  it('в controlled-режиме сообщает о смене звука наверх', async () => {
    const onMutedChange = vi.fn()
    const { container, rerender } = render(
      <HlsPlayer
        hlsUrl="https://cdn.example.com/video.mp4"
        isActive
        muted={false}
        onMutedChange={onMutedChange}
      />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    await act(async () => {
      video.dispatchEvent(new Event('playing'))
    })

    const mute = container.querySelector('[aria-label="Выключить звук"]') as HTMLButtonElement
    await act(async () => {
      mute.click()
    })

    expect(onMutedChange).toHaveBeenCalledWith(true, undefined)

    // Родитель применил новое состояние
    await act(async () => {
      rerender(
        <HlsPlayer
          hlsUrl="https://cdn.example.com/video.mp4"
          isActive
          muted={true}
          onMutedChange={onMutedChange}
        />
      )
    })

    expect(video.muted).toBe(true)
    expect(container.querySelector('[aria-label="Включить звук"]')).toBeTruthy()
  })

  it('в controlled-режиме подчиняется внешнему muted', async () => {
    const { container, rerender } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive muted={false} />
    )
    const video = container.querySelector('video') as HTMLVideoElement

    await act(async () => {
      rerender(<HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive muted={true} />)
    })

    expect(video.muted).toBe(true)
  })

  it('скрывает кнопку звука, когда она вынесена в панель', () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive hideMuteButton />
    )

    expect(container.querySelector('[aria-label="Выключить звук"]')).toBeNull()
    expect(container.querySelector('[aria-label="Включить звук"]')).toBeNull()
  })

  it('ставит постер, чтобы не мигать чёрным кадром', () => {
    const { container } = render(
      <HlsPlayer
        hlsUrl="https://cdn.example.com/video.mp4"
        isActive
        poster="https://cdn.example.com/thumb.jpg"
      />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    expect(video.getAttribute('poster')).toBe('https://cdn.example.com/thumb.jpg')
  })

  it('не ставит постер, если он не передан', () => {
    const { container } = render(
      <HlsPlayer hlsUrl="https://cdn.example.com/video.mp4" isActive />
    )

    const video = container.querySelector('video') as HTMLVideoElement
    expect(video.getAttribute('poster')).toBeNull()
  })
})
