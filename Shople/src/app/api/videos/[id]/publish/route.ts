import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { HIDDEN_BY_REPORTS_REASON, REPORT_HIDE_THRESHOLD } from '@/lib/moderation'

export const runtime = 'nodejs'

/**
 * POST /api/videos/[id]/publish
 * id берётся из URL — тело запроса не требуется.
 */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: videoId } = await params
  if (!videoId) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: publicError('unauthorized') }, { status: 401 })
  }

  const { data: video, error: fetchError } = await supabase
    .from('videos')
    .select('id, creator_id, status, rejection_reason')
    .eq('id', videoId)
    .maybeSingle()

  if (fetchError) {
    logAndSanitize(fetchError, 'internal', 'publish-fetch')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  if (!video) {
    return NextResponse.json({ error: publicError('not_found') }, { status: 404 })
  }

  if (video.creator_id !== user.id) {
    return NextResponse.json({ error: publicError('forbidden') }, { status: 403 })
  }

  // Видео, скрытое по жалобам, автор не возвращает в ленту сам:
  // иначе модерация обходится одним запросом.
  const { count: reportCount } = await supabase
    .from('content_reports')
    .select('id', { count: 'exact', head: true })
    .eq('video_id', videoId)

  const hiddenByReports =
    video.rejection_reason === HIDDEN_BY_REPORTS_REASON ||
    (reportCount ?? 0) >= REPORT_HIDE_THRESHOLD

  if (hiddenByReports) {
    return NextResponse.json(
      { error: 'Видео скрыто по жалобам пользователей — публикация недоступна' },
      { status: 403 }
    )
  }

  if (video.status === 'published') {
    return NextResponse.json({ success: true, status: 'published' })
  }

  const { error: updateError } = await supabase
    .from('videos')
    .update({
      status: 'published',
      rejection_reason: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', videoId)
    .eq('creator_id', user.id)

  if (updateError) {
    logAndSanitize(updateError, 'internal', 'publish-update')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  revalidateTag('feed')
  return NextResponse.json({ success: true, status: 'published' })
}

// Отзыв публикации живёт в своём сегменте: /api/videos/[id]/reject
