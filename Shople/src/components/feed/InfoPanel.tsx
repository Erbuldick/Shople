'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import FollowButton from '@/components/social/FollowButton'
import ProductCard from '@/components/product/ProductCard'
import { trackEvent } from '@/lib/analytics'
import {
  fetchComments,
  postComment,
  deleteComment,
  getUserProfile,
} from '@/lib/api/comments'
import { createBrowserClient } from '@/lib/supabase/client'
import type { Marketplace } from '@/lib/marketplace'
import type { Comment } from '@/types'

export type InfoTab = 'products' | 'comments'

export interface InfoPanelProduct {
  id: string
  title: string
  price: string
  imageUrl: string
  deeplink: string
  marketplace?: Marketplace | null
  productId?: string | null
}

interface InfoPanelProps {
  videoId: string
  authorId?: string | null
  authorName?: string | null
  authorUsername?: string | null
  authorAvatar?: string | null
  products: InfoPanelProduct[]
  commentCount: number
  activeTab: InfoTab
  onTabChange: (tab: InfoTab) => void
  onCommentCountChange?: (count: number) => void
}

/**
 * Информационная панель активного видео: автор, товары, комментарии.
 * Не скроллится вместе с видео — перерисовывается при листании.
 */
export default function InfoPanel({
  videoId,
  authorId,
  authorName,
  authorUsername,
  authorAvatar,
  products,
  commentCount,
  activeTab,
  onTabChange,
  onCommentCountChange,
}: InfoPanelProps) {
  const [comments, setComments] = useState<Comment[]>([])
  const [commentsLoaded, setCommentsLoaded] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [ownUserId, setOwnUserId] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  // Защита от гонки: ответ по старому видео не должен перезаписать новое
  const currentVideoRef = useRef(videoId)

  useEffect(() => {
    currentVideoRef.current = videoId
    // При смене видео показываем данные нового ролика
    setComments([])
    setCommentsLoaded(false)
    setCommentText('')
  }, [videoId])

  const loadComments = useCallback(async () => {
    if (commentsLoaded) return
    setCommentsLoaded(true)

    const requestVideoId = videoId
    const result = await fetchComments(videoId)
    if (currentVideoRef.current !== requestVideoId) return

    setComments(result)
    onCommentCountChange?.(result.length)

    const profile = await getUserProfile()
    if (profile && currentVideoRef.current === requestVideoId) setOwnUserId(profile.id)
  }, [videoId, commentsLoaded, onCommentCountChange])

  useEffect(() => {
    if (activeTab === 'comments' && !commentsLoaded) {
      void loadComments()
    }
  }, [activeTab, commentsLoaded, loadComments])

  const handlePostComment = useCallback(async () => {
    const text = commentText.trim()
    if (!text || sending) return

    const supabase = createBrowserClient()
    const {
      data: { user },
    } = (await supabase?.auth.getUser()) || { data: { user: null } }
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
      return
    }

    setSending(true)
    const requestVideoId = videoId
    const result = await postComment(videoId, text)
    setSending(false)

    if (result && currentVideoRef.current === requestVideoId) {
      setComments((prev) => [...prev, result])
      onCommentCountChange?.(comments.length + 1)
      setCommentText('')
    }
  }, [videoId, commentText, comments.length, onCommentCountChange, sending])

  const handleDeleteComment = useCallback(
    async (commentId: string) => {
      const ok = await deleteComment(commentId)
      if (ok) {
        setComments((prev) => prev.filter((c) => c.id !== commentId))
        onCommentCountChange?.(Math.max(0, comments.length - 1))
      }
    },
    [comments.length, onCommentCountChange]
  )

  return (
    <div data-testid="info-panel" className="flex flex-col gap-3 h-full w-full overflow-y-auto scrollbar-hide">
      {/* Автор */}
      {authorName && (
        <div className="rounded-3xl overflow-hidden bg-white/[0.04] backdrop-blur-xl border border-white/[0.06] shadow-2xl shadow-black/40 p-4">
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
                @{authorUsername || authorName?.toLowerCase().replace(/\s+/g, '_') || 'anonymous'}
              </p>
            </div>
            {authorId && <FollowButton authorId={authorId} size="sm" />}
          </div>
        </div>
      )}

      {/* Товары / Комментарии */}
      <div className="rounded-3xl overflow-hidden bg-white/[0.04] backdrop-blur-xl border border-white/[0.06] shadow-2xl shadow-black/40">
        <div className="flex">
          <button
            onClick={() => onTabChange('products')}
            className={`flex-1 py-3 text-sm font-medium transition-colors ${
              activeTab === 'products'
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/60 hover:bg-white/[0.03]'
            }`}
            aria-selected={activeTab === 'products'}
            role="tab"
          >
            Товары
          </button>
          <button
            onClick={() => onTabChange('comments')}
            className={`flex-1 py-3 text-sm font-medium transition-colors ${
              activeTab === 'comments'
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/60 hover:bg-white/[0.03]'
            }`}
            aria-selected={activeTab === 'comments'}
            role="tab"
          >
            Комментарии
          </button>
        </div>

        <div className="p-4">
          {activeTab === 'products' ? (
            products.length > 0 ? (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {products.length > 1 && (
                  <p className="text-[11px] text-white/35">{products.length} товара в видео</p>
                )}
                {products.map((item) => (
                  <ProductCard
                    key={item.id}
                    title={item.title}
                    price={item.price}
                    imageUrl={item.imageUrl}
                    deeplink={item.deeplink}
                    marketplace={item.marketplace ?? null}
                    productId={item.productId ?? null}
                    videoId={videoId}
                    onBuy={() => trackEvent(videoId, 'product_clicked', item.id)}
                    showButton={true}
                  />
                ))}
              </div>
            ) : (
              <p className="text-white/40 text-sm">Товаров пока нет</p>
            )
          ) : (
            <div className="space-y-3">
              <div className="max-h-64 overflow-y-auto space-y-3">
                {comments.length === 0 ? (
                  <p className="text-white/40 text-sm">
                    {commentsLoaded ? 'Комментариев пока нет' : 'Загрузка…'}
                  </p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex gap-2 group">
                      {c.profiles?.avatar_url ? (
                        <Image
                          src={c.profiles.avatar_url}
                          alt=""
                          width={28}
                          height={28}
                          className="w-7 h-7 rounded-full object-cover flex-shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-[var(--accent)]/20 flex items-center justify-center text-[var(--accent)] text-xs font-bold flex-shrink-0">
                          {(c.profiles?.display_name?.[0] || '?').toUpperCase()}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-white/80 text-xs font-medium truncate">
                          {c.profiles?.display_name || 'Пользователь'}
                        </p>
                        <p className="text-white/60 text-sm break-words">{c.text}</p>
                      </div>
                      {ownUserId === c.user_id && (
                        <button
                          onClick={() => handleDeleteComment(c.id)}
                          className="opacity-0 group-hover:opacity-100 text-white/30 hover:text-red-400 transition-opacity text-xs flex-shrink-0"
                          aria-label="Удалить комментарий"
                        >
                          ✕
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="pt-2 border-t border-white/10">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        void handlePostComment()
                      }
                    }}
                    maxLength={2000}
                    placeholder="Написать комментарий..."
                    className="flex-1 bg-white/5 text-white text-sm rounded-xl px-3 py-2 placeholder-white/30 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                    aria-label="Текст комментария"
                  />
                  <button
                    onClick={() => void handlePostComment()}
                    disabled={!commentText.trim() || commentText.length > 2000 || sending}
                    className="px-3 py-2 bg-[var(--accent)] text-white text-sm rounded-xl disabled:opacity-30 hover:opacity-90 transition-opacity"
                    aria-label="Отправить комментарий"
                  >
                    →
                  </button>
                </div>
                {commentText.length > 1800 && (
                  <p className="mt-1 text-[11px] text-white/30 text-right">
                    {commentText.length}/2000
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {commentCount > 0 && activeTab === 'products' && (
        <p className="text-[11px] text-white/30 text-center">
          {commentCount} {commentCount === 1 ? 'комментарий' : 'комментариев'} — открой вкладку
        </p>
      )}
    </div>
  )
}
