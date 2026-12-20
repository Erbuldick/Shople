'use client'

import Link from 'next/link'
import HlsPlayer from '@/components/player/HlsPlayer'
import ProductCard from '@/components/product/ProductCard'
import MarketplaceCloud from '@/components/product/MarketplaceCloud'
import { groupProductsByMarketplace } from '@/lib/product-groups'
import SocialActions from '@/components/social/SocialActions'
import FollowButton from '@/components/social/FollowButton'
import EridBanner from '@/components/ui/EridBanner'
import { useVideoReactions } from '@/hooks/useVideoReactions'
import { useShareVideo } from '@/hooks/useShareVideo'
import { trackEvent } from '@/lib/analytics'
import type { PublicVideo } from '@/lib/api/video'

export default function PublicVideoPage({ video }: { video: PublicVideo }) {
  const { liked, saved, likeCount, saveCount, toggleLike, toggleSave } = useVideoReactions({
    id: video.id,
    likeCount: video.likeCount,
    saveCount: video.saveCount,
    isLiked: video.isLiked,
    isSaved: video.isSaved,
  })

  const { share, notice } = useShareVideo()

  const handleShare = () => {
    trackEvent(video.id, 'video_shared')
    void share(video.id, video.title)
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-white">
      <EridBanner videoId={video.id} eridToken={video.eridToken} authorName={video.authorName} />

      <div className="max-w-5xl mx-auto px-4 pt-20 pb-10">
        <div className="flex flex-col md:flex-row gap-8 items-start justify-center">
          {/* Плеер 9:16 */}
          <div className="w-full max-w-[360px] mx-auto md:mx-0 flex-shrink-0">
            <div
              className="relative rounded-2xl overflow-hidden bg-black shadow-2xl"
              style={{ aspectRatio: '9 / 16' }}
            >
              {video.hlsUrl ? (
                <HlsPlayer hlsUrl={video.hlsUrl} isActive autoPlay />
              ) : video.thumbnailUrl ? (
                // Файла нет, но кадр есть: постер информативнее заглушки
                // (и в демо-режиме это основной вид страницы)
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={video.thumbnailUrl}
                  alt={video.title}
                  className="w-full h-full object-cover"
                  decoding="async"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-white/30">
                  <span className="text-4xl">🎬</span>
                  <span className="text-sm">Видео недоступно</span>
                </div>
              )}
            </div>
          </div>

          {/* Информация */}
          <div className="flex-1 min-w-0 w-full">
            <h1 className="text-2xl font-bold mb-2">{video.title}</h1>

            <div className="flex items-center gap-3 mb-4">
              {video.authorAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={video.authorAvatar}
                  alt=""
                  className="w-9 h-9 rounded-full object-cover"
                />
              ) : (
                <span className="w-9 h-9 rounded-full bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent)] font-bold text-sm">
                  {video.authorName?.[0]?.toUpperCase() ?? '👤'}
                </span>
              )}
              {video.authorId ? (
                <Link
                  href={`/profile/${video.authorId}`}
                  className="text-sm text-white/70 hover:text-[var(--accent)]"
                >
                  {video.authorName ?? 'Автор'}
                </Link>
              ) : (
                <span className="text-sm text-white/70">{video.authorName ?? 'Автор'}</span>
              )}
              <span className="text-xs text-white/35">
                {video.viewCount.toLocaleString('ru-RU')} просмотров
              </span>
              {video.authorId && !video.isOwn && (
                <span className="ml-auto">
                  <FollowButton authorId={video.authorId} size="sm" />
                </span>
              )}
            </div>

            {video.description && (
              <p className="text-sm text-white/60 whitespace-pre-line mb-6">{video.description}</p>
            )}

            {video.products.length > 0 && (
              <div className="mb-6 space-y-2">
                {groupProductsByMarketplace(video.products).map((group) => (
                  <MarketplaceCloud key={group.marketplace ?? 'unknown'} group={group}>
                    {group.items.map((item) => (
                      <ProductCard
                        key={item.id}
                        title={item.title}
                        price={item.price ?? ''}
                        imageUrl={item.imageUrl ?? ''}
                        deeplink={item.deeplink ?? '#'}
                        affiliateUrl={item.affiliateUrl}
                        marketplace={item.marketplace ?? null}
                        productId={item.productId ?? null}
                        videoId={video.id}
                        onBuy={() => trackEvent(video.id, 'product_clicked', item.id)}
                        showButton
                      />
                    ))}
                  </MarketplaceCloud>
                ))}
              </div>
            )}

            <div className="flex items-center gap-4 bg-[#222] rounded-2xl p-4">
              <SocialActions
                videoId={video.id}
                likeCount={likeCount}
                saveCount={saveCount}
                commentCount={video.commentCount}
                isLiked={liked}
                isSaved={saved}
                onLike={() => void toggleLike()}
                onSave={() => void toggleSave()}
                onShare={handleShare}
                orientation="horizontal"
              />
            </div>

            <div className="mt-6 flex gap-3">
              <Link
                href="/"
                className="text-sm px-4 py-2 rounded-xl bg-white/5 text-white/60 hover:text-white hover:bg-white/10 transition-colors"
              >
                Смотреть ленту
              </Link>
              {video.isOwn && (
                <Link
                  href="/profile/videos"
                  className="text-sm px-4 py-2 rounded-xl bg-white/5 text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                >
                  Мои видео
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[110] px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/10 text-white text-sm shadow-2xl"
        >
          {notice}
        </div>
      )}
    </div>
  )
}
