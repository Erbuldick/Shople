'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import FeedItem from './FeedItem'
import { trackEvent } from '@/lib/analytics'
import { registerView } from '@/lib/api/views'
import type { FeedItemData } from '@/types'

interface PublicFeedContentProps {
  items: FeedItemData[]
  activeIndex: number
  setActiveIndex: (index: number) => void
  /** Offset следующей страницы; null — конец ленты. */
  initialNextOffset?: number | null
  sort?: 'recent' | 'trending'
}

/** За сколько слайдов до конца начинать подгрузку. */
const PRELOAD_AHEAD = 3

export default function PublicFeedContent({
  items: initialItems,
  activeIndex,
  setActiveIndex,
  initialNextOffset = null,
  sort = 'recent',
}: PublicFeedContentProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [items, setItems] = useState<FeedItemData[]>(initialItems)
  const [nextOffset, setNextOffset] = useState<number | null>(initialNextOffset)
  const [loading, setLoading] = useState(false)
  const loadingRef = useRef(false)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleScroll = () => {
      const scrollTop = container.scrollTop
      const windowHeight = container.clientHeight
      const newIndex = Math.round(scrollTop / windowHeight)
      setActiveIndex(newIndex)
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => container.removeEventListener('scroll', handleScroll)
  }, [setActiveIndex])

  // Подгрузка следующей страницы, когда пользователь приблизился к концу
  useEffect(() => {
    if (nextOffset === null) return
    if (activeIndex < items.length - PRELOAD_AHEAD) return
    if (loadingRef.current) return

    loadingRef.current = true
    setLoading(true)

    fetch(`/api/feed?sort=${sort}&offset=${nextOffset}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { items?: FeedItemData[]; nextOffset?: number | null } | null) => {
        if (!data?.items?.length) {
          setNextOffset(null)
          return
        }
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.id))
          const fresh = data.items!.filter((i) => !seen.has(i.id))
          return fresh.length ? [...prev, ...fresh] : prev
        })
        setNextOffset(data.nextOffset ?? null)
      })
      .catch(() => {
        // Сеть недоступна — попробуем при следующем скролле
      })
      .finally(() => {
        loadingRef.current = false
        setLoading(false)
      })
  }, [activeIndex, items.length, nextOffset, sort])

  const scrollToIndex = useCallback(
    (index: number) => {
      const container = containerRef.current
      if (!container) return
      if (index < 0 || index >= items.length) return

      container.scrollTo({ top: index * container.clientHeight, behavior: 'smooth' })
      setActiveIndex(index)
    },
    [items.length, setActiveIndex]
  )

  return (
    <div
      ref={containerRef}
      data-testid="feed-scroller"
      className="w-full h-screen overflow-y-auto bg-black"
      style={{ scrollSnapType: 'y mandatory' }}
    >
      {items.map((item, index) => {
        // Рендерим только активный слайд и соседей — иначе 50 плееров сразу
        const inWindow = Math.abs(index - activeIndex) <= 1

        return (
          <div
            key={item.id}
            data-active={index === activeIndex}
            data-index={index}
            className="relative w-full h-screen snap-start snap-always"
          >
            {inWindow ? (
              <FeedItem
                {...item}
                isActive={index === activeIndex}
                onVisible={() => {
                  trackEvent(item.id, 'video_started')
                  registerView(item.id)
                  setActiveIndex(index)
                }}
                onHidden={() => {}}
                onPrev={() => scrollToIndex(index - 1)}
                onNext={() => scrollToIndex(index + 1)}
                canPrev={index > 0}
                canNext={index < items.length - 1}
              />
            ) : (
              // Заглушка сохраняет высоту слайда и работу scroll-snap
              <div className="w-full h-screen bg-black" aria-hidden />
            )}
          </div>
        )
      })}

      {loading && (
        <div
          data-testid="feed-loading"
          className="flex items-center justify-center h-screen bg-black text-white/30 text-sm"
        >
          Загрузка…
        </div>
      )}
    </div>
  )
}
