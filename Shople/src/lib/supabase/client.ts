import { createBrowserClient as createClientFromSSR } from '@supabase/ssr'

type BrowserClient = ReturnType<typeof createClientFromSSR>

let cachedClient: BrowserClient | null | undefined

export function createBrowserClient() {
  if (cachedClient !== undefined) return cachedClient

  // Читаем env ЗДЕСЬ, а не на уровне модуля
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseKey) {
    console.warn('Supabase not configured — running in demo mode')
    console.warn('URL:', supabaseUrl)
    console.warn('Key present:', !!supabaseKey)
    cachedClient = null
    return null
  }

  // Один клиент на вкладку: несколько экземпляров на iOS Safari
  // могут зависнуть на восстановлении сессии, и комментарии не грузятся.
  cachedClient = createClientFromSSR(supabaseUrl, supabaseKey)
  return cachedClient
}

// Alias for backwards compatibility
export const createClient = createBrowserClient
