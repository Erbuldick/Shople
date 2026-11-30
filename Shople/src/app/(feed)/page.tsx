import { fetchFeedPage } from '@/lib/api/videos'
import PublicFeed from '@/components/player/PublicFeed'

export default async function Home() {
  const { items, nextOffset } = await fetchFeedPage({ sort: 'recent' })
  return (
    <main>
      <PublicFeed items={items} nextOffset={nextOffset} sort="recent" />
    </main>
  )
}
