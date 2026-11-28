'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

const STORAGE_KEY = 'shople:feed:muted'

/**
 * Глобальное состояние звука ленты.
 *
 * Одно значение на всю ленту: при переключении видео звук не сбрасывается.
 * Настройка переживает перезагрузку страницы, но сохраняется только при
 * явном действии пользователя — вынужденное отключение звука браузером
 * (autoplay policy) не должно затирать выбор.
 */
export interface FeedSound {
  muted: boolean
  /** Переключить звук (явное действие пользователя — сохраняется). */
  toggleMute: () => void
  /** Установить звук; persist=false — не трогать сохранённую настройку. */
  setMuted: (next: boolean, options?: { persist?: boolean }) => void
}

export function useFeedSound(): FeedSound {
  // На сервере и до гидратации localStorage недоступен — стартуем со звука
  const [muted, setMutedState] = useState(false)
  const hydratedRef = useRef(false)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored === '1') setMutedState(true)
      else if (stored === '0') setMutedState(false)
    } catch {
      // localStorage недоступен — работаем без сохранения
    }
    hydratedRef.current = true
  }, [])

  const setMuted = useCallback((next: boolean, options?: { persist?: boolean }) => {
    setMutedState(next)

    if (options?.persist === false) return
    // До гидратации не пишем: иначе затрём сохранённое значение дефолтом
    if (!hydratedRef.current) return

    try {
      localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
    } catch {
      // игнорируем
    }
  }, [])

  const toggleMute = useCallback(() => {
    setMutedState((prev) => {
      const next = !prev
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        // игнорируем
      }
      return next
    })
  }, [])

  return { muted, toggleMute, setMuted }
}

export { STORAGE_KEY as FEED_SOUND_STORAGE_KEY }
