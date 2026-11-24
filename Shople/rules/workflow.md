# Workflow Details

## Фаза 1: Подготовка (модуль 0)
1. Создать Next.js проект с TypeScript + Tailwind
2. Настроить тёмную тему по умолчанию
3. Подключить Supabase клиент (@supabase/ssr)
4. Проверить: `npm install`, `next dev` запускается

## Фаза 2: Бэкенд-фундамент (модули 1–2)
1. Создать Supabase schema (5 таблиц + RLS)
2. Настроить Auth через Supabase
3. Проверить: миграции применяются, auth работает

## Фаза 3: Публичная лента (модули 3–7)
1. react-vertical-feed → hls.js → product card → social → erid
2. Каждый модуль — отдельная страница/компонент
3. Проверить: лента показывает видео с товарами

## Фаза 4: Creator Studio (модули 8–13)
1. Dashboard → Library → Upload → Proxy → Analytics → Profiles
2. Auth-защищённые маршруты
3. Проверить: автор может загрузить видео и увидеть статистику

## Фаза 5: Интеграции и полировка (модули 14–15)
1. Mobzio диплинки + деплой на Vercel + Render
2. Адаптив, accessibility, E2E-тесты

## Правила проверки
- `tsc --noEmit` — без ошибок
- `next build` — собирается
- `npm test` — unit-тесты прошли
- `npm run test:e2e` — E2E прошли (для крупных модулей)

## Фиксированные зависимости
| Зависимость | Версия | Назначение |
|------------|--------|-----------|
| next | ^15.x | Фреймворк |
| @supabase/ssr | ^0.5.x | Auth + B |
| @supabase/supabase-js | ^2.x | B |
| hls.js | ^1.x | HLS-п |
| react-vertical-feed | latest | Лен |
| react-dropzone | ^14.x | Заг |
| tailwindcss | ^3.x | Ст |
