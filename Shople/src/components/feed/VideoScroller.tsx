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
      if (container.clientHeight === 0) return

      // Единственный источник истины — позиция скролла. Не дёргаем активный
      // слайд из scrollToIndex: иначе панель успевала переключиться на новое
      // видео и тут же вернуться назад, пока плавный скролл ещё не доехал.
      //
      // Считаем по фактическим позициям слайдов, а не по `index * height`:
      // между карточками есть зазор, и арифметика по высоте окна с ним
      // расходится.
      const slides = container.children
      if (!slides.length) return

      let next = 0
      let closest = Number.POSITIVE_INFINITY

      for (let i = 0; i < slides.length; i++) {
        const slide = slides[i] as HTMLElement
        const distance = Math.abs(slide.offsetTop - scrollTop)
        if (distance < closest) {
          closest = distance
          next = i
        }
      }

      onActiveChange(Math.min(items.length - 1, next))
    }

    container.addEventListener('scroll', handleScroll, { passive: true })
    return () => container.removeEventListener('scroll', handleScroll)
  }, [items.length, onActiveChange])

  const scrollToIndex = useCallback(
    (index: number) => {
      const container = containerRef.current
      if (!container) return
      if (index < 0 || index >= items.length) return

      const slide = container.children[index] as HTMLElement | undefined
      if (!slide) return

      container.scrollTo({ top: slide.offsetTop, behavior: 'smooth' })
    },
    [items.length]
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
      // Ориентир для скринридера: понятно, что это лента, а не безымянный скролл
      role="region"
      aria-label="Лента видео"
      className="relative w-full h-full overflow-y-auto bg-black scrollbar-hide lg:space-y-4"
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
            role="group"
            aria-roledescription="слайд"
            aria-label={`Видео ${index + 1} из ${items.length}${item.title ? `: ${item.title}` : ''}`}
            className="relative w-full h-full snap-start snap-always lg:overflow-hidden lg:rounded-[2.5rem]"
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
