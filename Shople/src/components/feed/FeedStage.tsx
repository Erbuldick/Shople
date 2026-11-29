'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import VideoScroller from './VideoScroller'
import SidePanel from './SidePanel'
import ReportModal from '@/components/ui/ReportModal'
import { useFeedSound } from '@/hooks/useFeedSound'
import { useFeedHotkeys } from '@/hooks/useFeedHotkeys'
import { trackEvent } from '@/lib/analytics'
import type { FeedItemData } from '@/types'

interface FeedStageProps {
  items: FeedItemData[]
  initialNextOffset?: number | null
  sort?: 'recent' | 'trending'
}

/** За сколько слайдов до конца начинать подгрузку. */
const PRELOAD_AHEAD = 3

/**
 * Сцена ленты: слева скроллер видео, справа фиксированная панель.
 * Листается только видео; панель остаётся на месте и меняет содержимое.
 */
export default function FeedStage({ items: initialItems, initialNextOffset = null, sort = 'recent' }: FeedStageProps) {
  const [items, setItems] = useState<FeedItemData[]>(initialItems)
  const [activeIndex, setActiveIndex] = useState(0)
  const [nextOffset, setNextOffset] = useState<number | null>(initialNextOffset)
  const [reportVideoId, setReportVideoId] = useState<string | null>(null)
  const loadingRef = useRef(false)
  const scrollToRef = useRef<((index: number) => void) | null>(null)
  const playerControlsRef = useRef<{ togglePlay: () => void } | null>(null)

  const { muted, setMuted, toggleMute } = useFeedSound()

  useFeedHotkeys({
    onNext: () => scrollToRef.current?.(activeIndex + 1),
    onPrev: () => scrollToRef.current?.(activeIndex - 1),
    onToggleMute: toggleMute,
    onTogglePlay: () => playerControlsRef.current?.togglePlay(),
  })

  // Подгрузка следующей страницы, когда пользователь приблизился к концу
  useEffect(() => {
    if (nextOffset === null) return
    if (activeIndex < items.length - PRELOAD_AHEAD) return
    if (loadingRef.current) return

    loadingRef.current = true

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
      })
  }, [activeIndex, items.length, nextOffset, sort])

  const handleShare = useCallback((videoId: string) => {
    trackEvent(videoId, 'video_shared')
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator
        .share({ title: 'Shople', url: `${window.location.origin}/video/${videoId}` })
        .catch(() => {})
    }
  }, [])

  const activeItem = items[activeIndex]

  return (
    <div className="flex h-screen w-full bg-black lg:items-center lg:justify-center lg:gap-4 lg:px-4">
      {/* «Экран телефона»: на десктопе — рамка 9/16 по высоте экрана */}
      <div className="relative w-full h-full lg:h-[calc(100vh-2rem)] lg:w-auto lg:aspect-[9/16] lg:flex-shrink-0 lg:overflow-hidden lg:rounded-[2rem] lg:shadow-2xl">
        <VideoScroller
          items={items}
          activeIndex={activeIndex}
          onActiveChange={setActiveIndex}
          muted={muted}
          onMutedChange={setMuted}
          onReport={setReportVideoId}
          scrollToRef={scrollToRef}
          playerControlsRef={playerControlsRef}
        />
      </div>

      {/* Кнопки и информация — справа от видео, не скроллятся */}
      {activeItem && (
        <div className="hidden lg:flex h-[calc(100vh-2rem)] flex-shrink-0">
          <SidePanel
            key={activeItem.id}
            item={{
              id: activeItem.id,
              authorId: activeItem.authorId ?? undefined,
              authorName: activeItem.authorName ?? undefined,
              authorUsername: activeItem.authorUsername,
              authorAvatar: activeItem.authorAvatar,
              products: activeItem.products ?? [],
              likeCount: activeItem.likeCount ?? 0,
              saveCount: activeItem.saveCount ?? 0,
              commentCount: activeItem.commentCount ?? 0,
              isLiked: activeItem.isLiked ?? false,
              isSaved: activeItem.isSaved ?? false,
            }}
            muted={muted}
            onToggleMute={toggleMute}
            onShare={handleShare}
            onReport={setReportVideoId}
            onPrev={() => scrollToRef.current?.(activeIndex - 1)}
            onNext={() => scrollToRef.current?.(activeIndex + 1)}
            canPrev={activeIndex > 0}
            canNext={activeIndex < items.length - 1}
          />
        </div>
      )}

      <ReportModal
        open={reportVideoId !== null}
        videoId={reportVideoId ?? ''}
        onClose={() => setReportVideoId(null)}
      />
    </div>
  )
}
