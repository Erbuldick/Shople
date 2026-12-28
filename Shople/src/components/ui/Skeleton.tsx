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

/**
 * Скелетон ленты: повторяет раскладку `FeedStage` один в один.
 *
 * Важна не «красивая пульсация», а геометрия: экран телефона по центру,
 * столбец кнопок справа от него, панель автора у правого края. Раньше здесь
 * все три блока центрировались одной группой — и после загрузки всё съезжало.
 *
 * Классы ниже намеренно скопированы из реальных компонентов:
 * `FeedStage` (каркас), `ActionRail` и `InfoPanel` (внутренности).
 */
export function FeedSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      data-testid="feed-skeleton"
      className="flex h-dvh w-full bg-black"
    >
      <LoadingLabel>Загрузка ленты…</LoadingLabel>

      {/* Центр: тот же кадр 9:16, что и у живой ленты */}
      <div className="flex flex-1 min-w-0 items-center justify-center lg:gap-4 lg:px-4">
        <Skeleton className="aspect-[9/16] h-[min(100dvh,calc(100vw*16/9))] w-[min(100vw,calc(100dvh*9/16))] rounded-none lg:h-[calc(100vh-2rem)] lg:w-auto lg:flex-shrink-0 lg:rounded-[2.5rem]" />

        {/* ActionRail: звук сверху, соц-действия по центру, жалоба и листание снизу */}
        <div className="hidden lg:flex h-[calc(100vh-2rem)] w-14 flex-shrink-0 flex-col items-center justify-between py-2">
          <Skeleton className="w-14 h-14 rounded-full" />

          <div className="flex flex-col items-center gap-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="flex flex-col items-center gap-1.5">
                <Skeleton className="w-14 h-14 rounded-full" />
                <Skeleton className="h-3 w-6 rounded-md" />
              </div>
            ))}
          </div>

          <div className="flex flex-col items-center gap-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex flex-col items-center gap-1.5">
                <Skeleton className="w-14 h-14 rounded-full" />
                <Skeleton className="h-3 w-6 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Правый край: автор, вкладки, список */}
      <div className="hidden lg:flex h-[calc(100vh-2rem)] w-[320px] xl:w-[360px] flex-shrink-0 my-4 mr-4 min-w-0">
        <div className="flex flex-col gap-3 h-full w-full">
          {/* Карточка автора: p-4 + аватар 40 px */}
          <Skeleton className="h-[88px] w-full rounded-3xl" />

          {/* Вкладки «Товары» / «Комментарии»: py-3 + строка текста */}
          <Skeleton className="h-[45px] w-full rounded-3xl" />

          {/* Содержимое активной вкладки */}
          <div className="rounded-3xl bg-white/[0.04] border border-white/[0.06] p-3 flex-1 space-y-3 overflow-hidden">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3">
                <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-4/5 rounded-md" />
                  <Skeleton className="h-3 w-1/3 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        </div>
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
