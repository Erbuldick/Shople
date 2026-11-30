import { Skeleton, VideoGridSkeleton } from '@/components/ui/Skeleton'

export default function Loading() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="h-20 w-20 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <VideoGridSkeleton
          count={6}
          label="Загрузка профиля…"
          columns="grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
        />
      </div>
    </div>
  )
}
