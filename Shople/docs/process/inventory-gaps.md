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

| # | Проблема | Где | Следствие |
|---|----------|-----|-----------|
| 1 | Нет таблиц `video_events`, `video_likes`, `comments` | живая БД | `analytics.ts` (trackEvent), лайки/сохранения, комментарии падают (404) |
| 2 | Нет `videos.vdohide_video_id` | живая БД vs `proxy/index.ts` | вставка видео из прокси падает |
| 3 | Нет `profiles.bio` | живая БД vs `types/index.ts`/UI | поле био не сохраняется/не читается |
| 4 | Статус видео: в БД `failed` (setup), в коде `rejected` | `setup.sql` vs `types`/миграция | несовпадение значений статуса |
| 5 | `marketplace`/`status` — text в БД, enum в миграции | живая БД vs `001_initial_schema.sql` | расхождение типов |
| 6 | Дублирование кабинетов `/creatorstudio/*` и `/profile/*` | `src/app/` | две параллельные структуры, двойная логика |
| 7 | Auth выключен: `middleware.ts` всегда `NextResponse.next()` | `src/middleware.ts` | маршруты не защищены |
| 8 | Mobzio — заглушка | `proxy/src/index.ts` | диплинк = `productUrl`, нет реальной атрибуции |
| 9 | Устаревшие доки: «5 таблиц», `react-vertical-feed`, `react-dropzone@^14` | `rules/workflow.md`, `README.md` | доки не соответствуют факту |
| 10 | Мёртвые ссылки: MCP-файлы, 16 тест-файлов, `.env.local.example` | `mcp/`, `harness/`, README | ссылки ведут в никуда |

## E. Инфраструктура окружения

- Node v24.13.1, npm 11.8.0, git 2.52.0 — доступны.
- `.env` и `.env.local` содержат `NEXT_PUBLIC_SUPABASE_URL` и `NEXT_PUBLIC_SUPABASE_ANON_KEY` (валидны, проект живой).
- `.env.local.example` отсутствует (README на него ссылается).
- Publishable-ключ работает; secret-ключ (для миграций/OpenAPI) в env **не хранится**.

## F. Предлагаемый порядок закрытия (вход в спек №1)

1. Инициализировать git и зафиксировать baseline.
2. **Свести схему к одному канону** (новая миграция `002_canonical_schema.sql`):
   - добавить недостающие таблицы `video_events`, `video_likes`, `comments`;
   - добавить недостающие колонки (`videos.vdohide_video_id`, `profiles.bio`);
   - унифицировать статусы (`failed` ↔ `rejected`) и типы (text ↔ enum);
   - решить, какой файл — источник истины (`setup.sql` или `migrations/`).
3. Устранить дублирование кабинетов (п. D6).
4. Включить auth (п. D7).
5. Дальше — по утверждённому спеку №1.

> Пункты 1–4 — кандидаты в **«технический спринт нулевого цикла»**, согласуем отдельно до/в рамках спека №1. Пункт 2 — критический: без него ни аналитика, ни лайки, ни загрузка видео не заработают.
