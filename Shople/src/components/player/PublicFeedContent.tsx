'use client'

import { useEffect, useRef, useCallback } from 'react'
import FeedItem from './FeedItem'
import { trackEvent } from '@/lib/analytics'
import { registerView } from '@/lib/api/views'
import type { FeedItemData } from '@/types'

interface PublicFeedContentProps {
  items: FeedItemData[]
  activeIndex: number
  setActiveIndex: (index: number) => void
}

export default function PublicFeedContent({
  items,
  activeIndex,
  setActiveIndex,
}: PublicFeedContentProps) {
  const containerRef = useRef<HTMLDivElement>(null)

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
      className="w-full h-[100dvh] lg:h-full overflow-y-auto bg-black"
      style={{ scrollSnapType: 'y mandatory' }}
    >
      {items.map((item, index) => (
        <div
          key={item.id}
          className="relative w-full h-[100dvh] lg:h-full snap-start snap-always"
        >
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
        </div>
      ))}
    </div>
  )
}
