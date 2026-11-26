import type { Metadata } from 'next'
import Link from 'next/link'
import { fetchFollowingFeed } from '@/lib/api/follows-server'
import PublicFeed from '@/components/player/PublicFeed'

export const metadata: Metadata = {
  title: 'Подписки — Shople',
  description: 'Новые видео авторов, на которых вы подписаны',
}

export default async function FollowingPage() {
  const items = await fetchFollowingFeed()

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[100dvh] lg:h-full text-center px-4">
        <div className="text-5xl mb-6 opacity-50">👥</div>
        <h1 className="text-xl text-white/70 font-medium mb-2">
          Вы пока ни на кого не подписаны
        </h1>
        <p className="text-white/40 text-sm mb-8 max-w-sm">
          Подпишитесь на авторов в ленте — их новые видео появятся здесь
        </p>
        <Link href="/" className="fade-button inline-flex">
          Смотреть ленту
        </Link>
      </div>
    )
  }

  return (
    <div className="h-[100dvh] lg:h-full overflow-hidden bg-[var(--background)]">
      <PublicFeed items={items} />
    </div>
  )
}
