import { fetchFeedPage } from '@/lib/api/videos'
import PublicFeed from '@/components/player/PublicFeed'

/**
 * Лента рендерится на запрос, а не на сборке.
 *
 * Ловушка, на которую мы уже наступили: страница читает ленту из Supabase во
 * время `next build`, и если база недоступна (например, проект заблокирован по
 * квоте — `402`), сборка падает целиком. Третья сторона не должна делать
 * приложение неразворачиваемым.
 *
 * Отдельный `force-dynamic` не бьёт по нагрузке: сам запрос ленты кэшируется
 * `unstable_cache` с тегом `feed` и сбрасывается через `revalidateTag('feed')`.
 */
export const dynamic = 'force-dynamic'

export default async function TrendingPage() {
  const { items, nextOffset } = await fetchFeedPage({ sort: 'trending' })

  return (
    <div className="h-screen overflow-hidden bg-[var(--background)]">
      <PublicFeed items={items} nextOffset={nextOffset} sort="trending" />
    </div>
  )
}
