import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { isKnownCategory } from '@/lib/categories'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import {
  removeVideo,
  videoObjectFromUrl,
  type VideoObjectRef,
} from '@/lib/video-storage'

export const runtime = 'nodejs'

/** PATCH /api/videos/[id] — редактирование своего видео */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase не настроен' }, { status: 500 })
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: { title?: unknown; description?: unknown; category?: unknown }
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: 'Некорректный JSON' }, { status: 400 })
  }

  const patch: Record<string, unknown> = {}

  if (typeof body.title === 'string') {
    const title = body.title.trim()
    if (!title) {
      return NextResponse.json({ error: 'Название не может быть пустым' }, { status: 400 })
    }
    if (title.length > 200) {
      return NextResponse.json({ error: 'Название длиннее 200 символов' }, { status: 400 })
    }
    patch.title = title
  }

  if (typeof body.description === 'string' || body.description === null) {
    const description = typeof body.description === 'string' ? body.description.trim() : null
    if (description && description.length > 2000) {
      return NextResponse.json({ error: 'Описание длиннее 2000 символов' }, { status: 400 })
    }
    patch.description = description || null
  }

  if (body.category !== undefined) {
    if (body.category !== null && !isKnownCategory(body.category as string)) {
      return NextResponse.json({ error: 'Неизвестная категория' }, { status: 400 })
    }
    patch.category = body.category
  }

  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ error: 'Нечего обновлять' }, { status: 400 })
  }

  const { data, error } = await supabase
    .from('videos')
    .update(patch)
    .eq('id', id)
    .eq('creator_id', user.id)
    .select('id, title, description, category')
    .maybeSingle()

  if (error) {
    logAndSanitize(error, 'bad_request', 'video-update')
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  // RLS + фильтр по creator_id: пустой ответ = видео нет или оно чужое
  if (!data) {
    return NextResponse.json({ error: publicError('not_found') }, { status: 404 })
  }

  revalidateTag('feed')
  return NextResponse.json({ success: true, video: data })
}

/** DELETE /api/videos/[id] — удаление своего видео */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase не настроен' }, { status: 500 })
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Проверяем владельца явно, чтобы вернуть внятную ошибку
  const { data: existing } = await supabase
    .from('videos')
    .select('id, creator_id, hls_url, thumbnail_url')
    .eq('id', id)
    .maybeSingle()

  if (!existing) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 })
  }

  if (existing.creator_id !== user.id) {
    return NextResponse.json({ error: 'Можно удалять только свои видео' }, { status: 403 })
  }

  const { error } = await supabase
    .from('videos')
    .delete()
    .eq('id', id)
    .eq('creator_id', user.id)

  if (error) {
    logAndSanitize(error, 'bad_request', 'video-delete')
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  // Очищаем файлы в хранилище (best-effort: не блокируем удаление записи).
  // Видео может лежать в R2 (новые) или в Supabase Storage (старые), обложка —
  // всегда в Storage, поэтому группируем по провайдеру, а не по типу файла.
  const refs = [existing.hls_url, existing.thumbnail_url]
    .map((url) => videoObjectFromUrl(url))
    .filter((ref): ref is VideoObjectRef => ref !== null)

  const r2Keys = refs.filter((ref) => ref.provider === 'r2').map((ref) => ref.key)
  const storagePaths = refs.filter((ref) => ref.provider === 'supabase').map((ref) => ref.key)

  for (const key of r2Keys) {
    try {
      await removeVideo(supabase, key, 'r2')
    } catch (error) {
      console.warn('R2 cleanup failed:', error instanceof Error ? error.message : error)
    }
  }

  if (storagePaths.length > 0) {
    const { error: storageError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .remove(storagePaths)

    if (storageError) {
      console.warn('Storage cleanup failed:', storageError.message)
    }
  }

  revalidateTag('feed')
  return NextResponse.json({
    success: true,
    storageCleaned: refs.length > 0,
  })
}

const STORAGE_BUCKET = 'Videos'
