# Workflow Details

> **Актуализировано 25.11.2026.** Процесс разработки описан в `docs/process/AI-DLC-SDD.md`.
> Этот файл — краткая шпаргалка по фазам и проверкам. Порядок работ — по спекам в `docs/specs/`.

## Фазы (фактическое состояние)

1. **Точка старта (нулевой цикл)** — ✅ закрыта: git, каноническая схема (`migrations/002`), `video_saves` (`003`), RLS для `videos` (`004`), auth, разведение кабинетов.
2. **Спек 0001 — лента end-to-end** — ✅ done.
3. **Спек 0002 — загрузка видео** — ✅ done.
4. **Спек 0003 — VdoHide HLS** — ⏸ ждёт API-ключ.
5. **Спек 0004 — комментарии** — ✅ реализован.
6. **Спек 0005 — тесты и стабилизация** — ✅ реализован (Vitest, 29 тестов).

## Схема БД (актуально)

7 таблиц: `profiles`, `videos`, `products`, `video_products`, `video_events`, `video_likes`, `comments` + `video_saves`.

Enum-типы: `video_status` (draft, processing, published, rejected), `marketplace` (wb, ozon, yandex, kaspi), `event_type` (6 значений).

Миграции: `supabase/migrations/001…004`. Применяются вручную через Supabase SQL Editor (secret-ключ в env не хранится).

## Правила проверки (Definition of Done)

Перед коммитом обязательно:

```bash
npx tsc --noEmit      # типы
npm test              # unit-тесты (Vitest)
npm run build         # сборка
```

E2E (Playwright) — запланированы, но пока не подключены (спек 0005, раздел Won't-have).

## Фактический стек

| Слой | Технология |
|---|---|
| Фронтенд | Next.js 15 (App Router) + React 19 + TypeScript |
| Стили | Tailwind CSS 3, тёмная тема |
| Лента | кастомная (snap-scroll + IntersectionObserver), без `react-vertical-feed` |
| Плеер | hls.js (HLS) + нативный `<video>` (MP4) |
| Загрузка | Supabase Storage, bucket `Videos`, лимит 100 МБ |
| БД/Auth | Supabase (Postgres + RLS + Auth через `@supabase/ssr`) |
| Тесты | Vitest + Testing Library (jsdom) |
| Прокси | Express на Render — **не задеплоен**, сохранён как референс для VdoHide |
| Деплой | Vercel (фронт), Render (прокси) — не настроен |

## Лента: где что

- `src/lib/api/videos.ts` — `fetchFeedVideos({ sort: 'recent' | 'trending' })`, единый источник данных ленты.
- `src/lib/api/social.ts` — `likeVideo`, `saveVideo` (браузерный клиент, RLS).
- `src/lib/api/comments.ts` — `fetchComments`, `postComment`, `deleteComment`.
- `src/lib/marketplace.ts` — `detectMarketplace`, `extractProductId` (чистые функции, покрыты тестами).
- `src/components/player/` — `PublicFeed` → `PublicFeedContent` → `FeedItem` → `HlsPlayer`.
