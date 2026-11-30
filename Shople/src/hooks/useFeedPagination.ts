'use client'

import { useEffect, useRef, useState } from 'react'
import type { FeedItemData } from '@/types'

/** За сколько слайдов до конца начинать подгрузку. */
export const PRELOAD_AHEAD = 3
/** Пауза перед повтором после сетевой/серверной ошибки. */
export const RETRY_DELAY_MS = 3000
/** Сколько раз пробуем, прежде чем считать, что дальше подгружать нечего. */
export const MAX_RETRIES = 3

interface FeedPageResponse {
  items?: FeedItemData[]
  nextOffset?: number | null
}

export interface UseFeedPaginationOptions {
  initialItems: FeedItemData[]
  initialNextOffset?: number | null
  sort: 'recent' | 'trending'
  /** Индекс активного слайда: подгрузка начинается у конца. */
  activeIndex: number
  preloadAhead?: number
  /** Пауза перед повтором (в тестах — маленькая). */
  retryDelayMs?: number
  /** Сколько раз пробуем, прежде чем сдаться. */
  maxRetries?: number
}

export interface UseFeedPaginationResult {
  items: FeedItemData[]
  /** Следующий offset или null, если лента закончилась. */
  nextOffset: number | null
  /** Уже были неудачные попытки — можно показать индикатор. */
  failed: boolean
}

/**
 * Постраничная подгрузка ленты.
 *
 * Вынесено из `FeedStage`: там же лежала вся логика скролла, панели и
 * горячих клавиш, а ошибка одной страницы навсегда выключала подгрузку —
 * `res.ok ? res.json() : null` попадало в ветку «лента закончилась».
 */
export function useFeedPagination({
  initialItems,
  initialNextOffset = null,
  sort,
  activeIndex,
  preloadAhead = PRELOAD_AHEAD,
  retryDelayMs = RETRY_DELAY_MS,
  maxRetries = MAX_RETRIES,
}: UseFeedPaginationOptions): UseFeedPaginationResult {
  const [items, setItems] = useState<FeedItemData[]>(initialItems)
  const [nextOffset, setNextOffset] = useState<number | null>(initialNextOffset)
  const [failed, setFailed] = useState(false)
  const [retryTick, setRetryTick] = useState(0)

  const loadingRef = useRef(false)
  const attemptsRef = useRef(0)
  const mountedRef = useRef(true)
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current)
        retryTimerRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (nextOffset === null) return
    if (activeIndex < items.length - preloadAhead) return
    if (loadingRef.current) return

    loadingRef.current = true

    const scheduleRetry = () => {
      if (!mountedRef.current) return
      attemptsRef.current += 1
      setFailed(true)

      if (attemptsRef.current >= maxRetries) return

      retryTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setRetryTick((tick) => tick + 1)
      }, retryDelayMs)
    }

    fetch(`/api/feed?sort=${sort}&offset=${nextOffset}`)
      .then((res) => (res.ok ? (res.json() as Promise<FeedPageResponse>) : null))
      .then((data) => {
        if (!mountedRef.current) return

        if (!data) {
          // Сервер ответил ошибкой — это не «конец ленты»
          scheduleRetry()
          return
        }

        if (!data.items?.length) {
          setNextOffset(null)
          return
        }

        attemptsRef.current = 0
        setFailed(false)

        setItems((prev) => {
          const seen = new Set(prev.map((item) => item.id))
          const fresh = (data.items ?? []).filter((item) => !seen.has(item.id))
          return fresh.length ? [...prev, ...fresh] : prev
        })
        setNextOffset(data.nextOffset ?? null)
      })
      .catch(() => {
        // Сеть недоступна — повторим позже
        scheduleRetry()
      })
      .finally(() => {
        loadingRef.current = false
      })
  }, [activeIndex, items.length, nextOffset, sort, preloadAhead, retryTick, retryDelayMs, maxRetries])

  return { items, nextOffset, failed }
}
