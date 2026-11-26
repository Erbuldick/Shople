import { fetchFeedVideos } from '@/lib/api/videos'
import PublicFeed from '@/components/player/PublicFeed'

export default async function Home() {
  const items = await fetchFeedVideos({ sort: 'recent' })

  return (
    <div className="h-[100dvh] lg:h-full overflow-hidden bg-[var(--background)]">
      <PublicFeed items={items} />
    </div>
  )
}