'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import FollowButton from '@/components/social/FollowButton'
import ProductCard from '@/components/product/ProductCard'
import MarketplaceCloud from '@/components/product/MarketplaceCloud'
import { groupProductsByMarketplace } from '@/lib/product-groups'
import { trackEvent } from '@/lib/analytics'
import {
  fetchComments,
  postComment,
  deleteComment,
  getUserProfile,
} from '@/lib/api/comments'
import { createBrowserClient } from '@/lib/supabase/client'
import { pluralize, PLURAL_FORMS } from '@/lib/plural'
import type { Marketplace } from '@/lib/marketplace'
import type { Comment } from '@/types'

export type InfoTab = 'products' | 'comments'

export interface InfoPanelProduct {
  id: string
  title: string
  price: string
  imageUrl: string
  deeplink: string
  affiliateUrl?: string | null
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
  /**
   * Состояние комментариев привязано к videoId. Если ответ пришёл от
   * предыдущего видео, он не показывается: панель не перемонтируется,
   * поэтому одного `setComments([])` в эффекте недостаточно — старый
   * список успевал отрисоваться на кадр под новым видео.
   */
  const [commentsState, setCommentsState] = useState<{
    videoId: string
    comments: Comment[]
    status: 'idle' | 'loading' | 'ready' | 'error'
  }>({ videoId, comments: [], status: 'idle' })

  const isCurrentVideo = commentsState.videoId === videoId
  const comments = isCurrentVideo ? commentsState.comments : []
  const commentsStatus = isCurrentVideo ? commentsState.status : 'idle'
  const commentsLoaded = commentsStatus === 'ready'

  // Черновик тоже не должен «переезжать» на другое видео
  const [draft, setDraft] = useState<{ videoId: string; text: string }>({ videoId, text: '' })
  const commentText = draft.videoId === videoId ? draft.text : ''

  const [ownUserId, setOwnUserId] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)

  // Защита от гонки: ответ по старому видео не должен перезаписать новое
  const currentVideoRef = useRef(videoId)
  const panelRef = useRef<HTMLDivElement>(null)
  const productsTabRef = useRef<HTMLButtonElement>(null)
  const commentsTabRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    currentVideoRef.current = videoId
  }, [videoId])

  // При смене видео внутренние списки начинают с начала, а не с той
  // позиции, до которой были докручены товары/комментарии прошлого видео.
  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    panel.scrollTop = 0
    panel.querySelectorAll<HTMLElement>('[data-panel-scroll]').forEach((el) => {
      el.scrollTop = 0
    })
  }, [videoId])

  const loadComments = useCallback(async () => {
    if (commentsStatus !== 'idle') return

    // Сразу помечаем «загрузка»: так UI не показывает «комментариев нет»
    // до того, как ответ действительно пришёл, и эффект не уходит
    // во второй запрос.
    setCommentsState({ videoId, comments: [], status: 'loading' })

    const requestVideoId = videoId
    try {
      const result = await fetchComments(videoId)
      if (currentVideoRef.current !== requestVideoId) {
        // Ответ устарел — при возврате на это видео загрузим заново
        setCommentsState({ videoId: requestVideoId, comments: [], status: 'idle' })
        return
      }

      setCommentsState({ videoId: requestVideoId, comments: result, status: 'ready' })
      onCommentCountChange?.(result.length)

      const profile = await getUserProfile()
      if (profile && currentVideoRef.current === requestVideoId) setOwnUserId(profile.id)
    } catch {
      if (currentVideoRef.current !== requestVideoId) {
        setCommentsState({ videoId: requestVideoId, comments: [], status: 'idle' })
        return
      }
      setCommentsState({ videoId: requestVideoId, comments: [], status: 'error' })
    }
  }, [videoId, commentsStatus, onCommentCountChange])

  useEffect(() => {
    if (activeTab === 'comments' && commentsStatus === 'idle') {
      void loadComments()
    }
  }, [activeTab, commentsStatus, loadComments])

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
    setSendError(null)
    const requestVideoId = videoId
    const result = await postComment(videoId, text)
    setSending(false)

    if (result && currentVideoRef.current === requestVideoId) {
      setCommentsState((prev) =>
        prev.videoId === requestVideoId
          ? { ...prev, comments: [...prev.comments, result], status: 'ready' }
          : { videoId: requestVideoId, comments: [result], status: 'ready' }
      )
      onCommentCountChange?.(comments.length + 1)
      setDraft({ videoId, text: '' })
      return
    }

    // Раньше ошибка отправки была не видна: поле просто оставалось заполненным
    if (currentVideoRef.current === requestVideoId) {
      setSendError('Не удалось отправить комментарий. Попробуйте ещё раз.')
    }
  }, [videoId, commentText, comments.length, onCommentCountChange, sending])

  const handleDeleteComment = useCallback(
    async (commentId: string) => {
      const ok = await deleteComment(commentId)
      if (!ok) return

      setCommentsState((prev) =>
        prev.videoId === videoId
          ? { ...prev, comments: prev.comments.filter((c) => c.id !== commentId) }
          : prev
      )
      onCommentCountChange?.(Math.max(0, comments.length - 1))
    },
    [videoId, comments.length, onCommentCountChange]
  )

  /**
   * Клавиатура вкладок: `←`/`→` переключают, `Home`/`End` — к краям.
   * Так работает паттерн ARIA Tabs; без этого вкладки доступны только мышью.
   */
  const handleTabKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, current: InfoTab) => {
      const target = event.currentTarget
      // Стрелки в поле ввода комментария обрабатываются полем, а не вкладками
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return

      const next: InfoTab | null =
        event.key === 'ArrowRight' || event.key === 'ArrowLeft'
          ? current === 'products'
            ? 'comments'
            : 'products'
          : event.key === 'Home'
            ? 'products'
            : event.key === 'End'
              ? 'comments'
              : null

      if (!next) return

      event.preventDefault()
      onTabChange(next)
      // Фокус переезжает на выбранную вкладку, иначе он остаётся на скрытой
      const ref = next === 'products' ? productsTabRef : commentsTabRef
      ref.current?.focus()
    },
    [onTabChange]
  )

  return (
    <div
      ref={panelRef}
      data-testid="info-panel"
      className="flex flex-col gap-3 h-full min-h-0 w-full"
    >
      {/* Автор */}
      {authorName && (
        <div className="rounded-3xl overflow-hidden bg-white/[0.04] backdrop-blur-xl border border-white/[0.06] shadow-2xl shadow-black/40 p-4">
          <div className="flex items-center gap-3">
            {authorAvatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={authorAvatar}
                alt={authorName}
                width={48}
                height={48}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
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

      {/* Товары / Комментарии — тянется до низа экрана, скролл внутри.
          Карточка автора фиксированной высоты, эта — забирает остаток
          (flex-1 + min-h-0), иначе панель обрывалась на последней карточке. */}
      <div className="rounded-3xl overflow-hidden bg-white/[0.04] backdrop-blur-xl border border-white/[0.06] shadow-2xl shadow-black/40 flex flex-col flex-1 min-h-0">
        <div className="flex shrink-0" role="tablist" aria-label="Товары и комментарии">
          <button
            id="tab-products"
            ref={productsTabRef}
            onClick={() => onTabChange('products')}
            onKeyDown={(event) => handleTabKeyDown(event, 'products')}
            className={`flex-1 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
              activeTab === 'products'
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/60 hover:bg-white/[0.03]'
            }`}
            aria-selected={activeTab === 'products'}
            aria-controls="info-tab-panel"
            tabIndex={activeTab === 'products' ? 0 : -1}
            role="tab"
          >
            Товары
          </button>
          <button
            id="tab-comments"
            ref={commentsTabRef}
            onClick={() => onTabChange('comments')}
            onKeyDown={(event) => handleTabKeyDown(event, 'comments')}
            className={`flex-1 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
              activeTab === 'comments'
                ? 'bg-white/10 text-white'
                : 'text-white/40 hover:text-white/60 hover:bg-white/[0.03]'
            }`}
            aria-selected={activeTab === 'comments'}
            aria-controls="info-tab-panel"
            tabIndex={activeTab === 'comments' ? 0 : -1}
            role="tab"
          >
            Комментарии
          </button>
        </div>

        <div
          id="info-tab-panel"
          role="tabpanel"
          aria-labelledby={`tab-${activeTab}`}
          tabIndex={0}
          className="p-4 flex-1 min-h-0 flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)]"
        >
          {activeTab === 'products' ? (
            products.length > 0 ? (
      <div data-panel-scroll className="space-y-2 flex-1 min-h-0 overflow-y-auto overscroll-contain scroll-thin">
                {groupProductsByMarketplace(products).map((group) => (
                  <MarketplaceCloud key={group.marketplace ?? 'unknown'} group={group}>
                    {group.items.map((item) => (
                      <ProductCard
                        key={item.id}
                        title={item.title}
                        price={item.price}
                        imageUrl={item.imageUrl}
                        deeplink={item.deeplink}
                        affiliateUrl={item.affiliateUrl ?? null}
                        marketplace={item.marketplace ?? null}
                        productId={item.productId ?? null}
                        videoId={videoId}
                        onBuy={() => trackEvent(videoId, 'product_clicked', item.id)}
                        showButton={true}
                      />
                    ))}
                  </MarketplaceCloud>
                ))}
              </div>
            ) : (
              <p className="text-white/40 text-sm">Товаров пока нет</p>
            )
          ) : (
            <div className="flex flex-col flex-1 min-h-0 gap-3">
              <div
                data-panel-scroll
                className="space-y-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scroll-thin"
              >
                {commentsStatus === 'error' ? (
                  <div className="space-y-2">
                    <p className="text-white/40 text-sm">Не удалось загрузить комментарии</p>
                    <button
                      type="button"
                      className="text-sm text-[var(--accent)]"
                      onClick={() =>
                        setCommentsState({ videoId, comments: [], status: 'idle' })
                      }
                    >
                      Повторить
                    </button>
                  </div>
                ) : comments.length === 0 ? (
                  <p className="text-white/40 text-sm">
                    {commentsLoaded ? 'Комментариев пока нет' : 'Загрузка…'}
                  </p>
                ) : (
                  comments.map((c) => (
                    <div key={c.id} className="flex gap-2 group">
                      {c.profiles?.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={c.profiles.avatar_url}
                          alt=""
                          width={28}
                          height={28}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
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

              {/* Поле ввода вне скролла: список листается, форма остаётся внизу */}
              <div className="pt-2 border-t border-white/10 shrink-0">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => {
                      setDraft({ videoId, text: e.target.value })
                      if (sendError) setSendError(null)
                    }}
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
                {sendError && (
                  <p role="alert" className="mt-1 text-[11px] text-red-400">
                    {sendError}
                  </p>
                )}
                {commentText.length > 1800 && (
                  <p className="mt-1 text-[11px] text-white/30 text-right">
                    {commentText.length}/2000
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Подсказка о комментариях — часть карточки, иначе под ней оставалась
              полоска пустоты и панель казалась короче экрана */}
          {commentCount > 0 && activeTab === 'products' && (
            <p className="shrink-0 border-t border-white/10 px-3 py-2 text-[11px] text-white/30 text-center">
              {pluralize(commentCount, PLURAL_FORMS.comments)} — открой вкладку
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
