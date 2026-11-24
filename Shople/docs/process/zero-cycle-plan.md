# Нулевой цикл — план и варианты решений

> **Статус:** предложение на аппрув. Ничего не применяется до твоего решения.
> Связано: [inventory-gaps.md](./inventory-gaps.md), [AI-DLC-SDD.md](./AI-DLC-SDD.md).

Нулевой цикл («точка старта») приводит проект в рабочее состояние перед спеком №1. Состоит из: git (уже в процессе), канонизация схемы БД, auth, устранение дублирования кабинетов.

---

## 0. Git — статус

- ✅ `git init` выполнен в корне `pet-project-3` (включая `.gigacode`).
- ✅ 207 файлов закоммичены; секреты (`*.env`, `.env.local`), `node_modules/`, `.next/` исключены.
- ✅ Baseline-коммит `ac32574`, ветка `main`, запушено в `github.com/Erbuldick/Shople` (SSH).
- ℹ️ Пуш потребовал расширенных прав: git (cygwin) не мог создать signal-pipe внутри песочницы.

---

## ⚠️ Важная поправка: «БД пустая» — не доказано

Моя проверка шла под **publishable (anon)** ключом, а RLS может **скрывать** строки, не давая ошибки:

- `videos`/`products`/`video_products` возвращали `[]` — но политики на чтение могут отсутствовать или ограничивать выборку;
- `profiles` под RLS виден только владельцу → `[]` вообще ничего не доказывает.

**Вывод:** утверждение «0 строк ⇒ nоль риска при drop» **не подтверждено**. Поэтому рекомендация меняется:

- **Не вариант B (drop/recreate)** — без service-ключа невозможно гарантировать отсутствие данных.
- **Рекомендация: вариант A** — аддитивная миграция: `ADD COLUMN`, `CREATE TABLE IF NOT EXISTS`, `ALTER TYPE ... ADD VALUE`. Существующие данные не трогаем, риск нулевой при любом их наличии.

Проверить фактическое наличие строк можно только service-ключом (или SQL-редактором Supabase с `select count(*)`).

---

## 1. Решение: каноническая схема БД (главное)

### Исходные факты (проверено через REST, 24.11.2026)

- Живая БД: таблицы `profiles`, `videos`, `products`, `video_products` (все **пустые**).
- **Отсутствуют:** `video_events`, `video_likes`, `comments` → аналитика, лайки, комментарии не работают.
- `videos` нет колонки `vdohide_video_id` (на неё пишет прокси), `profiles` нет `bio`.
- `status`/`marketplace` — text в БД; в коде/типах — enum-значения; статус в БД `failed`, в коде `rejected`.
- В репо три источника схемы: `setup.sql`, `migrations/001_initial_schema.sql`, код (`types/index.ts`, `page.tsx`, `proxy/index.ts`) — ни один не совпадает с живой БД.

### Целевая (каноническая) схема

| Таблица | Колонки | Изменения vs живая БД |
|---------|---------|----------------------|
| `profiles` | id, display_name, avatar_url, bio, created_at, updated_at | **− `email`** (остаётся в `auth.users`), + `bio` |
| `videos` | id, creator_id, title, description, hls_url, thumbnail_url, **vdohide_video_id**, status, erid_token, duration_seconds, view_count, created_at, updated_at | + `vdohide_video_id`; `status` → enum |
| `products` | id, marketplace, product_id, title, price, currency, image_url, deeplink, created_at | `marketplace` → enum; `price` → `numeric(12,2)` |
| `video_products` | video_id, product_id, position | без изменений |
| `video_events` | id, video_id, event_type, created_at | **новая** |
| `video_likes` | id, video_id, user_id, created_at, UNIQUE(video_id, user_id) | **новая** |
| `comments` | id, video_id, user_id, text, created_at | **новая** |

Enum-типы: `video_status` (draft, processing, published, **rejected**), `marketplace` (wb, ozon, yandex, kaspi), `event_type` (**6 значений**: video_started, video_completed, product_clicked, video_liked, video_saved, video_shared).

**Ключевое архитектурное решение:** `videos.creator_id`, `video_likes.user_id`, `comments.user_id` ссылаются на **`profiles(id)`**, а не на `auth.users(id)`. Иначе PostgREST-embed `profiles(...)` в ленте не сработает (нет FK-связи).

**Приватность:** `profiles.email` удалён — email живёт только в `auth.users`. Профиль публично читаем и содержит лишь публичные поля.

### ✅ Принятое решение (25.11.2026)

- **Вариант B — drop + recreate.** Владелец выбрал осознанно, зная о риске потери данных.
- **Применение — Supabase SQL Editor**, вручную.
- Файл: `supabase/migrations/002_canonical_schema.sql` (в транзакции, с проверкой count перед запуском и проверками после).
- ⚠️ «БД пустая» не доказано (RLS скрывает строки под anon-ключом) — поэтому в файле перед DDL дан запрос `count(*)` для ручной проверки.

### Последствия для кода (сделать ПОСЛЕ применения миграции)

| # | Что | Почему | Файл |
|---|-----|--------|------|
| 1 | Убрать `email` из `insert` в `profiles` | колонки больше нет | `src/components/auth/RegisterForm.tsx:53-59` |
| 2 | Убрать `email` из типа `Profile` | колонки больше нет | `src/types/index.ts:3` |
| 3 | Профиль создаёт триггер `handle_new_user()` | дублирующая вставка из формы больше не нужна | `RegisterForm.tsx` |

Порядок важен: править код до применения миграции нельзя — текущая БД имеет `profiles.email NOT NULL`, и вставка без email упадёт.


---

## 2. Решение: кабинеты (`/creatorstudio` vs `/profile`)

Сейчас в коде оба. `ARCHITECTURE_PLAN.md` планировал переезд `creatorstudio → profile`.

- **Вариант:** оставить каноном `/profile` (полнее: dashboard/videos/uploads/saved/settings), `/creatorstudio` удалить, старые ссылки — редирект на `/profile`.
- **Рекомендация:** так и сделать. Альтернатива (оставить оба) — плодит дублирование и путаницу в навигации.

## 3. Решение: auth

Сейчас `src/middleware.ts` всегда пропускает (`NextResponse.next()`), защита маршрутов не работает.

- **Вариант:** включить Supabase Auth в middleware (session refresh через `@supabase/ssr`), матчер — `/profile/:path*` и `/api/:path*` (+ редирект старых `/creatorstudio/*`).
- **Рекомендация:** включить. Код клиентов (`supabase/server.ts`, `client.ts`) уже готов; профиль авто-создаётся триггером `handle_new_user()` (нужно подтвердить, что триггер есть в живой БД).

---

## Следующие шаги (после применения миграции)

1. **Ты** применяешь `002_canonical_schema.sql` в Supabase → SQL Editor.
2. Я правлю 3 точки кода из таблицы последствий (RegisterForm, types).
3. Включаем auth (`middleware.ts`) и переносим `creatorstudio → profile`.
4. Проверяем: `tsc --noEmit`, `next build`, лента грузится с БД.
5. Закрываем нулевой цикл коммитом и переходим к **спеку №1**.

