import type { Metadata } from 'next'
import { fetchExploreData } from '@/lib/api/explore'
import ExploreClient from '@/components/explore/ExploreClient'

export const metadata: Metadata = {
  title: 'Поиск — Shople',
  description: 'Поиск видео и товаров',
}

export default async function ExplorePage() {
  const data = await fetchExploreData()
  return <ExploreClient data={data} />
}
