'use client'

import { useState, lazy, Suspense } from 'react'
import { useRouter } from 'next/navigation'
import type { FeedItemData } from '@/types'

interface PublicFeedProps {
  items: FeedItemData[]
  /** Offset следующей страницы; null — конец ленты. */
  nextOffset?: number | null
  sort?: 'recent' | 'trending'
}

const LazyFeedContent = lazy(() => import('./PublicFeedContent'))

const LoadingPlaceholder = () => (
  <div className="flex items-center justify-center h-screen bg-black">
    <div className="text-white/20 text-lg">Загрузка...</div>
  </div>
)

export default function PublicFeed({ items, nextOffset = null, sort = 'recent' }: PublicFeedProps) {
  const router = useRouter()
  const [activeIndex, setActiveIndex] = useState(0)

  if (!items.length) {
    return (
      <div className="flex items-center justify-center h-screen bg-black text-white/40">
        <div className="text-center space-y-4">
          <div className="text-6xl">🎬</div>
          <div>
            <p className="text-xl font-semibold text-white/50">Пока здесь нет видео</p>
            <p className="text-sm text-white/30 mt-1">Будьте первым, кто загрузит видео</p>
          </div>
          <button
            onClick={() => router.push('/login')}
            className="inline-block px-6 py-2.5 bg-[var(--accent)] text-white text-sm font-medium rounded-xl hover:opacity-90 transition-opacity mt-4"
          >
            📤 Загрузить видео
          </button>
        </div>
      </div>
    )
  }

  return (
    <Suspense fallback={<LoadingPlaceholder />}>
      <LazyFeedContent
        items={items}
        activeIndex={activeIndex}
        setActiveIndex={setActiveIndex}
        initialNextOffset={nextOffset}
        sort={sort}
      />
    </Suspense>
  )
}
