import { createClient } from '@/lib/supabase/server'
import { fetchIsFollowing } from '@/lib/api/follows-server'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import FollowButton from '@/components/social/FollowButton'
import { isDemoMode } from '@/lib/demo/mode'
import {
  DEMO_AUTHOR_STATS,
  DEMO_AUTHORS,
  DEMO_USER,
  demoAuthorVideos,
} from '@/lib/demo/fixtures'

interface AuthorVideo {
  id: string
  title: string
  thumbnail_url: string | null
  status: string
}

export default async function AuthorProfilePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params

  // Демо: профиль и видео из фикстур, Supabase не опрашивается
  if (isDemoMode()) {
    const author = DEMO_AUTHORS[id]
    if (!author) notFound()

    const videos = demoAuthorVideos(id)

    return (
      <AuthorProfileView
        profile={{
          display_name: author.displayName,
          username: author.username,
          avatar_url: author.avatarUrl,
          bio: author.bio,
        }}
        videoCount={videos.length}
        followersCount={DEMO_AUTHOR_STATS[id]?.followers ?? 0}
        isFollowing={false}
        isOwnProfile={id === DEMO_USER.id}
        videos={videos}
        authorId={id}
      />
    )
  }

  const supabase = await createClient()
  if (!supabase) {
    notFound()
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select(`
      id,
      display_name,
      username,
      avatar_url,
      bio,
      videos (
        id,
        title,
        thumbnail_url,
        status,
        created_at
      )
    `)
    .eq('id', id)
    .order('created_at', { ascending: false, referencedTable: 'videos' })
    .single()

  if (!profile) {
    notFound()
  }

  const { count } = await supabase
    .from('videos')
    .select('id', { count: 'exact', head: true })
    .eq('creator_id', id)
    .eq('status', 'published')

  // Подписки, текущий пользователь и состояние подписки
  const [{ count: followersCount }, { data: { user: currentUser } }, isFollowing] = await Promise.all([
    supabase.from('follows').select('*', { count: 'exact', head: true }).eq('following_id', id),
    supabase.auth.getUser(),
    fetchIsFollowing(id),
  ])

  const isOwnProfile = !!currentUser && currentUser.id === id

  // RLS отдаёт автору и черновики. На публичной странице показываем только
  // опубликованное — иначе счётчик «Видео» не сходился с сеткой.
  const publishedVideos = ((profile.videos ?? []) as AuthorVideo[]).filter(
    (video) => video.status === 'published'
  )

  return (
    <AuthorProfileView
      profile={profile}
      videoCount={count ?? 0}
      followersCount={followersCount ?? 0}
      isFollowing={isFollowing}
      isOwnProfile={isOwnProfile}
      videos={publishedVideos}
      authorId={id}
    />
  )
}

/** Разметка профиля: одна на демо- и реальные данные. */
function AuthorProfileView({
  profile,
  videoCount,
  followersCount,
  isFollowing,
  isOwnProfile,
  videos,
  authorId,
}: {
  profile: {
    display_name: string | null
    username: string | null
    avatar_url: string | null
    bio: string | null
  }
  videoCount: number
  followersCount: number
  isFollowing: boolean
  isOwnProfile: boolean
  videos: AuthorVideo[]
  authorId: string
}) {
  return (
    <div className="min-h-screen bg-[var(--background)] text-white">
      {/* Header с градиентом */}
      <div className="relative h-64 bg-gradient-to-br from-[var(--accent)]/20 to-purple-500/20">
        <div className="absolute -bottom-16 left-8">
          {profile.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profile.avatar_url}
              alt={profile.display_name || 'Avatar'}
              width={120}
              height={120}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-32 h-32 rounded-full border-4 border-[var(--background)] object-cover"
            />
          ) : (
            <div className="w-32 h-32 rounded-full bg-[var(--surface-card)] border-4 border-[var(--background)] flex items-center justify-center text-5xl">
              👤
            </div>
          )}
        </div>
      </div>

      {/* Info */}
      <div className="pt-24 px-4 sm:px-8 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row items-start justify-between mb-8 gap-4">
          <div className="flex-1">
            <h1 className="text-4xl text-white mb-2">
              {profile.display_name || 'Анонимный автор'}
            </h1>
            {profile.username && (
              <p className="text-white/40 text-sm mb-1">@{profile.username}</p>
            )}
            {profile.bio && (
              <p className="text-white/50 max-w-xl">{profile.bio}</p>
            )}

            {/* Кнопки для своего профиля */}
            {isOwnProfile && (
              <div className="flex flex-wrap gap-3 mt-6">
                <Link
                  href="/profile"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--accent)] text-white font-medium rounded-xl hover:bg-[var(--accent-hover)] transition-all duration-200"
                >
                  📊 Перейти в кабинет
                </Link>
                <Link
                  href="/profile/uploads"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 text-white font-medium rounded-xl hover:bg-white/20 transition-all duration-200"
                >
                  📤 Загрузить видео
                </Link>
              </div>
            )}
          </div>

          {/* Stats + подписка */}
          <div className="flex items-center gap-8">
            <div className="text-center">
              <div className="text-3xl font-bold text-[var(--accent)]">{videoCount}</div>
              <div className="text-xs text-white/40 font-medium">Видео</div>
            </div>
            <div className="text-center">
              <div className="text-3xl font-bold text-[var(--accent)]">{followersCount}</div>
              <div className="text-xs text-white/40 font-medium">Подписчики</div>
            </div>
            <FollowButton
              authorId={authorId}
              isOwn={isOwnProfile}
              initialFollowing={isFollowing}
              size="md"
            />
          </div>
        </div>

        {/* Videos Grid */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl text-white/90">Видео</h2>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {videos.map((video) => (
            <div
              key={video.id}
              className="aspect-[9/16] bg-[var(--surface-card)] rounded-2xl overflow-hidden relative group hover:scale-[1.02] transition-all duration-300"
            >
              {video.thumbnail_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={video.thumbnail_url}
                  alt={video.title}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-white/20 text-4xl">
                  🎬
                </div>
              )}
              <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                <p className="text-sm text-white font-medium line-clamp-2">{video.title}</p>
              </div>
            </div>
          ))}
          {!videos.length && (
            <div className="col-span-full text-center py-20 text-white/20">
              Нет видео
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
