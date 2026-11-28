'use client'

import HlsPlayer from './HlsPlayer'
import SocialActions from '@/components/social/SocialActions'
import FollowButton from '@/components/social/FollowButton'
import ProductCard from '@/components/product/ProductCard'
import ReportModal from '@/components/ui/ReportModal'
import { trackEvent } from '@/lib/analytics'
import { likeVideo, saveVideo } from '@/lib/api/social'
import { fetchComments, postComment, deleteComment, getUserProfile } from '@/lib/api/comments'
import Image from 'next/image'
import { useState, useCallback, useEffect, useRef } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import type { FeedItemData, Comment } from '@/types'

interface FeedItemProps extends FeedItemData {
  isActive: boolean
  onVisible: () => void
  onHidden: () => void
  onPrev?: () => void
  onNext?: () => void
  canPrev?: boolean
  canNext?: boolean
}

type TabType = 'products' | 'comments'

export default function FeedItem(props: FeedItemProps) {
  const {
    id: videoId,
    hlsUrl,
    isActive,
    onVisible,
    onHidden,
    onPrev,
    onNext,
    canPrev = false,
    canNext = false,
    authorName,
    authorUsername,
    authorAvatar,
    authorId,
    title,
    description,
    viewCount,
    products = [],
    likeCount: initialLikes = 0,
    saveCount: initialSaves = 0,
    commentCount: initialComments = 0,
    isLiked: initialLiked = false,
    isSaved: initialSaved = false,
  } = props

  // FollowButton сам скрывается, если автор видео — текущий пользователь
  const isOwnProfile = false

  // Если у видео есть товар — по умолчанию открыта вкладка товаров, иначе комментарии
  const [activeTab, setActiveTab] = useState<TabType>(products.length > 0 ? 'products' : 'comments')
  const [mobilePanel, setMobilePanel] = useState<'products' | 'comments' | null>(null)
  const [reportOpen, setReportOpen] = useState(false)
  const handleReport = useCallback(() => { setReportOpen(true) }, [])

  // Счётчики, которые меняются после toggl'ов
  const [likeCount, setLikeCount] = useState(initialLikes)
  const [saveCount, setSaveCount] = useState(initialSaves)
  const [liked, setLiked] = useState(initialLiked)
  const [saved, setSaved] = useState(initialSaved)

  // Комментарии
  const [comments, setComments] = useState<Comment[]>([])
  const [commentText, setCommentText] = useState('')
  const [commentsLoaded, setCommentsLoaded] = useState(false)
  const [ownUserId, setOwnUserId] = useState<string | null>(null)
  const [commentCountState, setCommentCountState] = useState(initialComments)

  // Защита от гонки: два быстрых клика подряд оба видели «уже лайкнут»
  // и второй удалял запись, только что вставленную первым.
  const likePendingRef = useRef(false)
  const savePendingRef = useRef(false)

  const handleLike = useCallback(async (id: string) => {
    if (likePendingRef.current) return
    likePendingRef.current = true

    const supabase = createBrowserClient()
    const { data: { user } } = (await supabase?.auth.getUser()) || { data: { user: null } }
    if (!user) {
      likePendingRef.current = false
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
    } finally {
      likePendingRef.current = false
    }
  }, [])

  const handleSave = useCallback(async (id: string) => {
    if (savePendingRef.current) return
    savePendingRef.current = true

    const supabase = createBrowserClient()
    const { data: { user } } = (await supabase?.auth.getUser()) || { data: { user: null } }
    if (!user) {
      savePendingRef.current = false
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
    } finally {
      savePendingRef.current = false
    }
  }, [])

  const handleShare = useCallback(
    (id: string) => {
      trackEvent(id, 'video_shared')
      if (typeof navigator !== 'undefined' && navigator.share) {
        navigator
          .share({
            title,
            url: `${window.location.origin}/video/${id}`,
          })
          .catch(() => {})
      }
    },
    [title]
  )

  const loadComments = useCallback(async () => {
    if (commentsLoaded) return
    setCommentsLoaded(true)
    const result = await fetchComments(videoId)
    setComments(result)
    setCommentCountState(result.length)

    const profile = await getUserProfile()
    if (profile) setOwnUserId(profile.id)
  }, [videoId, commentsLoaded])

  const handlePostComment = useCallback(async () => {
    const text = commentText.trim()
    if (!text) return

    // Проверка авторизации
    const supabase = createBrowserClient()
    const { data: { user } } = (await supabase?.auth.getUser()) || { data: { user: null } }
    if (!user) {
      window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
      return
    }

    const result = await postComment(videoId, text)
    if (result) {
      setComments([...comments, result])
      setCommentCountState(comments.length + 1)
      setCommentText('')
    }
  }, [videoId, commentText, comments])

  const handleDeleteComment = useCallback(async (commentId: string) => {
    const ok = await deleteComment(commentId)
    if (ok) {
      setComments(comments.filter(c => c.id !== commentId))
      setCommentCountState(comments.length - 1)
    }
  }, [comments])

  // Подгружаем комментарии при первом открытии вкладки
  useEffect(() => {
    if (activeTab === 'comments' && !commentsLoaded) {
      loadComments()
    }
  }, [activeTab, commentsLoaded, loadComments])

  return (
    /* Корень слайда: relative — чтобы панель справа позиционировалась внутри слайда,
       а не относительно вьюпорта (иначе панели всех видео накладываются друг на друга). */
    <div className="relative w-full h-[100dvh] lg:h-screen bg-black overflow-hidden">

      {/* === ЦЕНТР: Видео + кнопки соц-действий === */}
      <div className="flex h-full items-center justify-center lg:gap-6 lg:p-4">
        <div className="flex-shrink-0 w-full h-full lg:w-auto lg:h-auto">
          <div
            className="relative w-full h-full lg:h-[calc(100vh-3rem)] rounded-none lg:rounded-[2rem] overflow-hidden bg-black lg:shadow-2xl"
            style={{ aspectRatio: '9/16' }}
          >
            <HlsPlayer
              hlsUrl={hlsUrl}
              isActive={isActive}
              onPlay={onVisible}
              onPause={onHidden}
            />

            {/* Описание видео — оверлей снизу */}
            <div className="absolute bottom-0 left-0 right-0 p-4 pb-16 lg:pb-4 bg-gradient-to-t from-black/80 to-transparent">
              <p className="text-white text-sm font-medium line-clamp-2">
                {description || authorName || ''}
              </p>
              <p className="text-white/60 text-xs mt-1">
                {(viewCount ?? 0).toLocaleString('ru-RU')} просмотров
              </p>
            </div>
          </div>
        </div>

        {/* Кнопки соц-действий: на десктопе рядом с видео */}
        <div className="hidden lg:block flex-shrink-0">
          <SocialActions
            videoId={videoId}
            likeCount={likeCount}
            commentCount={commentCountState}
            saveCount={saveCount}
            isLiked={liked}
            isSaved={saved}
            onLike={handleLike}
            onSave={handleSave}
            onShare={handleShare}
            onReport={handleReport}
            onPrev={onPrev}
            onNext={onNext}
            canPrev={canPrev}
            canNext={canNext}
          />
        </div>
      </div>

      {/* Кнопки соц-действий поверх видео на мобильных */}
      <div className="lg:hidden absolute right-1.5 bottom-24 z-20 scale-[0.8] origin-bottom-right">
        <SocialActions
          videoId={videoId}
          likeCount={likeCount}
          commentCount={commentCountState}
          saveCount={saveCount}
          isLiked={liked}
          isSaved={saved}
          onLike={handleLike}
          onSave={handleSave}
          onShare={handleShare}
          onReport={handleReport}
          onPrev={onPrev}
          onNext={onNext}
          canPrev={canPrev}
          canNext={canNext}
        />
      </div>

      {/* Мобильные кнопки «Товары / Комментарии» — открывают панель снизу */}
      <div className="md:hidden absolute inset-x-0 bottom-20 z-20 flex justify-center gap-2 px-4">
        {products.length > 0 && (
          <button
            onClick={() => setMobilePanel(mobilePanel === 'products' ? null : 'products')}
            className="px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/10 text-white text-xs font-medium"
          >
            🛍️ Товары {products.length > 1 ? `(${products.length})` : ''}
          </button>
        )}
        <button
          onClick={() => setMobilePanel(mobilePanel === 'comments' ? null : 'comments')}
          className="px-4 py-2 rounded-full bg-white/15 backdrop-blur-md border border-white/10 text-white text-xs font-medium"
        >
          💬 Комментарии {commentCountState > 0 ? `(${commentCountState})` : ''}
        </button>
      </div>

      {/* === ПАНЕЛЬ: автор + товары/комментарии ===
          desktop — карточка справа сверху; mobile — лист снизу. */}
      <div
        className={`absolute z-30 flex flex-col gap-3 overflow-y-auto
          ${
            mobilePanel
              ? 'inset-x-0 bottom-0 max-h-[72vh] rounded-t-3xl bg-black/90 backdrop-blur-2xl border-t border-white/10 p-3'
              : 'hidden'
          }
          md:flex md:inset-auto md:right-4 md:top-4 md:max-h-[calc(100vh-2rem)] md:w-full md:max-w-[320px] md:rounded-none md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none`}
      >
        {/* Закрыть лист — только на мобильных */}
        <div className="flex justify-end md:hidden">
          <button
            onClick={() => setMobilePanel(null)}
            className="w-8 h-8 rounded-full bg-white/10 text-white/70 flex items-center justify-center"
            aria-label="Закрыть панель"
          >
            ✕
          </button>
        </div>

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
              {authorId && !isOwnProfile && (
                <FollowButton authorId={authorId} size="sm" />
              )}
            </div>
          </div>
        )}

        {/* Товары / Комментарии */}
        <div className="rounded-3xl overflow-hidden bg-white/[0.04] backdrop-blur-xl border border-white/[0.06] shadow-2xl shadow-black/40">
          {/* Табы */}
          <div className="flex">
            <button
              onClick={() => setActiveTab('products')}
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
              onClick={() => setActiveTab('comments')}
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

          {/* Контент: рендерится ТОЛЬКО активная вкладка */}
          <div className="p-4">
            {activeTab === 'products' ? (
              products.length > 0 ? (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {products.length > 1 && (
                    <p className="text-[11px] text-white/35">
                      {products.length} товара в видео
                    </p>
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
                {/* Список комментариев */}
                <div className="max-h-64 overflow-y-auto space-y-3">
                  {comments.length === 0 ? (
                    <p className="text-white/40 text-sm">Комментариев пока нет</p>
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

                {/* Форма отправки */}
                <div className="pt-2 border-t border-white/10">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handlePostComment()
                        }
                      }}
                      maxLength={2000}
                      placeholder="Написать комментарий..."
                      className="flex-1 bg-white/5 text-white text-sm rounded-xl px-3 py-2 placeholder-white/30 focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
                      aria-label="Текст комментария"
                    />
                    <button
                      onClick={handlePostComment}
                      disabled={!commentText.trim() || commentText.length > 2000}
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
      </div>
    <ReportModal open={reportOpen} videoId={videoId} onClose={() => setReportOpen(false)} />
    </div>
  )
}