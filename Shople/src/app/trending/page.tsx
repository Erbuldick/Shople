import { fetchFeedVideos } from '@/lib/api/videos'
import PublicFeed from '@/components/player/PublicFeed'

export default async function TrendingPage() {
  const items = await fetchFeedVideos({ sort: 'trending' })

  return (
    <div className="h-screen overflow-hidden bg-[var(--background)]">
      <PublicFeed items={items} />
    </div>
  )
}