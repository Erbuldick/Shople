import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useFeedHotkeys } from './useFeedHotkeys'

function press(key: string, options: Partial<KeyboardEventInit> = {}, target?: HTMLElement) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
  if (target) target.dispatchEvent(event)
  else window.dispatchEvent(event)
  return event
}

describe('useFeedHotkeys', () => {
  const handlers = {
    onNext: vi.fn(),
    onPrev: vi.fn(),
    onToggleMute: vi.fn(),
    onTogglePlay: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('Space переключает воспроизведение', () => {
    renderHook(() => useFeedHotkeys(handlers))

    press(' ')

    expect(handlers.onTogglePlay).toHaveBeenCalledTimes(1)
  })

  it('стрелки листают ленту', () => {
    renderHook(() => useFeedHotkeys(handlers))

    press('ArrowDown')
    press('ArrowUp')

    expect(handlers.onNext).toHaveBeenCalledTimes(1)
    expect(handlers.onPrev).toHaveBeenCalledTimes(1)
  })

  it('PageDown / PageUp тоже листают', () => {
    renderHook(() => useFeedHotkeys(handlers))

    press('PageDown')
    press('PageUp')

    expect(handlers.onNext).toHaveBeenCalledTimes(1)
    expect(handlers.onPrev).toHaveBeenCalledTimes(1)
  })

  it('M переключает звук (латиница и кириллица)', () => {
    renderHook(() => useFeedHotkeys(handlers))

    press('m')
    press('ь')

    expect(handlers.onToggleMute).toHaveBeenCalledTimes(2)
  })

  it('не срабатывает при вводе в input', () => {
    renderHook(() => useFeedHotkeys(handlers))

    const input = document.createElement('input')
    document.body.appendChild(input)
    press(' ', {}, input)

    expect(handlers.onTogglePlay).not.toHaveBeenCalled()
    input.remove()
  })

  it('не срабатывает в textarea и contenteditable', () => {
    renderHook(() => useFeedHotkeys(handlers))

    const textarea = document.createElement('textarea')
    document.body.appendChild(textarea)
    press('ArrowDown', {}, textarea)

    const editable = document.createElement('div')
    editable.setAttribute('contenteditable', 'true')
    document.body.appendChild(editable)
    press('m', {}, editable)

    expect(handlers.onNext).not.toHaveBeenCalled()
    expect(handlers.onToggleMute).not.toHaveBeenCalled()

    textarea.remove()
    editable.remove()
  })

  it('игнорирует сочетания с модификаторами', () => {
    renderHook(() => useFeedHotkeys(handlers))

    press('ArrowDown', { ctrlKey: true })
    press(' ', { metaKey: true })
    press('m', { altKey: true })

    expect(handlers.onNext).not.toHaveBeenCalled()
    expect(handlers.onTogglePlay).not.toHaveBeenCalled()
    expect(handlers.onToggleMute).not.toHaveBeenCalled()
  })

  it('не вешает обработчик при enabled = false', () => {
    renderHook(() => useFeedHotkeys({ ...handlers, enabled: false }))

    press('ArrowDown')

    expect(handlers.onNext).not.toHaveBeenCalled()
  })

  it('снимает обработчик при размонтировании', () => {
    const { unmount } = renderHook(() => useFeedHotkeys(handlers))
    unmount()

    press('ArrowDown')

    expect(handlers.onNext).not.toHaveBeenCalled()
  })

  it('предотвращает прокрутку страницы стрелками', () => {
    renderHook(() => useFeedHotkeys(handlers))

    const event = press('ArrowDown')

    expect(event.defaultPrevented).toBe(true)
  })
})
