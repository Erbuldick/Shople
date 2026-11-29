'use client'

import { useCallback, useEffect, useRef } from 'react'
import FeedItem from '@/components/player/FeedItem'
import type { FeedItemData } from '@/types'

interface VideoScrollerProps {
  items: FeedItemData[]
  activeIndex: number
  onActiveChange: (index: number) => void
  muted?: boolean
  onMutedChange?: (next: boolean, options?: { persist?: boolean }) => void
  onReport?: (videoId: string) => void
  /** Прокрутить к слайду (используется навигацией и горячими клавишами) */
  scrollToRef?: React.MutableRefObject<((index: number) => void) | null>
  /** Управление активным плеером (горячие клавиши) */
  playerControlsRef?: React.MutableRefObject<{ togglePlay: () => void } | null>
}

/**
 * Скроллер видео: листается только видео, без боковой панели.
 */
export default function VideoScroller({
  items,
  activeIndex,
  onActiveChange,
  muted = false,
  onMutedChange,
  onReport,
  scrollToRef,
  playerControlsRef,
}: VideoScrollerProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const handleScroll = () => {
      const scrollTop = container.scrollTop
      const windowHeight = container.clientHeight
      if (windowHeight === 0) return
      onActiveChange(Math.round(scrollTop / windowHeight))
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => container.removeEventListener('scroll', handleScroll)
  }, [onActiveChange])

  const scrollToIndex = useCallback(
    (index: number) => {
      const container = containerRef.current
      if (!container) return
      if (index < 0 || index >= items.length) return

      container.scrollTo({ top: index * container.clientHeight, behavior: 'smooth' })
      onActiveChange(index)
    },
    [items.length, onActiveChange]
  )

  // Отдаём навигацию наружу (панель, горячие клавиши)
  useEffect(() => {
    if (scrollToRef) scrollToRef.current = scrollToIndex
    return () => {
      if (scrollToRef) scrollToRef.current = null
    }
  }, [scrollToIndex, scrollToRef])

  return (
    <div
      ref={containerRef}
      data-testid="feed-scroller"
      className="w-full h-full overflow-y-auto bg-black scrollbar-hide"
      style={{ scrollSnapType: 'y mandatory' }}
    >
      {items.map((item, index) => {
        // Держим смонтированными активный слайд и двух соседей с каждой стороны:
        // при перелистывании плеер уже готов и кадр не мигает чёрным.
        const inWindow = Math.abs(index - activeIndex) <= 2

        return (
          <div
            key={item.id}
            data-active={index === activeIndex}
            data-index={index}
            className="relative w-full h-full snap-start snap-always"
          >
            {inWindow ? (
              <FeedItem
                {...item}
                isActive={index === activeIndex}
                muted={muted}
                onMutedChange={onMutedChange}
                onReport={onReport}
                controlsRef={playerControlsRef}
                onVisible={() => onActiveChange(index)}
                onHidden={() => {}}
                onPrev={() => scrollToIndex(index - 1)}
                onNext={() => scrollToIndex(index + 1)}
                canPrev={index > 0}
                canNext={index < items.length - 1}
              />
            ) : (
              // Заглушка сохраняет высоту слайда и работу scroll-snap
              <div className="w-full h-full bg-black" aria-hidden />
            )}
          </div>
        )
      })}
    </div>
  )
}
