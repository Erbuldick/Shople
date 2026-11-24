# Модуль 2: Supabase Auth

## Цель
Настроить авторизацию через Supabase с @supabase/ssr, cookies и защитой Creator Studio.

### Файлы
1. `src/lib/supabase/client.ts` — createBrowserClient
2. `src/lib/supabase/server.ts` — createServerClient с cookies
3. `src/lib/supabase/middleware.ts` — middleware для защиты маршрутов
4. `src/middleware.ts` — Next.js middleware
5. `src/app/(auth)/login/page.tsx` — страница логина
6. `src/app/(auth)/logout/route.ts` — logout action
7. `src/app/creatorstudio/layout.tsx` — layout с проверкой auth

### Логин
- Email/password через Supabase Auth
- OAuth (опционально, в будущем)
- После первого входа — auto-create профиля в `profiles`

### Middleware
```typescript
// src/middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse } from 'next/server'

export function middleware(req: Request) {
  const res = NextResponse.next()
  const supabase = createServerClient(url, key, {
    cookies: {
      get(name) { return req.cookies.get(name)?.value },
      set(name, value) { /* ... */ },
      remove(name) { /* ... */ },
    },
  })
  await supabase.auth.getUser()
  return res
}

export const config = { matcher: ['/creatorstudio/:path*'] }
```

### Проверка
- [ ] `/login` работает (email/password)
- [ ] После login — редирект на `/creatorstudio`
- [ ] `/creatorstudio/*` недоступен без auth
- [ ] Profile создан в `profiles` при первом входе
- [ ] Cookies корректно синхронизированы

## Ссылки
- [@supabase/ssr](https://supabase.com/docs/guides/auth/server-side/nextjs)
