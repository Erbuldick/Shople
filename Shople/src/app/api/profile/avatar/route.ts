import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { logAndSanitize, publicError } from '@/lib/sanitize-error'
import { avatarFileName, isAllowedAvatarSize, isAllowedAvatarType } from '@/lib/avatar'
import { MAX_AVATAR_SIZE_MB } from '@/lib/constants'

export const runtime = 'nodejs'

const AVATAR_BUCKET = 'Avatars'
/** Префикс публичного URL объекта в этом bucket. */
const PUBLIC_MARKER = `/storage/v1/object/public/${AVATAR_BUCKET}/`

/**
 * Аватар профиля.
 *
 * Файл приходит уже ужатым до квадрата 512×512 (клиент), но сервер проверяет
 * тип и размер сам: клиент — не источник истины. Старый файл удаляем, иначе
 * в bucket копятся брошенные картинки.
 */

function storagePathFromUrl(url: string | null | undefined): string | null {
  if (!url) return null

  const index = url.indexOf(PUBLIC_MARKER)
  if (index === -1) return null

  const raw = url.slice(index + PUBLIC_MARKER.length).split('?')[0]
  if (!raw) return null

  try {
    return decodeURIComponent(raw)
  } catch {
    return raw
  }
}

/** POST /api/profile/avatar — загрузить новый аватар. */
export async function POST(req: NextRequest) {
  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: publicError('unauthorized') }, { status: 401 })
  }

  let formData: FormData
  try {
    formData = await req.formData()
  } catch {
    return NextResponse.json({ error: publicError('bad_request') }, { status: 400 })
  }

  const file = formData.get('avatar')
  if (!file || typeof file === 'string') {
    return NextResponse.json({ error: 'Не приложен файл изображения' }, { status: 400 })
  }

  const avatar = file as File

  if (!isAllowedAvatarType(avatar.type)) {
    return NextResponse.json(
      { error: 'Подойдёт JPEG, PNG или WebP' },
      { status: 400 }
    )
  }

  if (!isAllowedAvatarSize(avatar.size)) {
    return NextResponse.json(
      { error: `Файл больше ${MAX_AVATAR_SIZE_MB} МБ` },
      { status: 400 }
    )
  }

  const path = `${user.id}/${avatarFileName()}`

  try {
    const buffer = Buffer.from(await avatar.arrayBuffer())
    const { error: uploadError } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(path, buffer, {
        cacheControl: '31536000',
        upsert: false,
        contentType: avatar.type,
      })

    if (uploadError) {
      logAndSanitize(uploadError, 'internal', 'avatar-upload')
      return NextResponse.json({ error: publicError('internal') }, { status: 500 })
    }

    const { data: urlData } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path)
    const avatarUrl = urlData?.publicUrl

    if (!avatarUrl) {
      await supabase.storage.from(AVATAR_BUCKET).remove([path])
      return NextResponse.json({ error: publicError('internal') }, { status: 500 })
    }

    // Что было до загрузки — понадобится, чтобы убрать старый файл
    const { data: profile } = await supabase
      .from('profiles')
      .select('avatar_url')
      .eq('id', user.id)
      .maybeSingle()

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', user.id)

    if (updateError) {
      logAndSanitize(updateError, 'internal', 'avatar-update')
      // Новый файл не пригодился — не оставляем мусор
      await supabase.storage.from(AVATAR_BUCKET).remove([path])
      return NextResponse.json({ error: publicError('internal') }, { status: 500 })
    }

    const previousPath = storagePathFromUrl(profile?.avatar_url)
    if (previousPath && previousPath !== path) {
      const { error: removeError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .remove([previousPath])
      if (removeError) {
        console.warn('Old avatar cleanup failed:', removeError.message)
      }
    }

    revalidatePath('/profile', 'layout')

    return NextResponse.json({ avatarUrl })
  } catch (error) {
    logAndSanitize(error, 'internal', 'avatar-threw')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }
}

/** DELETE /api/profile/avatar — убрать аватар. */
export async function DELETE() {
  const supabase = await createClient()
  if (!supabase) {
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: publicError('unauthorized') }, { status: 401 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('id', user.id)
    .maybeSingle()

  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: null })
    .eq('id', user.id)

  if (error) {
    logAndSanitize(error, 'internal', 'avatar-reset')
    return NextResponse.json({ error: publicError('internal') }, { status: 500 })
  }

  const path = storagePathFromUrl(profile?.avatar_url)
  if (path) {
    const { error: removeError } = await supabase.storage.from(AVATAR_BUCKET).remove([path])
    if (removeError) console.warn('Avatar cleanup failed:', removeError.message)
  }

  revalidatePath('/profile', 'layout')

  return NextResponse.json({ avatarUrl: null })
}
