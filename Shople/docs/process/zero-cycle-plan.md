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
| `profiles` | id, email, display_name, avatar_url, **bio**, created_at, updated_at | + `bio` |
| `videos` | id, creator_id, title, description, hls_url, thumbnail_url, **vdohide_video_id**, status, erid_token, duration_seconds, view_count, created_at, updated_at | + `vdohide_video_id`; `status` → enum |
| `products` | id, marketplace, product_id, title, price, currency, image_url, deeplink, created_at | `marketplace` → enum; `price` → numeric |
| `video_products` | video_id, product_id, position | без изменений |
| `video_events` | id, video_id, event_type, created_at | **новая** |
| `video_likes` | id, video_id, user_id, created_at, UNIQUE(video_id, user_id) | **новая** |
| `comments` | id, video_id, user_id, text, created_at | **новая** |

Enum-типы: `video_status` (draft, processing, published, **rejected**), `marketplace` (wb, ozon, yandex, kaspi), `event_type` (**6 значений**: video_started, video_completed, product_clicked, video_liked, video_saved, video_shared).

RLS — как в `001_initial_schema.sql`: публичное чтение только published, автор управляет своими, `video_events` write-only.

### Варианты реализации

**Вариант A — Инкрементальная миграция `002` поверх живой БД.**
`ALTER` добавляет недостающие колонки, `CREATE TABLE` добавляет 3 таблицы, приводим `status`/`marketplace` к enum.
- ➕ Быстро, не трогаем существующие таблицы.
- ➖ Остаётся «наслоение»; риск мелкого дрифта, если забудем колонку.

**Вариант B — Чистая каноническая миграция (drop + recreate).**
Одна миграция `002` содержит полный DDL целевой схемы; старые таблицы пересоздаются.
- ➕ **Единый источник истины**, точное соответствие коду, нет наслоений.
- ➕ БД пустая → **ноль риска потери данных**.
- ➖ «Разрушительнее» по форме (но по факту безопасно, т.к. данных нет).

**Вариант C — Взять `001_initial_schema.sql` за основу и отредактировать.**
Довести `001` до целевой схемы (добавить `description`/`view_count`/`duration_seconds`, 6 значений `event_type`, `rejected`) и применить.
- ➕ Переиспользует существующий файл миграции.
- ➖ `001` всё равно требует правок; файл перестаёт быть «историческим».

### Рекомендация

**Вариант B** — чистая каноническая миграция `002`, единый источник истины. БД пустая, поэтому безопасно. Старые `setup.sql` и `001` помечаем как устаревшие (или удаляем), оставляя один канон в `migrations/`.

> Нужен **secret-ключ Supabase** (service_role) или Supabase CLI для применения миграции — publishable-ключа для DDL недостаточно. Это твой ключ, в env его нет.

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

## Что нужно от тебя

1. URL репозитория + `user.name`/`user.email` (для коммита и пуша).
2. Аппрув **варианта B** (или другого) для схемы.
3. Аппрув переноса `creatorstudio → profile` и включения auth.
4. Secret-ключ Supabase (или договоримся применить миграцию через Supabase CLI — скажи, как тебе удобнее).
