import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'

export const runtime = 'nodejs'

/**
 * POST /api/videos/[id]/report
 * Пожаловаться на видео. Один пользователь — одна жалоба на видео.
 * При 3+ жалобах видео автоматически скрывается (триггер в БД).
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: videoId } = await params
  if (!videoId) {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  let body: { reason?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  const reasonRaw = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (reasonRaw.length < 10) {
    return NextResponse.json(
      { error: 'Опишите проблему (минимум 10 символов)' },
      { status: 400 }
    )
  }
  const reason = reasonRaw.slice(0, 1000)

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: publicError('unauthorized') }, { status: 401 })
  }

  // Не даём жаловаться на своё видео
  const { data: video } = await supabase
    .from('videos')
    .select('creator_id')
    .eq('id', videoId)
    .maybeSingle()

  if (!video) {
    return NextResponse.json({ error: publicError('not_found') }, { status: 404 })
  }

  if (video.creator_id === user.id) {
    return NextResponse.json({ error: 'Нельзя жаловаться на своё видео' }, { status: 403 })
  }

  const { data: existing } = await supabase
    .from('content_reports')
    .select('id')
    .eq('video_id', videoId)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing) {
    return NextResponse.json({ error: 'Вы уже жаловались на это видео' }, { status: 409 })
  }

  const { error: insertError } = await supabase
    .from('content_reports')
    .insert({ video_id: videoId, user_id: user.id, reason })

  if (insertError) {
    logAndSanitize(insertError, 'internal', 'report-insert')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}