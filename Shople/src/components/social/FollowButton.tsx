'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { followAuthor, unfollowAuthor, isFollowing } from '@/lib/api/follows'
import { useCurrentUserId } from '@/hooks/useCurrentUserId'

interface FollowButtonProps {
  authorId: string
  /** Начальное состояние — из SSR */
  initialFollowing?: boolean
  initialFollowers?: number
  /** Свой профиль — кнопку не показываем */
  isOwn?: boolean
  /** Показывать счётчик подписчиков рядом */
  showCount?: boolean
  size?: 'sm' | 'md'
}

export default function FollowButton({
  authorId,
  initialFollowing = false,
  initialFollowers,
  isOwn = false,
  showCount = false,
  size = 'md',
}: FollowButtonProps) {
  const { userId, ready } = useCurrentUserId()
  const router = useRouter()
  const [following, setFollowing] = useState(initialFollowing)
  const [loading, setLoading] = useState(false)
  const [followers, setFollowers] = useState<number | undefined>(initialFollowers)
  const [error, setError] = useState<string | null>(null)

  // Это моё видео/профиль — кнопки быть не должно
  const isSelf = isOwn || (ready && !!userId && userId === authorId)

  // Реальное состояние подписки из БД (иначе после перезагрузки кнопка «Подписаться»)
  useEffect(() => {
    if (!ready || !userId || isSelf) return

    let alive = true
    isFollowing(authorId)
      .then((value) => {
        if (alive) setFollowing(value)
      })
      .catch(() => {
        // тихо: остаёмся на initialFollowing
      })

    return () => {
      alive = false
    }
  }, [ready, userId, authorId, isSelf])

  const handleClick = useCallback(async () => {
    if (loading) return
    setLoading(true)
    setError(null)

    try {
      const result = following
        ? await unfollowAuthor(authorId)
        : await followAuthor(authorId)

      setFollowing(result.following)
      setFollowers(result.followers)
      // Инвалидируем RSC-кеш: иначе /following покажет старые данные
      router.refresh()
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Ошибка'

      if (message === 'Not authenticated' || message.includes('row-level security')) {
        window.location.href = `/login?redirect=${encodeURIComponent(window.location.pathname)}`
        return
      }

      // Не ломаем карточку: показываем короткую подпись и сбрасываем состояние
      if (message === 'Cannot follow yourself') {
        setError(null)
        return
      }

      setError('Не удалось')
    } finally {
      setLoading(false)
    }
  }, [authorId, following, loading, router])

  // До определения пользователя кнопку не рендерим — избегаем мигания
  if (!ready || isSelf) return null

  const sizeCls = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-sm'

  return (
    <div className="flex items-center gap-2 flex-shrink-0">
      <button
        onClick={handleClick}
        disabled={loading}
        className={`${sizeCls} font-medium rounded-xl transition-colors disabled:opacity-50 whitespace-nowrap ${
          following
            ? 'bg-white/10 text-white/70 hover:bg-white/15'
            : 'bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
        }`}
        aria-pressed={following}
        aria-label={following ? 'Отписаться от автора' : 'Подписаться на автора'}
      >
        {loading ? '…' : following ? 'Вы подписаны' : 'Подписаться'}
      </button>

      {showCount && typeof followers === 'number' && (
        <span className="text-xs text-white/40">{followers.toLocaleString('ru-RU')}</span>
      )}

      {error && <span className="text-xs text-red-400">{error}</span>}
    </div>
  )
}
