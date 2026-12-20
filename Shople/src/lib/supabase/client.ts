import { createBrowserClient as createClientFromSSR } from '@supabase/ssr'
import { isDemoMode } from '@/lib/demo/mode'

export function createBrowserClient() {
  // Демо: бэкенда нет и не будет. Возвращаем null, чтобы клиентские
  // компоненты не пытались обновлять старую сессию и не сыпали ошибками
  // в консоль на скриншотах.
  if (isDemoMode()) return null

  // Читаем env ЗДЕСЬ, а не на уровне модуля
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.warn('Supabase not configured — running in demo mode')
    console.warn('URL:', supabaseUrl)
    console.warn('Key present:', !!supabaseKey)
    return null
  }

  return createClientFromSSR(supabaseUrl, supabaseKey)
}

// Alias for backwards compatibility
export const createClient = createBrowserClient
