import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'

export const runtime = 'nodejs'

/**
 * POST /api/videos/[id]/publish
 * id берётся из URL — тело запроса не требуется (ранее ожидалось body.videoId,
 * из-за чего клиент получал 500 на пустом теле).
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

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: publicError('unauthorized') }, { status: 401 })
  }

  const { data: video, error: fetchError } = await supabase
    .from('videos')
    .select('id, creator_id')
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

  const { error: updateError } = await supabase
    .from('videos')
    .update({ status: 'published', updated_at: new Date().toISOString() })
    .eq('id', videoId)
    .eq('creator_id', user.id)

  if (updateError) {
    logAndSanitize(updateError, 'internal', 'publish-update')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  revalidateTag('feed')
  return NextResponse.json({ success: true, status: 'published' })
}
