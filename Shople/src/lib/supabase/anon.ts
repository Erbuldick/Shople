import { createClient as createSupabaseClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Клиент без cookies — только для данных, доступных анонимно
 * (опубликованные видео, товары, агрегаты).
 *
 * Нужен там, где нельзя обращаться к `cookies()`: например, внутри
 * `unstable_cache` — иначе кеш превращается в динамический.
 */
export function createAnonClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !key) return null

  return createSupabaseClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
