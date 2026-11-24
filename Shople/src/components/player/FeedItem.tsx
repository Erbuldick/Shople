'use client'

import HlsPlayer from './HlsPlayer'
import SocialActions from '@/components/social/SocialActions'
import ProductCard from '@/components/product/ProductCard'
import { trackEvent } from '@/lib/analytics'
import Image from 'next/image'
import { useState } from 'react'

interface FeedItemProps {
  videoId: string
  hlsUrl: string | null
  isActive: boolean
  onVisible: () => void
  onHidden: () => void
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
  likeCount?: number
  commentCount?: number
  saveCount?: number
}

type TabType = 'products' | 'comments'

export default function FeedItem({
  videoId,
  hlsUrl,
  isActive,
  onVisible,
  onHidden,
  authorId,
  authorName,
  authorAvatar,
  videoDescription,
  product,
  viewCount,
  likeCount,
  commentCount,
  saveCount,
}: FeedItemProps) {
  const isOwnProfile = false
  const [activeTab, setActiveTab] = useState<TabType>(product ? 'products' : 'comments')

  return (
    <div className="relative w-full h-screen overflow-y-auto bg-black">
      <div className="flex gap-6 min-h-full p-4 items-center justify-center">

        {/* === ЦЕНТР ЭКРАНА: Видео + Кнопки === */}
        <div className="flex items-center gap-6">
          <div className="flex-shrink-0">
            <div className="relative h-[calc(100vh-3rem)] rounded-[2rem] overflow-hidden bg-black shadow-2xl" style={{ aspectRatio: '9/16' }}>
              <HlsPlayer
                hlsUrl={hlsUrl}
                isActive={isActive}
                onPlay={onVisible}
                onPause={onHidden}
              />

              {/* Описание видео — оверлей на видео, снизу */}
              <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/70 to-transparent">
                <p className="text-white text-sm font-medium line-clamp-2">
                  {videoDescription || authorName || ''}
                </p>
                <p className="text-white/60 text-xs mt-1">
                  {viewCount !== undefined ? viewCount.toLocaleString('ru-RU') : '0'} просмотров
                </p>
              </div>
            </div>
          </div>

          {/* Кнопки справа от видео */}
          <div className="flex-shrink-0">
            <SocialActions
              videoId={videoId}
              likeCount={likeCount || 0}
              commentCount={commentCount || 0}
              saveCount={saveCount || 0}
              onLike={async (id, liked) => {
                if (liked) {
                  await trackEvent(id, 'video_liked')
                }
              }}
              onSave={(id, saved) => {
                if (saved) {
                  trackEvent(id, 'video_saved')
                }
              }}
              onShare={(id) => {
                trackEvent(id, 'video_shared')
              }}
            />
          </div>
        </div>

        {/* === ПРАВАЯ ЧАСТЬ: Автор + Товары/Комментарии (правый верхний угол) === */}
        <div className="fixed right-4 top-4 max-w-[320px] w-full z-20 hidden md:flex flex-col gap-3">
          
          {/* Автор в облачке */}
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
                  <p className="text-white/40 text-xs">@{authorName?.toLowerCase().replace(/\s+/g, '_') || 'anonymous'}</p>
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
              >
                Комментарии
              </button>
            </div>

            {/* Контент таба */}
            <div className="p-4">
              {activeTab === 'products' && product ? (
                <ProductCard
                  title={product.title}
                  price={product.price}
                  imageUrl={product.imageUrl}
                  deeplink={product.deeplink}
                  onBuy={() => trackEvent(videoId, 'product_clicked')}
                  showButton={true}
                />
              ) : activeTab === 'products' ? (
                <p className="text-white/40 text-sm">Товаров пока нет</p>
              ) : (
                <div>
                  {commentCount !== undefined && commentCount > 0 ? (
                    <p className="text-white/40 text-sm">Загрузка...</p>
                  ) : (
                    <p className="text-white/40 text-sm">Комментариев пока нет</p>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  )
}
