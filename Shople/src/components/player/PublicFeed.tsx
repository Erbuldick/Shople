'use client'

import { lazy, Suspense } from 'react'
import { useRouter } from 'next/navigation'
import { FeedSkeleton } from '@/components/ui/Skeleton'
import type { FeedItemData } from '@/types'

interface PublicFeedProps {
  items: FeedItemData[]
  /** Offset следующей страницы; null — конец ленты. */
  nextOffset?: number | null
  sort?: 'recent' | 'trending'
}

const LazyFeedStage = lazy(() => import('@/components/feed/FeedStage'))

/**
 * Заглушка на время подгрузки чанка сцены.
 *
 * Раньше здесь была надпись «Загрузка...» по центру — она не совпадала с
 * готовой лентой и давала скачок. Теперь это тот же скелетон, что и у
 * `loading.tsx`, поэтому переход незаметнее.
 */
const LoadingPlaceholder = () => <FeedSkeleton />

export default function PublicFeed({ items, nextOffset = null, sort = 'recent' }: PublicFeedProps) {
  const router = useRouter()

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
            onClick={() => router.push('/profile/uploads')}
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
      <LazyFeedStage items={items} initialNextOffset={nextOffset} sort={sort} />
    </Suspense>
  )
}
