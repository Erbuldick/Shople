'use client'

import { useRef, useEffect, useState, lazy, Suspense } from 'react'
import PublicFeedContent from './PublicFeedContent'

interface FeedItemData {
  id: string
  hlsUrl: string | null
  thumbnailUrl?: string | null
  title: string
  eridToken?: string | null
  authorName?: string | null
  product?: {
    title: string
    price: string
    imageUrl: string
    deeplink: string
  } | null
  viewCount?: number
}

interface PublicFeedProps {
  items: FeedItemData[]
}

const LazyFeedContent = lazy(() => import('./PublicFeedContent'))

const LazyFeedItemFallback = () => (
  <div className="flex items-center justify-center h-screen bg-black">
    <div className="text-white/20 text-lg">Загрузка...</div>
  </div>
)

export default function PublicFeed({ items }: PublicFeedProps) {
  const [activeIndex, setActiveIndex] = useState(0)

  if (!items.length) {
    return (
      <div className="flex items-center justify-center h-screen bg-black text-white/40">
        <div className="text-center">
          <div className="text-6xl mb-4">🎬</div>
          <p className="text-xl mb-2">Видео пока нет</p>
          <p className="text-sm">Загрузите первое видео</p>
        </div>
      </div>
    )
  }

  return (
    <div className="h-screen overflow-y-auto bg-black" style={{ scrollSnapType: 'y mandatory' }}>
      <Suspense fallback={<LazyFeedItemFallback />}>
        <PublicFeedContent
          items={items}
          activeIndex={activeIndex}
          setActiveIndex={setActiveIndex}
        />
      </Suspense>
    </div>
  )
}
