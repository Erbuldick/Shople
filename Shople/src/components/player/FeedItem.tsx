'use client'

import HlsPlayer from './HlsPlayer'
import SocialActions from '@/components/social/SocialActions'
import ProductCard from '@/components/product/ProductCard'
import { trackEvent } from '@/lib/analytics'
import { likeVideo, saveVideo } from '@/lib/api/social'
import Image from 'next/image'
import { useState, useCallback } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import type { FeedItemData } from '@/types'

interface FeedItemProps extends FeedItemData {
  isActive: boolean
  onVisible: () => void
  onHidden: () => void
}

type TabType = 'products' | 'comments'

export default function FeedItem(props: FeedItemProps) {
  const {
    id: videoId,
    hlsUrl,
    isActive,
    onVisible,
    onHidden,
    authorName,
    authorAvatar,
    title,
    description,
    viewCount,
    product,
    likeCount: initialLikes = 0,
    saveCount: initialSaves = 0,
    commentCount: initialComments = 0,
    isLiked: initialLiked = false,
    isSaved: initialSaved = false,
  } = props

  const isOwnProfile = false

  // Если у видео есть товар — по умолчанию открыта вкладка товаров, иначе комментарии
  const [activeTab, setActiveTab] = useState<TabType>(product ? 'products' : 'comments')

  // Счётчики, которые меняются после toggl'ов
  const [likeCount, setLikeCount] = useState(initialLikes)
  const [saveCount, setSaveCount] = useState(initialSaves)
  const [liked, setLiked] = useState(initialLiked)
  const [saved, setSaved] = useState(initialSaved)

  const handleLike = useCallback(async (id: string) => {
    const supabase = createBrowserClient()
    const { data: { user } } = (await supabase?.auth.getUser()) || { data: { user: null } }
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
      return
    }

    try {
      const result = await likeVideo(id)
      setLiked(result.liked)
      setLikeCount(result.count)
      if (result.liked) trackEvent(id, 'video_liked')
    } catch (err: any) {
      console.error('Like error:', err?.message)
    }
  }, [])

  const handleSave = useCallback(async (id: string) => {
    const supabase = createBrowserClient()
    const { data: { user } } = (await supabase?.auth.getUser()) || { data: { user: null } }
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
      return
    }

    try {
      const result = await saveVideo(id)
      setSaved(result.saved)
      setSaveCount(result.count)
      if (result.saved) trackEvent(id, 'video_saved')
    } catch (err: any) {
      console.error('Save error:', err?.message)
    }
  }, [])

  const handleShare = useCallback(
    (id: string) => {
      trackEvent(id, 'video_shared')
      if (typeof navigator !== 'undefined' && navigator.share) {
        navigator
          .share({
            title,
            url: `${window.location.origin}/?video=${id}`,
          })
          .catch(() => {})
      }
    },
    [title]
  )

  return (
    /* Корень слайда: relative — чтобы панель справа позиционировалась внутри слайда,
       а не относительно вьюпорта (иначе панели всех видео накладываются друг на друга). */
    <div className="relative w-full h-screen bg-black overflow-hidden">

      {/* === ЦЕНТР: Видео + кнопки соц-действий === */}
      <div className="flex h-full items-center justify-center gap-6 p-4">
        <div className="flex-shrink-0">
          <div
            className="relative h-[calc(100vh-3rem)] rounded-[2rem] overflow-hidden bg-black shadow-2xl"
            style={{ aspectRatio: '9/16' }}
          >
            <HlsPlayer
              hlsUrl={hlsUrl}
              isActive={isActive}
              onPlay={onVisible}
              onPause={onHidden}
            />

            {/* Описание видео — оверлей снизу */}
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/70 to-transparent">
              <p className="text-white text-sm font-medium line-clamp-2">
                {description || authorName || ''}
              </p>
              <p className="text-white/60 text-xs mt-1">
                {(viewCount ?? 0).toLocaleString('ru-RU')} просмотров
              </p>
            </div>
          </div>
        </div>

        {/* Кнопки справа от видео */}
        <div className="flex-shrink-0">
          <SocialActions
            videoId={videoId}
            likeCount={likeCount}
            commentCount={initialComments}
            saveCount={saveCount}
            isLiked={liked}
            isSaved={saved}
            onLike={handleLike}
            onSave={handleSave}
            onShare={handleShare}
          />
        </div>
      </div>

      {/* === ПРАВАЯ ПАНЕЛЬ: автор + товары/комментарии ===
          absolute (не fixed!) — привязана к своему слайду. */}
      <div className="absolute right-4 top-4 z-20 hidden md:flex w-full max-w-[320px] max-h-[calc(100vh-2rem)] flex-col gap-3 overflow-y-auto">

        {/* Автор */}
        {authorName && (
          <div className="bg-[#222] rounded-2xl p-4">
            <div className="flex items-center gap-3">
              {authorAvatar ? (
                <Image
                  src={authorAvatar}
                  alt={authorName}
                  width={48}
                  height={48}
                  className="w-12 h-12 rounded-full object-cover"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent)] font-bold text-lg">
                  {authorName?.[0]?.toUpperCase() || '👤'}
                </div>
              )}
              <div className="flex-1 min-w-0">
                <h3 className="text-white font-semibold text-sm truncate">{authorName}</h3>
                <p className="text-white/40 text-xs">
                  @{authorName?.toLowerCase().replace(/\s+/g, '_') || 'anonymous'}
                </p>
              </div>
              {!isOwnProfile && (
                <button className="px-4 py-2 bg-[var(--accent)] text-white text-sm font-medium rounded-xl hover:bg-[var(--accent-hover)] transition-colors flex-shrink-0">
                  Подписаться
                </button>
              )}
            </div>
          </div>
        )}

        {/* Товары / Комментарии */}
        <div className="bg-[#222] rounded-2xl overflow-hidden">
          {/* Табы */}
          <div className="flex">
            <button
              onClick={() => setActiveTab('products')}
              className={`flex-1 py-3 text-sm font-medium transition-colors ${
                activeTab === 'products'
                  ? 'bg-[#333] text-white'
                  : 'bg-[#222] text-white/40 hover:text-white/60'
              }`}
              aria-selected={activeTab === 'products'}
              role="tab"
            >
              Товары
            </button>
            <button
              onClick={() => setActiveTab('comments')}
              className={`flex-1 py-3 text-sm font-medium transition-colors ${
                activeTab === 'comments'
                  ? 'bg-[#333] text-white'
                  : 'bg-[#222] text-white/40 hover:text-white/60'
              }`}
              aria-selected={activeTab === 'comments'}
              role="tab"
            >
              Комментарии
            </button>
          </div>

          {/* Контент: рендерится ТОЛЬКО активная вкладка */}
          <div className="p-4">
            {activeTab === 'products' ? (
              product ? (
                <ProductCard
                  title={product.title}
                  price={product.price}
                  imageUrl={product.imageUrl}
                  deeplink={product.deeplink}
                  onBuy={() => trackEvent(videoId, 'product_clicked')}
                  showButton={true}
                />
              ) : (
                <p className="text-white/40 text-sm">Товаров пока нет</p>
              )
            ) : initialComments > 0 ? (
              <p className="text-white/40 text-sm">Загрузка...</p>
            ) : (
              <p className="text-white/40 text-sm">Комментариев пока нет</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}