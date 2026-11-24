# Инвентаризация и бэклог расхождений

> **Статус:** исходная картина (фаза 0). Обновляется по мере закрытия пунктов.
> Источник: анализ кода, миграций, конфигов, доков + **проверка живой БД** (24.11.2026, read-only через REST).

---

## A. Что есть в коде (реально реализовано)

- Лента (`PublicFeed`, `FeedItem`), HLS-плеер (`HlsPlayer`), карточка товара (`ProductCard`).
- Соц-действия (`SocialActions`), erid-баннер, режим «чистый экран».
- Creator Studio: дашборд, библиотека, загрузка (`creatorstudio/*`).
- Личный кабинет: `profile`, `profile/videos|uploads|saved|settings`.
- Страницы `explore`, `trending`, `profile/[id]`.
- Supabase-клиенты `server`/`client` с graceful degradation (демо-режим при отсутствии env).
- Express-прокси `proxy/src/index.ts` (upload → VdoHide, вебхуки, Mobzio-заглушка).

## B. Чего нет (заявлено, но не реализовано)

- Реальных тестов: `harness/tests/` содержит только скелет `index.ts`. Unit/E2E не написаны.
- MCP-серверов `vdohide-server.js` и `mobzio-server.js` (на них ссылается `mcp/mcp-config.json`).
- Реального вызова Mobzio API (в прокси диплинк = переданный `productUrl`).
- Git-репозитория: `.git` отсутствует.

## C. Фактическое состояние живой БД (проверено через REST)

Supabase-проект **жив и доступен**: `https://xpfmgofhcethfretbevw.supabase.co`.
Publishable-ключ (`NEXT_PUBLIC_SUPABASE_ANON_KEY`) валиден и читает данные под RLS.

### Таблицы (проверка `select=*&limit=0`)

| Таблица | Статус | Замечание |
|---------|--------|-----------|
| `profiles` | ✅ есть | 0 строк |
| `videos` | ✅ есть | 0 строк |
| `products` | ✅ есть | 0 строк |
| `video_products` | ✅ есть | 0 строк |
| `video_events` | ❌ **нет** | нужна аналитике |
| `video_likes` | ❌ **нет** | нужна лайкам |
| `comments` | ❌ **нет** | нужна комментариям |

### Колонки (проверка `select=<колонка>`)

- `videos` **есть:** `id, creator_id, title, description, hls_url, thumbnail_url, status, duration_seconds, view_count, erid_token, created_at, updated_at`.
- `videos` **нет:** `vdohide_video_id` (на него пишет `proxy/src/index.ts` и ссылается `types/index.ts`).
- `profiles` **нет:** `bio` (есть в `types/index.ts` и ожидается в UI профиля).
- `products` **есть:** `id, marketplace, product_id, title, price, currency, image_url, deeplink, created_at` (`marketplace` — text, `price` — integer, есть `currency`).
- `video_products` **есть:** `video_id, product_id, position`.

### Вывод: три конфликтующих источника схемы

1. `supabase/setup.sql` — 4 таблицы, text-статусы, `description`/`duration_seconds`/`view_count`, `currency`, `position`. **Ближе всего к живой БД.**
2. `supabase/migrations/001_initial_schema.sql` — 7 таблиц, enum-типы, `vdohide_video_id`, `bio`, `rejected`, `video_events`/`video_likes`/`comments`.
3. Код (`types/index.ts`, `page.tsx`, `proxy/index.ts`) — смесь из обоих.

**Единого источника истины нет.** Живая БД ≠ миграция ≠ код.

## D. Расхождения «код ↔ живая БД» (приоритет)

> **Обновлено 25.11.2026 после нулевого цикла.** Статусы: ✅ закрыто / ⬜ открыто.

| # | Проблема | Статус | Чем закрыто |
|---|----------|--------|-------------|
| 1 | Нет таблиц `video_events`, `video_likes`, `comments` | ✅ | миграция `002_canonical_schema.sql` |
| 2 | Нет `videos.vdohide_video_id` | ✅ | миграция `002` (additive) |
| 3 | Нет `profiles.bio` | ✅ | миграция `002` |
| 4 | Статус видео: в БД `failed`, в коде `rejected` | ✅ | миграция `002`: enum `video_status`, конвертация `failed → rejected` |
| 5 | `marketplace`/`status` — text в БД, enum в миграции | ✅ | миграция `002`: приведены к enum |
| 6 | Дублирование кабинетов `/creatorstudio/*` и `/profile/*` | ✅ | `middleware.ts`: редирект `/creatorstudio/*` → `/profile` |
| 7 | Auth выключен: `middleware.ts` всегда `NextResponse.next()` | ✅ | включён Supabase SSR + защита маршрутов |
| 8 | Mobzio — заглушка | ⬜ | требует API-ключа; отдельный спек |
| 9 | Устаревшие доки: «5 таблиц», `react-vertical-feed`, `react-dropzone@^14` | ⬜ | актуализировать `rules/workflow.md`, `README.md` |
| 10 | Мёртвые ссылки: MCP-файлы, 16 тест-файлов, `.env.local.example` | ⬜ | создать недостающее или убрать ссылки |
| 11 | Нет `video_saves` (сохранения не персистились) | ✅ | миграция `003_video_saves.sql` |
| 12 | Дублирующиеся запросы ленты в `page.tsx`/`trending` с разным набором полей | ✅ | единая `fetchFeedVideos()` (см. ADR 0001) |
| 13 | Панель табов `position: fixed` рендерилась в каждом видео и накладывалась | ✅ | `absolute` внутри слайда (см. ADR 0001) |

## E. Инфраструктура окружения

- Node v24.13.1, npm 11.8.0, git 2.52.0 — доступны.
- `.env` и `.env.local` содержат `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY` (валидны, проект живой).
- `.env.local.example` отсутствует (README на него ссылается).
- Publishable-ключ работает; secret-ключ (для миграций/OpenAPI) в env **не хранится**. Миграции применяются вручную через Supabase SQL Editor.
- Git-репозиторий: `github.com/Erbuldick/Shople`, ветка `main`, пуш по SSH.

## F. Итог нулевого цикла

Закрыто:

1. ✅ Git инициализирован, baseline зафиксирован, репозиторий на GitHub.
2. ✅ Схема приведена к канону миграциями `002` (аддитивная) и `003`; данные сохранены.
3. ✅ Дублирование кабинетов устранено (редирект).
4. ✅ Auth включён.

Осталось (не блокирует):

- п. D8 (Mobzio) — нужен API-ключ.
- п. D9–D10 (доки и мёртвые ссылки) — технический долг документации.
- Тесты (`harness/tests/` пуст) — кандидат в отдельный спек.

Дальше — по утверждённым спекам. Текущий: `docs/specs/0001-feed-e2e.md`.
