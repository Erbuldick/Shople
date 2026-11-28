'use client'

import { useEffect } from 'react'

export interface FeedHotkeyHandlers {
  onNext?: () => void
  onPrev?: () => void
  onToggleMute?: () => void
  onTogglePlay?: () => void
  enabled?: boolean
}

/** Не перехватываем ввод текста и системные сочетания. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true
  // jsdom не реализует isContentEditable — проверяем атрибут и ближайшего родителя
  if (target.isContentEditable) return true
  return target.closest('[contenteditable="true"], [contenteditable=""], input, textarea, select') !== null
}

/**
 * Горячие клавиши ленты:
 *   Space          — пауза / воспроизведение,
 *   ↓ / PageDown   — следующее видео,
 *   ↑ / PageUp     — предыдущее,
 *   M              — звук.
 */
export function useFeedHotkeys({
  onNext,
  onPrev,
  onToggleMute,
  onTogglePlay,
  enabled = true,
}: FeedHotkeyHandlers) {
  useEffect(() => {
    if (!enabled) return

    const handleKeyDown = (event: KeyboardEvent) => {
      // Модификаторы оставляем браузеру и системе
      if (event.ctrlKey || event.metaKey || event.altKey) return
      if (isTypingTarget(event.target)) return

      switch (event.key) {
        case ' ':
        case 'Spacebar':
          event.preventDefault()
          onTogglePlay?.()
          break
        case 'ArrowDown':
        case 'PageDown':
          event.preventDefault()
          onNext?.()
          break
        case 'ArrowUp':
        case 'PageUp':
          event.preventDefault()
          onPrev?.()
          break
        case 'm':
        case 'M':
        case 'ь':
        case 'Ь':
          event.preventDefault()
          onToggleMute?.()
          break
        default:
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled, onNext, onPrev, onToggleMute, onTogglePlay])
}
