import type { Comment } from '@/types'

type ProfileRow = {
  display_name?: string | null
  avatar_url?: string | null
}

type CommentRow = {
  id: string
  video_id: string
  user_id: string
  text: string
  created_at: string
  profiles?: ProfileRow | ProfileRow[] | null
}

/** PostgREST иногда отдаёт связь как массив из одной строки. */
export function mapCommentRow(row: CommentRow): Comment {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles

  return {
    id: row.id,
    video_id: row.video_id,
    user_id: row.user_id,
    text: row.text,
    created_at: row.created_at,
    profiles: profile
      ? {
          id: row.user_id,
          display_name: profile.display_name ?? null,
          avatar_url: profile.avatar_url ?? null,
          bio: null,
          created_at: '',
          updated_at: '',
        }
      : undefined,
  }
}
