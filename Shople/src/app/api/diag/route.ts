import { NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Временная диагностика окружения на деплое.
 * Не возвращает секреты — только длины/префиксы и текст ошибки Supabase.
 * Удалить после настройки деплоя.
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  const info = {
    urlOk: !!url && url.startsWith('https://'),
    urlLen: url?.length ?? 0,
    urlHost: (() => {
      try {
        return new URL(url!).hostname
      } catch {
        return null
      }
    })(),
    keyLen: key?.length ?? 0,
    keyPrefix: key ? key.slice(0, 14) : null,
    keySuffix: key ? key.slice(-8) : null,
    keyHasSpaces: key ? /\s/.test(key) : null,
    // SHA-256 (первые 16 hex) — позволяет сверить ключ побайтово, не раскрывая его
    keyHash: key ? createHash('sha256').update(key).digest('hex').slice(0, 16) : null,
    // Какие байты встречаются: если есть что-то кроме ASCII — увидим
    keyNonAscii: key ? /[^\x20-\x7E]/.test(key) : null,
    nodeEnv: process.env.NODE_ENV,
  }

  try {
    const supabase = await createClient()
    if (!supabase) {
      return NextResponse.json({ ...info, clientCreated: false }, { status: 200 })
    }

    const { data, error, count } = await supabase
      .from('videos')
      .select('id, status', { count: 'exact' })
      .limit(5)

    return NextResponse.json({
      ...info,
      clientCreated: true,
      errorMessage: error?.message ?? null,
      errorCode: (error as { code?: string } | null)?.code ?? null,
      visibleCount: count ?? null,
      rows: data ?? null,
    })
  } catch (e) {
    return NextResponse.json({
      ...info,
      clientCreated: false,
      thrown: e instanceof Error ? e.message : String(e),
    })
  }
}
