import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { isKnownCategory } from '@/lib/categories'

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
    .single()

  if (error) {
    console.error('Video update error:', error)
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  if (!data) {
    return NextResponse.json({ error: 'Видео не найдено' }, { status: 404 })
  }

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
    .select('id, creator_id')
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
    console.error('Video delete error:', error)
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  // Файл в Storage не удаляем: очистка хранилища — отдельная задача (см. спек 0007)
  return NextResponse.json({ success: true })
}
