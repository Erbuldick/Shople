import type { Metadata } from 'next'
import { fetchExploreData } from '@/lib/api/explore'
import ExploreClient from '@/components/explore/ExploreClient'

export const metadata: Metadata = {
  title: 'Поиск — Shople',
  description: 'Поиск видео и товаров',
}

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ delay?: string }>
}) {
  // Только для e2e: искусственная задержка, чтобы увидеть loading.tsx.
  const { delay } = await searchParams
  // ?delay=1 — только для e2e (CI всегда, локально — вне production).
  const e2eDelay =
    delay === '1' && (process.env.CI === 'true' || process.env.NODE_ENV !== 'production')
  if (e2eDelay) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }

  const data = await fetchExploreData()
  return <ExploreClient data={data} />
}
