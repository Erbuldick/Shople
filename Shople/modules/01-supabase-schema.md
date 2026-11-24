# Модуль 1: Supabase Schema

## Цель
Создать 7 таблиц с RLS-политиками и миграциями в Supabase.

## Таблицы

### 1. profiles
| Column | Type | Notes |
|--------|------|-------|
| id | uuid → auth.users.id | PK, CASCADE |
| email | text | |
| display_name | text | |
| avatar_url | text | |
| bio | text | |
| created_at | timestamptz | DEFAULT NOW() |
| updated_at | timestamptz | AUTO UPDATE |

### 2. videos
| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK (gen_random_uuid()) |
| creator_id | uuid → profiles.id | FK, CASCADE, NOT NULL |
| title | text | NOT NULL |
| vdohide_video_id | text | HLS-ID от VdoHide |
| hls_url | text | |
| thumbnail_url | text | |
| status | video_status enum | draft, processing, published, rejected |
| erid_token | text | |
| created_at | timestamptz | DEFAULT NOW() |
| updated_at | timestamptz | AUTO UPDATE |

### 3. products
| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| marketplace | marketplace enum | wb, ozon, yandex, kaspi |
| product_id | text | ID товара на маркетплейсе |
| title | text | NOT NULL |
| price | numeric | |
| image_url | text | |
| deeplink | text | Mobzio URL |
| created_at | timestamptz | |

### 4. video_products (m2m)
| Column | Type | Notes |
|--------|------|-------|
| video_id | uuid → videos.id | FK, CASCADE, PK part |
| product_id | uuid → products.id | FK, CASCADE, PK part |

### 5. video_events (write-only)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| video_id | uuid → videos.id | FK, CASCADE |
| event_type | event_type enum | video_started, video_completed, product_clicked |
| created_at | timestamptz | |

### 6. video_likes
| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| video_id | uuid → videos.id | FK, CASCADE |
| user_id | uuid → auth.users.id | FK, CASCADE |
| created_at | timestamptz | |
| UNIQUE(video_id, user_id) | | |

### 7. comments
| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| video_id | uuid → videos.id | FK, CASCADE |
| user_id | uuid → auth.users.id | FK, CASCADE |
| text | text | NOT NULL |
| created_at | timestamptz | |

## RLS Политики

| Таблица | Тип | Политика |
|---------|-----|----------|
| profiles | SELECT | own profile only |
| profiles | UPDATE | own profile only |
| profiles | INSERT | anyone (auth.uid() = id) |
| videos | SELECT | published для всех, свои для автора |
| videos | INSERT/UPDATE/DELETE | creator_id = auth.uid() |
| products | SELECT | все публично |
| products | INSERT | только авторизованные |
| video_products | SELECT | все публично |
| video_products | INSERT | только авторизованные |
| video_events | INSERT | write-only (anon + auth) |
| video_events | SELECT | **заблокировано** |
| video_likes | SELECT | все публично |
| video_likes | ALL | user_id = auth.uid() |
| comments | SELECT | все публично |
| comments | INSERT | user_id = auth.uid() |
| comments | DELETE | user_id = auth.uid() |

## SQL Миграция
Файл: `supabase/migrations/001_initial_schema.sql`

Включает:
- 3 enum типа
- 7 таблиц
- 6 индексов
- 12 RLS-политик
- 2 триггера для auto-update updated_at

## Применение миграции
```bash
# Установить Supabase CLI
npm install -g supabase

# Инициализировать локально
supabase init

# Подключиться к удалённому проекту
supabase link --project-ref твой-проеф

# Применить миграцию
supabase db push
```

## Проверка
- [ ] Миграция применяется через `supabase db push` без ошибок
- [ ] RLS политики работают (тест через Supabase UI или curl)
- [ ] video_events INSERT работает для anon и auth
- [ ] video_events SELECT заблокирован (403 Forbidden)
- [ ] published videos доступны публично
- [ ] draft videos доступны только creator_id = auth.uid()

## Ссылки
- [Supabase RLS](https://supabase.com/docs/guides/database/row-level-security)
- [Supabase Migrations](https://supabase.com/docs/guides/database/migrations)
- [Supabase CLI](https://supabase.com/docs/guides/cli)
