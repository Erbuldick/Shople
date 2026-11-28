'use client'

import { useState, useRef } from 'react'

interface SocialActionsProps {
  videoId: string
  likeCount?: number
  commentCount?: number
  saveCount?: number
  isLiked?: boolean
  isSaved?: boolean
  onLike?: (videoId: string, liked: boolean) => void
  onSave?: (videoId: string, saved: boolean) => void
  onShare?: (videoId: string) => void
  onReport?: (videoId: string) => void
  /** Глобальное состояние звука (кнопка в мобильной панели) */
  muted?: boolean
  onToggleMute?: () => void
  /** Переключение на предыдущее / следующее видео */
  onPrev?: () => void
  onNext?: () => void
  canPrev?: boolean
  canNext?: boolean
  /** vertical (по умолчанию, для ленты) или horizontal (для страницы видео) */
  orientation?: 'vertical' | 'horizontal'
}

export default function SocialActions({
  videoId,
  likeCount = 0,
  commentCount = 0,
  saveCount = 0,
  isLiked = false,
  isSaved = false,
  onLike,
  onSave,
  onShare,
  onReport,
  muted = false,
  onToggleMute,
  onPrev,
  onNext,
  canPrev = false,
  canNext = false,
  orientation = 'vertical',
}: SocialActionsProps) {
  const [liked, setLiked] = useState(isLiked)
  const [saved, setSaved] = useState(isSaved)
  const [likeCountState, setLikeCountState] = useState(likeCount)
  const isProcessingRef = useRef(false)

  const handleLike = () => {
    if (isProcessingRef.current) return
    isProcessingRef.current = true

    const newLiked = !liked
    setLiked(newLiked)
    setLikeCountState(prev => newLiked ? prev + 1 : Math.max(0, prev - 1))

    onLike?.(videoId, newLiked)

    setTimeout(() => {
      isProcessingRef.current = false
    }, 500)
  }

  const handleSave = () => {
    if (isProcessingRef.current) return
    isProcessingRef.current = true

    const newSaved = !saved
    setSaved(newSaved)
    onSave?.(videoId, newSaved)

    setTimeout(() => {
      isProcessingRef.current = false
    }, 500)
  }

  const handleShare = () => {
    if (isProcessingRef.current) return
    isProcessingRef.current = true

    onShare?.(videoId)

    setTimeout(() => {
      isProcessingRef.current = false
    }, 500)
  }

  // Кнопка действия — кружок
  const ActionButton = ({
    active,
    children,
    count,
    onClick,
    ariaLabel,
  }: {
    active: boolean
    children: React.ReactNode
    count: number
    onClick: () => void
    ariaLabel: string
  }) => (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 group"
      aria-label={ariaLabel}
    >
      <div className={`
        w-14 h-14 flex items-center justify-center rounded-full transition-all duration-200
        ${active
          ? 'bg-[var(--accent)] text-white'
          : 'bg-white/10 text-white/60 group-hover:bg-white/20 group-hover:text-white'
        }
      `}>
        {children}
      </div>
      <span className={`
        text-xs font-medium
        ${active ? 'text-[var(--accent)]' : 'text-white/60'}
      `}>
        {count > 0 ? count.toLocaleString('ru-RU') : '—'}
      </span>
    </button>
  )

  const isHorizontal = orientation === 'horizontal'
  const containerCls = isHorizontal
    ? 'flex flex-row items-center gap-3'
    : 'flex flex-col items-center gap-6'

  return (
    <div className={containerCls}>
      {/* Sound — глобальное состояние ленты */}
      {onToggleMute && (
        <button
          onClick={onToggleMute}
          className="w-14 h-14 flex items-center justify-center rounded-full bg-white/10 text-white/60 hover:bg-white/20 hover:text-white transition-colors"
          aria-label={muted ? 'Включить звук' : 'Выключить звук'}
          title={muted ? 'Включить звук' : 'Выключить звук'}
        >
          {muted ? (
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
            </svg>
          ) : (
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            </svg>
          )}
        </button>
      )}

      {/* Like */}
      <ActionButton
        active={liked}
        count={likeCountState}
        onClick={handleLike}
        ariaLabel="Нравится"
      >
        <svg
          className="w-7 h-7"
          fill={liked ? 'currentColor' : 'none'}
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
          />
        </svg>
      </ActionButton>

      {/* Comment */}
      <ActionButton
        active={false}
        count={commentCount}
        onClick={() => {}}
        ariaLabel="Комментарии"
      >
        <svg
          className="w-7 h-7"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
          />
        </svg>
      </ActionButton>

      {/* Save */}
      <ActionButton
        active={saved}
        count={saveCount}
        onClick={handleSave}
        ariaLabel="Сохранить"
      >
        <svg
          className="w-7 h-7"
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"
          />
        </svg>
      </ActionButton>

      {/* Share */}
      <ActionButton
        active={false}
        count={0}
        onClick={handleShare}
        ariaLabel="Поделиться"
      >
        <svg
          className="w-7 h-7"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"
          />
        </svg>
      </ActionButton>

      {/* Report — если передан onReport */}
      {onReport && (
        <button
          onClick={() => onReport(videoId)}
          className="w-14 h-14 flex items-center justify-center rounded-full bg-white/10 text-white/60 hover:bg-white/20 hover:text-[var(--accent)] transition-colors"
          aria-label="Пожаловаться"
          title="Пожаловаться на видео"
        >
          <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
            <circle cx="12" cy="5" r="2.4" />
            <circle cx="12" cy="12" r="2.4" />
            <circle cx="12" cy="19" r="2.4" />
          </svg>
        </button>
      )}

      {/* Navigation arrows */}
      {(onPrev || onNext) && (
        <div className="flex flex-col gap-4">
          <button
            onClick={onPrev}
            disabled={!canPrev || !onPrev}
            className="w-14 h-14 flex items-center justify-center rounded-full bg-white/10 text-white/60 hover:bg-white/20 hover:text-white transition-colors disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-white/10"
            aria-label="Предыдущее видео"
            title="Предыдущее видео"
          >
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 15l7-7 7 7" />
            </svg>
          </button>
          <button
            onClick={onNext}
            disabled={!canNext || !onNext}
            className="w-14 h-14 flex items-center justify-center rounded-full bg-white/10 text-white/60 hover:bg-white/20 hover:text-white transition-colors disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-white/10"
            aria-label="Следующее видео"
            title="Следующее видео"
          >
            <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" />
            </svg>
          </button>
        </div>
      )}
    </div>
  )
}
