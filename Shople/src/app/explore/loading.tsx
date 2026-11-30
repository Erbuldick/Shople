import { Skeleton, VideoGridSkeleton } from '@/components/ui/Skeleton'

/** Поиск: шапка с полем и сетка карточек. */
export default function Loading() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="border-b border-white/5">
        <div className="max-w-6xl mx-auto px-4 py-4 space-y-3">
          <Skeleton className="h-12 w-full rounded-2xl" />
          <div className="flex gap-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-9 w-24 rounded-full" />
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        <Skeleton className="mb-4 h-7 w-40" />
        <VideoGridSkeleton count={8} label="Загрузка каталога…" columns="grid-cols-2 md:grid-cols-3 lg:grid-cols-4" />
      </div>
    </div>
  )
}
