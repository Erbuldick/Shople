import { fetchFeedPage } from '@/lib/api/videos'
import PublicFeed from '@/components/player/PublicFeed'

/**
 * Лента главной рендерится на запрос, а не на сборке — по той же причине,
 * что и `/trending`: недоступность источника данных не должна ронять `next build`.
 * Кэш самого запроса живёт в `unstable_cache` (тег `feed`).
 */
export const dynamic = 'force-dynamic'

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
