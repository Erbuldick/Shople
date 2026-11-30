import { Skeleton, VideoGridSkeleton } from '@/components/ui/Skeleton'

export default function Loading() {
  return (
    <div className="p-6 md:p-8 min-h-screen">
      <div className="mb-8 space-y-2">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-72" />
      </div>
      <VideoGridSkeleton label="Загрузка сохранённых…" />
    </div>
  )
}
