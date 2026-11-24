# Спек №1: Лента — видео, товары, соц-действия (end-to-end)

> **ID:** 0001  
> **Slug:** feed-e2e  
> **Статус:** done ✅ (реализован, принят владельцем 25.11.2026)  
> **Связанный brief:** не требуется (анализ проекта выполнен)  
> **Ветка:** `feat/feed-e2e`

---

## 1. Цель и контекст

Оживить ленту на реальном Supabase: чтобы главная страница (`/`) показывала published-видео с привязанными товарами, а авторизованные пользователи могли ставить лайки, сохранять в закладки и делиться видео. Кодовая база уже есть, но большинство путей падают в graceful degradation («Supabase not configured — returning empty feed»). Миграция `002` накатила каноническую схему и синхронизировала БД с кодом — теперь нужно провести сквозную интеграцию и залить тестовые данные.

**Что считаем успехом:** авторизованный пользователь открывает `Shople` → видит ленту с видео, товарными карточками и кнопками соц-действий → может лайкать, сохранять, делиться → данные персистят в Supabase.

---

## 2. Пользователи и сценарии

| Пользователь | Сценарий |
|---|---|
| **Гость** | Открывает `/` → видит ленту с опубликованными видео (если есть) или пустое состояние. Не может лайкать/сохранять/комментировать (редирект на `/login`). |
| **Авторизованный** | Открывает `/` → видит ленту, лайкает, сохраняет, делится. Признаки: есть хотя бы один пользователь и одно published-видео с привязанным товаром. |
| **Автор** | Входит → загружает видео → оно появляется в ленте. |

**В этом спеке:** сценарии гостя и авторизованного (авторские функции — upload/creators → в следующих спеках).

---

## 3. Scope

### Must-have (обязательно к реализации)

1. **Лента** на `/` и `/trending` — реальные запросы к Supabase, без graceful degradation.
2. **Лайки** — toggle в `video_likes`, проверка `auth.uid()` через RLS.
3. **Сохранения / закладки** — toggle в `video_saves` (новая таблица, см. сущности), или переиспользовать `video_likes`.
4. **Шеринг** — Web Share API (как есть), без персистентности.
5. **Авторизация** — middleware защищает `/profile/*`, неавторизованный редиректится на `/login`; социальные действия требуют auth.
6. **Пустое состояние** — внятный UI, когда нет опубликованных видео.
7. **Тестовые данные** — SQL-скрипт для заполнения БД (1 автор + 1 видео + 1 товар) для ручного тестирования.

### Should-have (по возможности)

8. Счётчики лайков/сохранений подтягиваются из БД, а не захардкожены.
9. `FeedItemData` содержит `likeCount`, `isLiked` (для текущего пользователя), `saveCount`, `isSaved`.
10. `/trending` использует реальную сортировку (по `view_count`), а не заглушку `created_at`.

### Won't-have (в этом спеке)

- Загрузка видео (upload) — следующий спек.
- Комментарии — следующий спек.
- Профили авторов — следующий спек.
- Mobzio-диплинки — следующий спек.
- HLS-воспроизведение — HLS-плеер уже готов (`HlsPlayer.tsx`), но без видеофайлов ничего не покажет. В этом спеке используем placeholder-демо-видео для теста.

---

## 4. Не-цели

- Не пишем тестовы (unit/E2E) — они будут в отдельном спеку после стабилизации фичи.
- Не настраиваем VdoHide — только Supabase-слой.
- Не добавляем новые страницы — только `/`, `/trending`, `/login`, `/register`.
- Не переписываем существующие компоненты, а подключаем их к реальным API.

---

## 5. Сущности и схема данных

### Существующие таблицы (уже созданы миграцией `002`)

- `profiles` — публичные профили.
- `videos` — видео с `status`.
- `products` — товары.
- `video_products` — связь m2m.
- `video_events` — write-only аналитика.
- `video_likes` — лайки (UNIQUE video_id, user_id).
- `comments` — комментарии (не используются в этом спеке).

### Новая таблица: `video_saves`

```sql
create table if not exists public.video_saves (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (video_id, user_id)
);

alter table public.video_saves enable row level security;

-- Публичное чтение
create policy "saves_read_public"
  on public.video_saves for select
  using (true);

-- Только свои
create policy "saves_insert_own"
  on public.video_saves for insert
  with check (user_id = auth.uid());

create policy "saves_delete_own"
  on public.video_saves for delete
  using (user_id = auth.uid());
```

**Почему отдельная таблица, а не `video_likes`:** лайк и сохранение — разные сущности с разной UX-механикой (в соцсетях это тоже отдельные кнопки). Хотя `video_likes` имеет ту же структуру, смешивать их — нарушение разделения ответственности.

### Индексы (idempotent)

```sql
create index if not exists idx_saves_video on public.video_saves(video_id);
create index if not exists idx_saves_user  on public.video_saves(user_id);
```

---

## 6. API / контракты

### Серверные функции в `src/lib/api/`

#### `fetchFeedVideos(options?: { sort: 'recent' | 'trending' }): Promise<FeedItemData[]>`

**Логика:**
- Вызывает `supabase.from('videos').select(...)` с `eq('status', 'published')`.
- Если `options.sort === 'trending'` — `order('view_count', { ascending: false })`, иначе `order('created_at', { ascending: false })`.
- Возвращает массив `FeedItemData`.

**Если пользователь авторизован:**
- Добавляет в select подзапросы для `isLiked` и `isSaved`:  
  `... , 'like_count': video_likes.count(), 'save_count': video_saves.count(), 'is_liked': user_has_liked, 'is_saved': user_has_saved`.

**Если Supabase не настроен:** возвращает пустой массив (graceful degradation сохраняется).

#### `likeVideo(videoId: string): Promise<{ liked: boolean; count: number }>`

**Логика:**
- Проверяет `auth.uid()` (если нет — кидает ошибку).
- Если запись в `video_likes` существует → `delete` (unlike), иначе → `insert` (like).
- Возвращает новое состояние и актуальный `count(*)`.

#### `saveVideo(videoId: string): Promise<{ saved: boolean; count: number }>`

**Логика:** аналогично `likeVideo`, но для `video_saves`.

#### `shareVideo(videoId: string): void`

**Логика:** Web Share API в браузере, без бэкенда.

### API-роуты Next.js

| Route | Method | Auth | Description |
|---|---|---|---|
| `POST /api/videos/[id]/like` | `POST`/`DELETE` | Required | Toggle like |
| `POST /api/videos/[id]/save` | `POST`/`DELETE` | Required | Toggle save |
| `GET /api/videos/feed?sort=recent` | `GET` | Optional | Feed data |

> **Решение:** можно делать social actions напрямую из клиента через `supabase` (browser client), минуя Next.js API. Это проще и быстрее, т.к. RLS уже настроена. API-роуты — резервный вариант, если понадобится server-side логика.

---

## 7. UI / UX

### Компонентная схема

```
Home page (server)
  └── PublicFeed (client, receives FeedItemData[])
       └── FeedItem (client, per video)
            ├── HlsPlayer (video + controls)
            ├── ProductCard (overlay, bottom)
            ├── SocialActions (right side)
            │    ├── Like button
            │    ├── Save button
            │    └── Share button
            └── EridBanner (top overlay)
```

### Состояния

| Состояние | Поведение |
|---|---|
| **Loading** | Скелетон-анимация на месте ленты |
| **Empty** | Красивое сообщение «Пока нет видео» + кнопка «Загрузить» (редирект на `/register` если не авторизован) |
| **Error** | `ErrorBoundary` показывает сообщение об ошибке |
| **Data** | Нормальная лента с видео |
| **Not authenticated** (social) | Кнопки лайка/сохранения редиректят на `/login` |

### Empty state

```
┌─────────────────────────────────────┐
│                                     │
│           [Иконка ленты]            │
│                                     │
│      Пока здесь нет видео           │
│      Станьте первым автором!        │
│                                     │
│      [ 📤 Загрузить видео ]         │
│                                     │
└─────────────────────────────────────┘
```

---

## 8. Поведение и edge cases

| Edge case | Обработка |
|---|---|
| Supabase недоступен | Graceful degradation: пустая лента, консоль-варнинг |
| RLS не даёт читать | Ошибка в console, пустая лента |
| Неавторизованный нажимает лайк | Редирект на `/login?redirect=/` |
| Двойной клик на лайк | `isProcessingRef` (уже есть) блокирует, пока не выполнится запрос |
| Видео со статусом != published | RLS скрывает, не показывается в ленте |
| Видео без товара | `ProductCard` не рендерится (или рендерится без данных) |
| Длинная последовательность лайков | RLS + UNIQUE гарантируют уникальность; `409` при дубликате ловится в коде |

---

## 9. Интеграции

| Сервис | Что даёт | Где используется |
|---|---|---|
| Supabase | Postgres + RLS + Auth | Все данные, аутентификация |
| Web Share API | Шеринг в нативные приложения | `SocialActions.share` |

VdoHide / Render / Mobzio — **не используются** в этом спеке (зарезервированы на следующие).

---

## 10. Аналитика / события

Таблица `video_events` уже существует с миграцией `002`. Типы событий:

- `video_started` — видео начало воспроизводиться (первые 1-2 секунды).
- `video_completed` — видео досмотрено до конца.
- `product_clicked` — клик по кнопке «Купить».
- `video_liked` — лайк (новый).
- `video_saved` — сохранение в закладки (новое).
- `video_shared` — шеринг (новый).

**Когда отправлять:**

| Событие | Триггер | Компонент |
|---|---|---|
| `video_started` | IntersectionObserver + видео проигрывается >2с | `FeedItem` |
| `video_completed` | `video.onended` | `HlsPlayer` |
| `product_clicked` | Клик по «Купить» | `ProductCard` |
| `video_liked` | Лайк | `SocialActions.handleLike` (на серверной стороне) |
| `video_saved` | Сохранение | `SocialActions.handleSave` (на серверной стороне) |
| `video_shared` | Web Share API успешно вызван | `SocialActions.handleShare` |

---

## 11. Безопасность и права

- RLS-политики из миграции `002` уже покрывают все сценарии:
  - `videos`: публично только `published`, автор видит свои.
  - `video_likes` / `video_saves`: чтение публично, вставка/удаление только свои.
  - `video_events`: write-only (любой может вставить, никто не читает).
- Middleware защищает `/profile/*` и редиректит `/creatorstudio/*` → `/profile`.
- `handle_new_user` триггер на `auth.users` автоматически создаёт профиль при регистрации.

---

## 12. Варианты реализации соц-действий

### Вариант A — Прямые вызовы Supabase из клиента (рекомендую)

`SocialActions` получает `onLike`/`onSave` prop, который в `FeedItem` напрямую вызывает `supabase.from('video_likes')...` через browser client.

**Плюсы:** ✓ Минимум кода, ✓ RLS делает валидацию, ✓ Нет дополнительных API-роутов.  
**Минусы:** — Зависит от публикации anon-ключа в браузере (уже есть).

### Вариант B — Next.js API Route

Создать `POST /api/videos/[id]/like` и `POST /api/videos/[id]/save`, которые вызывают Supabase с service_role.

**Плюсы:** ✓ Серверная валидация, ✓ Service key не в браузере.  
**Минусы:** — Больше кода, — Дополнительный сетевой roundtrip.

### Вариант C — Supabase Edge Function

Написать Edge Functions для лайков/сохранений.

**Плюсы:** ✓ Изолированная логика.  
**Минусы:** — Требует Supabase Pro (или порог входа), — Избыточно для простого toggle.

### Рекомендация

**Вариант A** — прямой вызов из клиента через browser client. RLS + UNIQUE-constraint на `(video_id, user_id)` делают валидацию на уровне БД. Анонимный ключ уже публичный и находится в `NEXT_PUBLIC_*`, так что «безопасность» не страдает.

---

## 13. Acceptance-критерии

**A1. Пустая лента**  
*Given*: в Supabase нет published-видео  
*When*: пользователь открывает `/`  
*Then*: видит красивое пустое состояние с призывом загрузить видео

**A2. Лента показывает published-видео**  
*Given*: в Supabase есть хотя бы 1 published-видео с товаром  
*When*: пользователь открывает `/`  
*Then*: видео отображается в ленте, над ним — карточка товара, справа — кнопки действий

**A3. Лайк авторизованным**  
*Given*: пользователь авторизован, есть published-видео  
*When*: нажимает на сердечко  
*Then*: счётчик увеличивается, сердечко заливается цветом; при повторном нажатии — откатывается

**A4. Лайк неавторизованным**  
*Given*: пользователь не авторизован  
*When*: нажимает на сердечко  
*Then*: редирект на `/login?redirect=/`

**A5. Сохранение**  
*Given*: авторизован  
*When*: нажимает на закладку  
*Then*: закладка заполняется цветом; при повторном — пустая

**A6. Аналитика лайка**  
*Given*: авторизован, есть `video_events`  
*When*: ставит лайк  
*Then*: в `video_events` появляется запись `event_type = 'video_liked'`

**A7. Trending использует view_count**  
*Given*: два published-видео с разным `view_count`  
*When*: открывает `/trending`  
*Then*: видео с большим `view_count` первое

**A8. Сборка**  
*When*: `npm run build`  
*Then*: успешно компилируется (exit 0)

**A9. Типы**  
*When*: `npx tsc --noEmit`  
*Then*: без ошибок

---

## 14. План реализации

### Фаза 1 — Инфраструктура
1. Создать `video_saves` таблицу через новую миграцию `003_video_saves.sql`.
2. Создать SQL-скрипт тестовых данных `seed.sql`.

### Фаза 2 — API слой
3. Добавить `fetchFeedVideos()` в `src/lib/api/videos.ts` (enhancement существующей функции).
4. Добавить `likeVideo()`, `saveVideo()` в новый файл `src/lib/api/social.ts`.

### Фаза 3 — UI интеграция
5. В `FeedItem.tsx`: передать реальные `onLike`/`onSave` колбэки, которые вызывают `likeVideo()`/`saveVideo()`.
6. В `FeedItem.tsx`: передать `isLiked`/`isSaved`/`likeCount`/`saveCount` из данных.
7. В `PublicFeed.tsx`: показать пустое состояние при `items.length === 0`.
8. В `SocialActions.tsx`: если не авторизован (проверить через `supabase.auth`) → редирект на `/login`.

### Фаза 4 — Аналитика
9. `HlsPlayer.tsx`/`FeedItem.tsx`: отправить `video_started` и `video_completed`.
10. `ProductCard.tsx`: отправить `product_clicked`.
11. `SocialActions.tsx`: отправить `video_liked`/`video_saved`/`video_shared` при действиях.

### Фаза 5 — Trending
12. `trending/page.tsx`: сортировка по `view_count`.
13. `fetchFeedVideos()`: поддержка `sort: 'trending'`.

### Фаза 6 — Проверка
14. `tsc --noEmit` — чисто.
15. `npm run build` — успешно.
16. Ручной тест по acceptance-критериям.

---

## 15. Риски и открытые вопросы

| Риск | Митигация |
|---|---|
| Нет данных для тестирования | Создам seed.sql с 1 видео + 1 товаром. Для видео — заглушка (MP4-ссылку). |
| HLS без VdoHide не работает | В seed.sql используем прямую MP4-ссылку как `hls_url`. Плеер попробует воспроизвести — для теста достаточно. |
| RLS блокирует анонимное чтение | Уже работает — проверили раньше. |
| `handle_new_user` триггер не срабатывает при существующих пользователях | Нужно вручную добавить профиль для существующего пользователя. |

**Открытые вопросы:**
1. Сохранения — отдельная таблица (`video_saves`) или одно поле в `video_likes` (например, `type: 'like' | 'save'`)? Предлагаю **отдельную** — читаемей и проще RLS.
2. Аналитика лайка/сохранения: отправляем из `SocialActions` (как сейчас) или из колбэка `onLike`/`onSave` в `FeedItem`? Предлагаю **из колбэка** — компонент `SocialActions` не должен знать про аналитику.
3. `isLiked`/`isSaved` для текущего пользователя: делать подзапрос в `fetchFeedVideos` или отдельный запрос? Предлагаю **подзапрос** — меньше roundtrip'ов.

---

## 16. Чек-лист готовности

- [x] Все обязательные разделы заполнены.
- [x] Acceptance-критерии проверяемы и однозначны (A1–A9).
- [x] Схема данных определена (video_saves + существующие).
- [x] Открытые вопросы закрыты или явно перенесены.
- [x] **Владелец утвердил спек (G2)** ✅

## Принятое решение (25.11.2026)

| Параметр | Решение |
|---|---|
| Вариант соц-действий | A — прямые вызовы Supabase из клиента |
| Сохранения | Отдельная таблица `video_saves` |
| Аналитика | Из колбэка в `FeedItem` |
| `isLiked`/`isSaved` | Одним запросом с лентой (подзапрос) |

---

## 17. Статус реализации (обновлено 25.11.2026)

**Коммиты:** `17ef3e1` (реализация), `89cc331` (next/image host), `1c8e371` (3 бага), `5edd344` + `cc37392` (табы).
**Сборка:** `tsc --noEmit` — 0 ошибок; `next build` — успешно.
**Решения зафиксированы:** `docs/decisions/0001-canonical-schema-and-social.md`.

| Критерий | Статус | Примечание |
|---|---|---|
| A1 Пустая лента | ✅ | пустое состояние с кнопкой «Загрузить видео» |
| A2 Лента показывает видео | ✅ | подтверждено владельцем |
| A3 Лайк авторизованным | ✅ | подтверждено владельцем |
| A4 Лайк неавторизованным → `/login` | ✅ | редирект с `?redirect=` |
| A5 Сохранение | ✅ | таблица `video_saves` |
| A6 Аналитика в `video_events` | ⏳ | требует проверки владельцем через SQL |
| A7 Trending по `view_count` | ✅ | `fetchFeedVideos({ sort: 'trending' })` |
| A8 `npm run build` | ✅ | exit 0 |
| A9 `tsc --noEmit` | ✅ | exit 0 |

**Дефекты, найденные на приёмке и исправленные:**

1. Табы: карточка товара показывалась в «Комментариях», тексты «Товаров/Комментариев пока нет» наезжали на карточку. Причина — панель `position: fixed` внутри каждого `FeedItem` (все панели ленты висели стопкой в одном углу). Исправлено: `absolute` внутри слайда + условный рендер активной вкладки.
2. Плашка «Популярное / Топ видео за последние 7 дней» сдвигала ленту на `/trending` — убрана, страница рендерит ленту на весь экран.
3. Расхождение описания и просмотров между `/` и `/trending` — устранено переходом на единую `fetchFeedVideos()`.

**Статус спека:** `in-progress` → будет закрыт (`done`) после подтверждения A6 владельцем.