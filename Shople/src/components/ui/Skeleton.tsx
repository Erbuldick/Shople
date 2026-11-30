/**
 * Скелетоны загрузки.
 *
 * Задача — не «красивая пульсация», а предсказуемый каркас: место под контент
 * занято, поэтому после ответа ничего не прыгает. Размеры повторяют реальные
 * блоки (рамка 9/16 у ленты, сетка карточек у кабинета).
 */
import type { ReactNode } from 'react'

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`animate-pulse rounded-xl bg-white/[0.06] ${className}`} />
  )
}

/** Текст для скринридера: визуально скрыт, но озвучивается. */
function LoadingLabel({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>
}

/** Лента: рамка 9/16 по центру, столбец кнопок справа, карточка автора у края. */
export function FeedSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="feed-skeleton"
      className="flex h-screen w-full items-center justify-center gap-4 bg-[var(--background)] px-4"
    >
      <LoadingLabel>Загрузка ленты…</LoadingLabel>
      <Skeleton className="h-[calc(100vh-2rem)] aspect-[9/16] shrink-0 rounded-[2.5rem]" />
      <div className="hidden lg:flex flex-col gap-3 self-center">
        {Array.from({ length: 6 }).map((_, index) => (
          <Skeleton key={index} className="h-14 w-14 rounded-full" />
        ))}
      </div>
      <div className="hidden lg:flex w-[320px] self-center flex-col gap-3">
        <Skeleton className="h-20 w-full rounded-3xl" />
        <Skeleton className="h-72 w-full rounded-3xl" />
      </div>
    </div>
  )
}

/** Сетка 9/16 — «Мои видео», сохранённые, поиск. */
export function VideoGridSkeleton({
  count = 10,
  label = 'Загрузка видео…',
  columns = 'grid-cols-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6',
}: {
  count?: number
  label?: string
  columns?: string
}) {
  return (
    <div role="status" aria-busy="true" data-testid="video-grid-skeleton">
      <LoadingLabel>{label}</LoadingLabel>
      <div className={`grid gap-2.5 ${columns}`}>
        {Array.from({ length: count }).map((_, index) => (
          <Skeleton key={index} className="w-full aspect-[9/16] rounded-3xl" />
        ))}
      </div>
    </div>
  )
}

/** Список строк — настройки, дашборд, панель. */
export function RowListSkeleton({
  rows = 4,
  label = 'Загрузка…',
}: {
  rows?: number
  label?: string
}) {
  return (
    <div role="status" aria-busy="true" data-testid="row-list-skeleton" className="space-y-3">
      <LoadingLabel>{label}</LoadingLabel>
      {Array.from({ length: rows }).map((_, index) => (
        <Skeleton key={index} className="h-16 w-full rounded-2xl" />
      ))}
    </div>
  )
}

/** Страница видео: плеер 9/16 слева, текст справа. */
export function VideoPageSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="video-page-skeleton"
      className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-10 md:flex-row"
    >
      <LoadingLabel>Загрузка видео…</LoadingLabel>
      <Skeleton className="mx-auto h-[560px] aspect-[9/16] shrink-0 rounded-2xl md:mx-0" />
      <div className="flex-1 space-y-3">
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-20 w-full rounded-2xl" />
        <Skeleton className="h-20 w-full rounded-2xl" />
      </div>
    </div>
  )
}
