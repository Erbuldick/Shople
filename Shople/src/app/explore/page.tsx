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
  if (process.env.NODE_ENV !== 'production' && delay === '1') {
    await new Promise((resolve) => setTimeout(resolve, 1500))
  }

  const data = await fetchExploreData()
  return <ExploreClient data={data} />
}
