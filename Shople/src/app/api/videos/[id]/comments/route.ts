import { NextResponse } from 'next/server'
import { createAnonClient } from '@/lib/supabase/anon'
import { mapCommentRow } from '@/lib/comment-map'
import { publicError } from '@/lib/sanitize-error'

export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * GET /api/videos/[id]/comments
 *
 * Чтение комментариев через свой origin: на телефоне браузерный клиент
 * Supabase иногда не завершает запрос, и панель остаётся на «Загрузка…».
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  if (!UUID.test(id)) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  const supabase = createAnonClient()
  if (!supabase) {
    return NextResponse.json([])
  }

  const { data, error } = await supabase
    .from('comments')
    .select(
      `
      id,
      video_id,
      user_id,
      text,
      created_at,
      profiles (display_name, avatar_url)
    `
    )
    .eq('video_id', id)
    .order('created_at', { ascending: true })
    .limit(100)

  if (error) {
    console.error('Fetch comments error:', error)
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  return NextResponse.json((data || []).map((row) => mapCommentRow(row)))
}
