'use client'

import { useEffect, useRef } from 'react'
import FeedItem from './FeedItem'
import { trackEvent } from '@/lib/analytics'

interface FeedItemData {
  id: string
  hlsUrl: string | null
  thumbnailUrl?: string | null
  title: string
  eridToken?: string | null
  authorId?: string
  authorName?: string | null
  authorAvatar?: string | null
  videoDescription?: string | null
  product?: {
    title: string
    price: string
    imageUrl: string
    deeplink: string
  } | null
  viewCount?: number
}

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
            videoId={item.id}
            hlsUrl={item.hlsUrl}
            isActive={index === activeIndex}
            onVisible={() => {
              trackEvent(item.id, 'video_started')
              setActiveIndex(index)
            }}
            onHidden={() => {}}
            authorId={item.authorId}
            authorName={item.authorName}
            authorAvatar={item.authorAvatar}
            videoDescription={item.videoDescription}
            product={item.product}
            viewCount={item.viewCount}
          />
        </div>
      ))}
    </div>
  )
}
