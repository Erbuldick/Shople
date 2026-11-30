'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

interface ActionRailProps {
  videoId: string
  likeCount: number
  commentCount: number
  saveCount: number
  isLiked: boolean
  isSaved: boolean
  muted: boolean
  onLike?: (videoId: string, liked: boolean) => void
  onSave?: (videoId: string, saved: boolean) => void
  onShare?: (videoId: string) => void
  onReport?: (videoId: string) => void
  onToggleMute?: () => void
  onPrev?: () => void
  onNext?: () => void
  onComments?: () => void
  canPrev?: boolean
  canNext?: boolean
}

/**
 * Столбец кнопок справа от плеера.
 *
 * Три группы без разделительных линий:
 *   верх — звук,
 *   центр — лайк, комментарии, сохранение, шеринг,
 *   низ   — жалоба, предыдущее/следующее видео.
 */
export default function ActionRail({
  videoId,
  likeCount,
  commentCount,
  saveCount,
  isLiked,
  isSaved,
  muted,
  onLike,
  onSave,
  onShare,
  onReport,
  onToggleMute,
  onPrev,
  onNext,
  onComments,
  canPrev = false,
  canNext = false,
}: ActionRailProps) {
  /**
   * Озвучивание результата действия.
   *
   * Кнопка-переключатель сообщает состояние через `aria-pressed`, но сам факт
   * «лайк поставлен» скринридер не прочитает: меняется только цвет. Живой
   * регион добавляет короткую фразу, и только при реальном изменении —
   * при монтировании и листании он молчит.
   */
  const [announcement, setAnnouncement] = useState('')
  const previous = useRef({ isLiked, isSaved, muted })

  useEffect(() => {
    const before = previous.current
    let message = ''

    if (before.isLiked !== isLiked) {
      message = isLiked ? 'Добавлено в избранное' : 'Убрано из избранного'
    } else if (before.isSaved !== isSaved) {
      message = isSaved ? 'Сохранено' : 'Удалено из сохранённых'
    } else if (before.muted !== muted) {
      message = muted ? 'Звук выключен' : 'Звук включён'
    }

    previous.current = { isLiked, isSaved, muted }
    if (message) setAnnouncement(message)
  }, [isLiked, isSaved, muted])

  return (
    <div
      data-testid="action-rail"
      className="flex flex-col items-center justify-between h-full py-2"
    >
      <p role="status" aria-live="polite" className="sr-only" data-testid="rail-announcement">
        {announcement}
      </p>
      {/* Верх: звук */}
      <div data-testid="rail-top" className="flex flex-col items-center">
        <RailButton
          onClick={() => onToggleMute?.()}
          ariaLabel={muted ? 'Включить звук' : 'Выключить звук'}
          title={muted ? 'Включить звук' : 'Выключить звук'}
        >
          {muted ? <MutedIcon /> : <SoundIcon />}
        </RailButton>
      </div>

      {/* Центр: соц-действия */}
      <div data-testid="rail-center" className="flex flex-col items-center gap-4">
        <RailButton
          onClick={() => onLike?.(videoId, !isLiked)}
          ariaLabel="Нравится"
          pressed={isLiked}
          count={likeCount}
        >
          <LikeIcon filled={isLiked} />
        </RailButton>

        <RailButton
          onClick={() => onComments?.()}
          ariaLabel="Комментарии"
          count={commentCount}
        >
          <CommentIcon />
        </RailButton>

        <RailButton
          onClick={() => onSave?.(videoId, !isSaved)}
          ariaLabel="Сохранить"
          pressed={isSaved}
          count={saveCount}
        >
          <SaveIcon filled={isSaved} />
        </RailButton>

        <RailButton onClick={() => onShare?.(videoId)} ariaLabel="Поделиться">
          <ShareIcon />
        </RailButton>
      </div>

      {/* Низ: жалоба и навигация по ленте */}
      <div data-testid="rail-bottom" className="flex flex-col items-center gap-4">
        <RailButton onClick={() => onReport?.(videoId)} ariaLabel="Пожаловаться" title="Пожаловаться на видео">
          <ReportIcon />
        </RailButton>

        <RailButton
          onClick={() => onPrev?.()}
          ariaLabel="Предыдущее видео"
          title="Предыдущее видео"
          disabled={!canPrev || !onPrev}
        >
          <ChevronUpIcon />
        </RailButton>

        <RailButton
          onClick={() => onNext?.()}
          ariaLabel="Следующее видео"
          title="Следующее видео"
          disabled={!canNext || !onNext}
        >
          <ChevronDownIcon />
        </RailButton>
      </div>
    </div>
  )
}

function RailButton({
  children,
  onClick,
  ariaLabel,
  title,
  count,
  pressed,
  active = false,
  disabled = false,
}: {
  children: ReactNode
  onClick: () => void
  ariaLabel: string
  title?: string
  count?: number
  /** Переключатель: `undefined` — обычная кнопка, иначе `aria-pressed`. */
  pressed?: boolean
  active?: boolean
  disabled?: boolean
}) {
  const isActive = pressed ?? active

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-pressed={pressed}
      title={title}
      className="flex flex-col items-center gap-1.5 group disabled:opacity-25 disabled:cursor-not-allowed rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
    >
      <span
        className={`w-14 h-14 flex items-center justify-center rounded-full transition-all duration-200 ${
          isActive
            ? 'bg-[var(--accent)] text-white'
            : 'bg-white/10 text-white/60 group-hover:bg-white/20 group-hover:text-white'
        }`}
        aria-hidden="true"
      >
        {children}
      </span>
      {count !== undefined && (
        <span
          className={`text-xs font-medium ${isActive ? 'text-[var(--accent)]' : 'text-white/60'}`}
          aria-hidden="true"
        >
          {count > 0 ? count.toLocaleString('ru-RU') : '—'}
        </span>
      )}
    </button>
  )
}

function LikeIcon({ filled }: { filled: boolean }) {
  return (
    <svg className="w-7 h-7" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z" />
    </svg>
  )
}

function CommentIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 20.25c4.97 0 9-3.694 9-8.25s-4.03-8.25-9-8.25S3 7.444 3 12c0 2.104.859 4.023 2.273 5.48.432.447.74 1.04.586 1.641a4.483 4.483 0 01-.923 1.785A5.969 5.969 0 006 21c1.282 0 2.47-.402 3.445-1.087.81.22 1.668.337 2.555.337z" />
    </svg>
  )
}

function SaveIcon({ filled }: { filled: boolean }) {
  return (
    <svg className="w-7 h-7" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 21l-5-4-5 4V5a2 2 0 012-2h6a2 2 0 012 2v16z" />
    </svg>
  )
}

function ShareIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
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

function SoundIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
    </svg>
  )
}

function MutedIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
    </svg>
  )
}

function ChevronUpIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
    </svg>
  )
}

function ChevronDownIcon() {
  return (
    <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
    </svg>
  )
}
