import { FeedSkeleton } from '@/components/ui/Skeleton'

/** Переход на ленту: рамка уже на месте, поэтому после загрузки ничего не прыгает. */
export default function Loading() {
  return <FeedSkeleton />
}
