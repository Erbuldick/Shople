import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'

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
    .select('id, creator_id, status')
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

/**
 * POST /api/videos/[id]/reject
 * Отклонить своё видео (снять с публикации/отозвать заявку).
 */
export async function PUT(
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

  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : null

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
    .select('id, creator_id')
    .eq('id', videoId)
    .maybeSingle()

  if (fetchError) {
    logAndSanitize(fetchError, 'internal', 'reject-fetch')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  if (!video) {
    return NextResponse.json({ error: publicError('not_found') }, { status: 404 })
  }

  if (video.creator_id !== user.id) {
    return NextResponse.json({ error: publicError('forbidden') }, { status: 403 })
  }

  const { error: updateError } = await supabase
    .from('videos')
    .update({
      status: 'rejected',
      rejection_reason: reason,
      updated_at: new Date().toISOString(),
    })
    .eq('id', videoId)
    .eq('creator_id', user.id)

  if (updateError) {
    logAndSanitize(updateError, 'internal', 'reject-update')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  revalidateTag('feed')
  return NextResponse.json({ success: true, status: 'rejected' })
}
