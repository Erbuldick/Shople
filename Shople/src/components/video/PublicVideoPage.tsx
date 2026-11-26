'use client'

import { useCallback, useState } from 'react'
import Link from 'next/link'
import HlsPlayer from '@/components/player/HlsPlayer'
import ProductCard from '@/components/product/ProductCard'
import SocialActions from '@/components/social/SocialActions'
import FollowButton from '@/components/social/FollowButton'
import EridBanner from '@/components/ui/EridBanner'
import { likeVideo, saveVideo } from '@/lib/api/social'
import { trackEvent } from '@/lib/analytics'
import { createBrowserClient } from '@/lib/supabase/client'
import type { PublicVideo } from '@/lib/api/video'

export default function PublicVideoPage({ video }: { video: PublicVideo }) {
  const [likeCount, setLikeCount] = useState(video.likeCount)
  const [saveCount, setSaveCount] = useState(video.saveCount)
  const [liked, setLiked] = useState(video.isLiked)
  const [saved, setSaved] = useState(video.isSaved)

  const requireAuth = useCallback(() => {
    const supabase = createBrowserClient()
    return supabase?.auth.getUser() ?? Promise.resolve({ data: { user: null } })
  }, [])

  const handleLike = useCallback(async (id: string) => {
    const { data: { user } } = (await requireAuth()) as any
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(`/video/${id}`)}`
      return
    }
    try {
      const result = await likeVideo(id)
      setLiked(result.liked)
      setLikeCount(result.count)
      if (result.liked) trackEvent(id, 'video_liked')
    } catch (e) {
      console.warn('Like failed:', e)
    }
  }, [requireAuth])

  const handleSave = useCallback(async (id: string) => {
    const { data: { user } } = (await requireAuth()) as any
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(`/video/${id}`)}`
      return
    }
    try {
      const result = await saveVideo(id)
      setSaved(result.saved)
      setSaveCount(result.count)
      if (result.saved) trackEvent(id, 'video_saved')
    } catch (e) {
      console.warn('Save failed:', e)
    }
  }, [requireAuth])

  const handleShare = useCallback((id: string) => {
    trackEvent(id, 'video_shared')
    const url = `${window.location.origin}/video/${id}`
    if (typeof navigator !== 'undefined' && navigator.share) {
      navigator.share({ title: video.title, url }).catch(() => {})
    } else if (typeof navigator !== 'undefined') {
      navigator.clipboard?.writeText(url).catch(() => {})
    }
  }, [video.title])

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
                {video.products.length > 1 && (
                  <p className="text-xs text-white/35">
                    {video.products.length} товара в этом видео
                  </p>
                )}
                {video.products.map((item) => (
                  <ProductCard
                    key={item.id}
                    title={item.title}
                    price={item.price ?? ''}
                    imageUrl={item.imageUrl ?? ''}
                    deeplink={item.deeplink ?? '#'}
                    marketplace={(item.marketplace as any) ?? null}
                    productId={item.productId ?? null}
                    videoId={video.id}
                    onBuy={() => trackEvent(video.id, 'product_clicked', item.id)}
                    showButton
                  />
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
                onLike={handleLike}
                onSave={handleSave}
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
    </div>
  )
}
