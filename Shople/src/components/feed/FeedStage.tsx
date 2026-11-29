'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import VideoScroller from './VideoScroller'
import VideoActions from './VideoActions'
import InfoPanel, { type InfoTab } from './InfoPanel'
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
  const [commentCount, setCommentCount] = useState(initialItems[0]?.commentCount ?? 0)
  const [activeTab, setActiveTab] = useState<InfoTab>(
    (initialItems[0]?.products?.length ?? 0) > 0 ? 'products' : 'comments'
  )
  const loadingRef = useRef(false)
  const scrollToRef = useRef<((index: number) => void) | null>(null)
  const playerControlsRef = useRef<{ togglePlay: () => void } | null>(null)

  const { muted, setMuted, toggleMute } = useFeedSound()

  const activeItem = items[activeIndex]

  // При листании панель показывает данные нового видео
  useEffect(() => {
    if (!activeItem) return
    setCommentCount(activeItem.commentCount ?? 0)
    setActiveTab((activeItem.products?.length ?? 0) > 0 ? 'products' : 'comments')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeItem?.id])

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

  return (
    <div className="flex h-screen w-full bg-black">
      {/* Центр: «экран телефона» + кнопки справа от него */}
      <div className="flex flex-1 min-w-0 items-center justify-center lg:gap-4 lg:px-4">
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

        {activeItem && (
          <div className="hidden lg:flex h-[calc(100vh-2rem)] flex-shrink-0">
            <VideoActions
              key={activeItem.id}
              item={{
                id: activeItem.id,
                likeCount: activeItem.likeCount ?? 0,
                saveCount: activeItem.saveCount ?? 0,
                isLiked: activeItem.isLiked ?? false,
                isSaved: activeItem.isSaved ?? false,
              }}
              commentCount={commentCount}
              muted={muted}
              onToggleMute={toggleMute}
              onShare={handleShare}
              onReport={setReportVideoId}
              onComments={() => setActiveTab('comments')}
              onPrev={() => scrollToRef.current?.(activeIndex - 1)}
              onNext={() => scrollToRef.current?.(activeIndex + 1)}
              canPrev={activeIndex > 0}
              canNext={activeIndex < items.length - 1}
            />
          </div>
        )}
      </div>

      {/* Правый край экрана: автор, товары, комментарии */}
      {activeItem && (
        <div className="hidden lg:flex h-[calc(100vh-2rem)] w-[320px] xl:w-[360px] flex-shrink-0 my-4 mr-4 min-w-0">
          <InfoPanel
            key={activeItem.id}
            videoId={activeItem.id}
            authorId={activeItem.authorId}
            authorName={activeItem.authorName}
            authorUsername={activeItem.authorUsername}
            authorAvatar={activeItem.authorAvatar}
            products={activeItem.products ?? []}
            commentCount={commentCount}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            onCommentCountChange={setCommentCount}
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
