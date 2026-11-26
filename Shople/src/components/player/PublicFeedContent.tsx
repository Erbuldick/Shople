'use client'

import { useEffect, useRef } from 'react'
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

  return (
    <div
      ref={containerRef}
      className="w-full h-full overflow-y-auto bg-black"
      style={{ scrollSnapType: 'y mandatory' }}
    >
      {items.map((item, index) => (
        <div
          key={item.id}
          className="relative w-full h-screen snap-start snap-always"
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
          />
        </div>
      ))}
    </div>
  )
}