import { fetchFeedPage } from '@/lib/api/videos'
import PublicFeed from '@/components/player/PublicFeed'

export default async function Home() {
  const { items, nextOffset } = await fetchFeedPage({ sort: 'recent' })

  // Ориентир `main` один — он в NavContainer. Второй `<main>` ломал
  // навигацию по ориентирам для скринридеров.
  return (
    <div className="h-screen overflow-hidden">
      <PublicFeed items={items} nextOffset={nextOffset} sort="recent" />
    </div>
  )
}
