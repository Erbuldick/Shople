import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import { useVideoVisibility } from './useVideoVisibility'

let lastCallback: IntersectionObserverCallback | null = null
let disconnectSpy: ReturnType<typeof vi.fn>
let observerCount = 0

/** Минимальная реализация IntersectionObserver для jsdom. */
class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null
  readonly rootMargin: string = ''
  readonly thresholds: ReadonlyArray<number> = []

  constructor(callback: IntersectionObserverCallback) {
    observerCount++
    lastCallback = callback
  }

  observe(): void {}
  unobserve(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
  disconnect(): void {
    disconnectSpy()
  }
}

function Video({ onVisible, onHidden }: { onVisible: () => void; onHidden: () => void }) {
  const { ref, isVisible } = useVideoVisibility(onVisible, onHidden)
  return <div ref={ref} data-testid="video" data-visible={String(isVisible)} />
}

function emitIntersection(isIntersecting: boolean) {
  const callback = lastCallback
  if (!callback) throw new Error('IntersectionObserver ещё не создан')

  act(() => {
    callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      {} as IntersectionObserver
    )
  })
}

describe('useVideoVisibility', () => {
  beforeEach(() => {
    lastCallback = null
    observerCount = 0
    disconnectSpy = vi.fn()
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('создаёт наблюдатель и стартует со скрытого состояния', () => {
    render(<Video onVisible={vi.fn()} onHidden={vi.fn()} />)

    expect(lastCallback).not.toBeNull()
    expect(screen.getByTestId('video')).toHaveAttribute('data-visible', 'false')
  })

  it('вызывает onVisible при появлении в кадре', () => {
    const onVisible = vi.fn()
    render(<Video onVisible={onVisible} onHidden={vi.fn()} />)

    emitIntersection(true)

    expect(onVisible).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('video')).toHaveAttribute('data-visible', 'true')
  })

  it('вызывает onHidden при уходе из кадра', () => {
    const onHidden = vi.fn()
    render(<Video onVisible={vi.fn()} onHidden={onHidden} />)

    emitIntersection(true)
    emitIntersection(false)

    expect(onHidden).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('video')).toHaveAttribute('data-visible', 'false')
  })

  it('не дублирует onVisible при повторных срабатываниях', () => {
    const onVisible = vi.fn()
    render(<Video onVisible={onVisible} onHidden={vi.fn()} />)

    emitIntersection(true)
    emitIntersection(true)

    expect(onVisible).toHaveBeenCalledTimes(1)
  })

  it('не дублирует onHidden, если элемент и так скрыт', () => {
    const onHidden = vi.fn()
    render(<Video onVisible={vi.fn()} onHidden={onHidden} />)

    emitIntersection(false)

    expect(onHidden).not.toHaveBeenCalled()
  })

  it('отключает наблюдатель при размонтировании', () => {
    const { unmount } = render(<Video onVisible={vi.fn()} onHidden={vi.fn()} />)

    unmount()

    expect(disconnectSpy).toHaveBeenCalled()
  })

  it('не пересоздаёт наблюдатель при новых колбэках', () => {
    const { rerender } = render(<Video onVisible={vi.fn()} onHidden={vi.fn()} />)
    expect(observerCount).toBe(1)

    rerender(<Video onVisible={vi.fn()} onHidden={vi.fn()} />)

    // Пересоздание наблюдателя на каждый ререндер дёргало видео
    expect(observerCount).toBe(1)
  })

  it('после ререндера вызывает актуальный колбэк', () => {
    const first = vi.fn()
    const second = vi.fn()

    const { rerender } = render(<Video onVisible={first} onHidden={vi.fn()} />)
    rerender(<Video onVisible={second} onHidden={vi.fn()} />)

    emitIntersection(true)

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('не создаёт наблюдатель без привязанного элемента', () => {
    function WithoutRef() {
      useVideoVisibility(vi.fn(), vi.fn())
      return <div data-testid="empty" />
    }

    render(<WithoutRef />)

    expect(lastCallback).toBeNull()
  })
})
