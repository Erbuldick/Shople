# Модуль 0: Настройка Проекта

## Цель
Создать базовый Next.js проект с TypeScript, Tailwind CSS, тёмной темой и подключённым Supabase клиентом.

## Спецификация

### 1. Инициализация
```bash
npx create-next-app@latest shople --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"
```
- App Router ✅
- TypeScript ✅
- Tailwind CSS ✅
- ESLint ✅
- `src/` директория ✅
- Import alias `@/*` ✅

### 2. Структура папок после инициализации
```
src/
├── app/           ← Next.js App Router страницы
├── components/    ← React компоненты
├── lib/           ← Утилиты, Supabase клиент
├── types/         ← TypeScript типы
└── styles/        ← Глобальные стили
```

### 3. Зависимости
```json
{
  "dependencies": {
    "next": "^15.x",
    "react": "^19.x",
    "react-dom": "^19.x",
    "@supabase/ssr": "^0.5.x",
    "@supabase/supabase-js": "^2.x"
  },
  "devDependencies": {
    "typescript": "^5.x",
    "@types/node": "^20.x",
    "@types/react": "^19.x",
    "@types/react-dom": "^19.x",
    "tailwindcss": "^3.x",
    "eslint": "^8.x",
    "eslint-config-next": "^15.x"
  }
}
```

### 4. Тёмная тема
- `tailwind.config.ts`: `darkMode: 'class'`
- `src/app/layout.tsx`: `<html lang="ru" className="dark">`
- Tailwind `dark:` варианты по умолчанию

### 5. Supabase клиент
- `src/lib/supabase/client.ts` — createBrowserClient
- `src/lib/supabase/server.ts` — createServerClient
- `src/lib/supabase/middleware.ts` — createServerClient middleware

### 6. .env.local
```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

## Проверка
- [ ] `npm install` проходит без ошибок
- [ ] `next dev` запускается на localhost:3000
- [ ] Тёмная тема применяется по умолчанию
- [ ] Supabase клиент инициализируется без ошибок в консоли
- [ ] `tsc --noEmit` — без ошибок

## Ссылки
- [Next.js Docs](https://nextjs.org/docs)
- [Supabase SSR Docs](https://supabase.com/docs/guides/auth/server-side/nextjs)
- [Tailwind Dark Mode](https://tailwindcss.com/docs/dark-mode)
