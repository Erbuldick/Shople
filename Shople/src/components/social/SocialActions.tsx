'use client'

import { useEffect, useRef, useState } from 'react'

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
  /** Открыть комментарии (на мобильных — bottom-sheet) */
  onComments?: (videoId: string) => void
  /** Открыть товары. Без обработчика кнопки нет. */
  onProducts?: (videoId: string) => void
  productCount?: number
  /** Без кружка: только иконка. Для мобильной ленты. */
  plain?: boolean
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

/** Пауза, защищающая от двойного тапа по одной кнопке. */
const TAP_GUARD_MS = 400

/**
 * Кнопки социальных действий.
 *
 * Раньше у компонента было собственное состояние счётчиков, которое никогда
 * не синхронизировалось с родителем: при ошибке сервера кнопка оставалась
 * «нажатой», а при обновлении данных из SSR — показывала старое. Теперь
 * родитель передаёт источник истины, а локальный счётчик только сглаживает
 * задержку сети.
 */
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
  onComments,
  onProducts,
  productCount = 0,
  plain = false,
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

  // Отдельные блокировки: общий флаг раньше глушил «Сохранить» сразу после лайка
  const likeLockRef = useRef(false)
  const saveLockRef = useRef(false)
  const shareLockRef = useRef(false)

  // Данные из родителя — источник истины (в т.ч. откат после ошибки)
  useEffect(() => {
    setLiked(isLiked)
  }, [isLiked, videoId])

  useEffect(() => {
    setSaved(isSaved)
  }, [isSaved, videoId])

  useEffect(() => {
    setLikeCountState(likeCount)
  }, [likeCount, videoId])

  const handleLike = () => {
    if (likeLockRef.current) return
    likeLockRef.current = true

    const next = !liked

    // Оптимистично: снимаем блокировку по таймеру, чтобы не «залипнуть»
    setLiked(next)
    setLikeCountState((count) => Math.max(0, count + (next ? 1 : -1)))
    onLike?.(videoId, next)

    setTimeout(() => {
      likeLockRef.current = false
    }, TAP_GUARD_MS)
  }

  const handleSave = () => {
    if (saveLockRef.current) return
    saveLockRef.current = true

    const next = !saved
    setSaved(next)
    onSave?.(videoId, next)

    setTimeout(() => {
      saveLockRef.current = false
    }, TAP_GUARD_MS)
  }

  const handleShare = () => {
    if (shareLockRef.current) return
    shareLockRef.current = true

    onShare?.(videoId)

    setTimeout(() => {
      shareLockRef.current = false
    }, TAP_GUARD_MS)
  }

  const isHorizontal = orientation === 'horizontal'
  const containerCls = isHorizontal
    ? 'flex flex-row items-center gap-3'
    : plain
      ? 'flex flex-col items-center gap-3'
      : 'flex flex-col items-center gap-6'

  return (
    <div className={containerCls}>
      {/* Sound — глобальное состояние ленты */}
      {onToggleMute && (
        <button
          onClick={onToggleMute}
          className={iconButtonClass(plain, false)}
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
        pressed={liked}
        count={likeCountState}
        onClick={handleLike}
        ariaLabel="Нравится"
        plain={plain}
      >
        <LikeIcon filled={liked} />
      </ActionButton>

      {onProducts && (
        <ActionButton
          active={false}
          count={productCount}
          onClick={() => onProducts(videoId)}
          ariaLabel="Товары"
          plain={plain}
        >
          <ProductsIcon />
        </ActionButton>
      )}

      {/* Comment — раньше клик ничего не делал */}
      <ActionButton
        active={false}
        count={commentCount}
        onClick={() => onComments?.(videoId)}
        disabled={!onComments}
        ariaLabel="Комментарии"
        plain={plain}
      >
        <CommentIcon />
      </ActionButton>

      {/* Save */}
      <ActionButton
        active={saved}
        pressed={saved}
        count={saveCount}
        onClick={handleSave}
        ariaLabel="Сохранить"
        plain={plain}
      >
        <SaveIcon filled={saved} />
      </ActionButton>

      {/* Share */}
      <ActionButton active={false} count={0} onClick={handleShare} ariaLabel="Поделиться" plain={plain}>
        <ShareIcon />
      </ActionButton>

      {/* Report — если передан onReport */}
      {onReport && (
        <button
          onClick={() => onReport(videoId)}
          className={iconButtonClass(plain, false)}
          aria-label="Пожаловаться"
          title="Пожаловаться на видео"
        >
          <ReportIcon />
        </button>
      )}

      {/* Navigation arrows */}
      {(onPrev || onNext) && (
        <div className={isHorizontal ? 'flex flex-row gap-4' : 'flex flex-col gap-4'}>
          <button
            onClick={onPrev}
            disabled={!canPrev || !onPrev}
            className={`${iconButtonClass(plain, false)} disabled:opacity-25 disabled:cursor-not-allowed`}
            aria-label="Предыдущее видео"
            title="Предыдущее видео"
          >
            <ChevronUpIcon />
          </button>
          <button
            onClick={onNext}
            disabled={!canNext || !onNext}
            className={`${iconButtonClass(plain, false)} disabled:opacity-25 disabled:cursor-not-allowed`}
            aria-label="Следующее видео"
            title="Следующее видео"
          >
            <ChevronDownIcon />
          </button>
        </div>
      )}
    </div>
  )
}

function ActionButton({
  active,
  pressed,
  children,
  count,
  onClick,
  ariaLabel,
  disabled = false,
  plain = false,
}: {
  active: boolean
  /** Переключатель: `undefined` — обычная кнопка, иначе `aria-pressed`. */
  pressed?: boolean
  children: React.ReactNode
  count: number
  onClick: () => void
  ariaLabel: string
  disabled?: boolean
  plain?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex flex-col items-center gap-1.5 group disabled:cursor-default rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      aria-label={ariaLabel}
      aria-pressed={pressed}
    >
      <div className={`${iconButtonClass(plain, active)} ${disabled ? 'opacity-60' : ''}`} aria-hidden="true">
        {children}
      </div>
      <span
        className={`
        text-xs font-medium
        ${active ? 'text-[var(--accent)]' : 'text-white/60'}
      `}
        aria-hidden="true"
      >
        {count > 0 ? count.toLocaleString('ru-RU') : '—'}
      </span>
    </button>
  )
}

function iconButtonClass(plain: boolean, active: boolean) {
  if (plain) {
    return `min-w-11 min-h-11 flex items-center justify-center transition-colors drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] ${
      active ? 'text-[var(--accent)]' : 'text-white'
    }`
  }
  return `w-14 h-14 flex items-center justify-center rounded-full transition-all duration-200 ${
    active
      ? 'bg-[var(--accent)] text-white'
      : 'bg-white/10 text-white/60 hover:bg-white/20 hover:text-white'
  }`
}

function ProductsIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z"
      />
    </svg>
  )
}

function LikeIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      className="w-7 h-7"
      fill={filled ? 'currentColor' : 'none'}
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
  )
}

function CommentIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z"
      />
    </svg>
  )
}

function SaveIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      className="w-7 h-7"
      fill={filled ? 'currentColor' : 'none'}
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
  )
}

function ShareIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 15V4" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 7.5L12 4l3.5 3.5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13v5a2 2 0 002 2h10a2 2 0 002-2v-5" />
    </svg>
  )
}

function ReportIcon() {
  return (
    <svg className="w-7 h-7" fill="currentColor" viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="5" r="2.4" />
      <circle cx="12" cy="12" r="2.4" />
      <circle cx="12" cy="19" r="2.4" />
    </svg>
  )
}

function ChevronUpIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M5 15l7-7 7 7" />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" />
    </svg>
  )
}
