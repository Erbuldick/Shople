# Спек №7: Реальные данные вместо заглушек

> **ID:** 0007
> **Slug:** real-data-instead-of-mocks
> **Статус:** approved (G2) → in-progress
> **Ветка:** `feat/real-data`

---

## 1. Цель

Убрать все мок-данные из кабинета и поиска, заменив их реальными запросами к Supabase. Починить карточки «Мои видео» (9/16, просмотр, редактирование, удаление) и «Сохранённые». Переделать сайдбар: sticky-позиционирование, карточка пользователя в потоке списка, разделение отступами вместо линий.

---

## 2. Что фейковое сейчас

| Где | Что | Файл |
|---|---|---|
| Поиск | `MOCK_VIDEOS` — 6 выдуманных роликов; категории-заглушка (`slice(0,2)`); «Популярные товары» из моков | `app/explore/page.tsx:8-87,140-153` |
| Кабинет | `mockVideos` — 4 выдуманных видео; просмотры/клики/конверсия захардкожены `"0"` | `app/profile/page.tsx:9-34,54-57` |
| Мои видео | `aspect-video` (16:9) вместо 9:16; нет thumbnail/hls; «Редактировать» и «Удалить» — пустые кнопки без `onClick` | `components/profile/VideoCardClient.tsx:57,104-113` |
| Сохранённые | `mockSavedVideos` — 6 выдуманных | `app/profile/saved/page.tsx:5-48` |
| Сайдбар | `aside` не sticky (уезжает при скролле страницы); карточка пользователя прижата `border-t`; разделители линиями | `components/navigation/AppSidebar.tsx` |

---

## 3. Решения владельца (G2)

| Вопрос | Решение |
|---|---|
| Карточка пользователя | **Внизу списка, в потоке** (не прижата к краю) |
| Категории | **Добавить в БД** (`videos.category`), выбор при загрузке, фильтр в поиске |
| Статистика автора | **RPC-функция** `get_creator_stats()` (security definer) |
| Просмотр видео из «Мои видео» | **Модалка с плеером** |

---

## 4. Миграция `005`

### 4.1. Категории

```sql
alter table public.videos
  add column if not exists category text;

create index if not exists idx_videos_category on public.videos(category);
```

Допустимые значения (валидируются в приложении): `fashion`, `beauty`, `tech`, `sport`, `food`, `home`, `travel`. В БД — `text` (без enum, чтобы добавление категорий не требовало миграции).

### 4.2. Статистика автора (RPC)

```sql
create or replace function public.get_creator_stats()
returns table (
  total_views bigint,
  total_clicks bigint,
  video_count bigint,
  conversion numeric
)
language sql
security definer
set search_path = public
as $$
  with mine as (
    select id, view_count from public.videos where creator_id = auth.uid()
  ),
  clicks as (
    select count(*)::bigint as c
    from public.video_events e
    join mine m on m.id = e.video_id
    where e.event_type = 'product_clicked'
  ),
  views as (
    select coalesce(sum(view_count), 0)::bigint as v from mine
  ),
  cnt as (
    select count(*)::bigint as n from mine
  )
  select
    views.v,
    clicks.c,
    cnt.n,
    case when views.v > 0 then round(100.0 * clicks.c / views.v, 2) else 0 end
  from views, clicks, cnt;
$$;

grant execute on function public.get_creator_stats() to authenticated;
```

**Почему RPC:** `video_events` остаётся write-only — чужие события по-прежнему нечитаемы, а функция отдаёт только агрегаты по видео текущего автора.

---

## 5. Поиск (`/explore`)

**Убрать:** `MOCK_VIDEOS`, категории-заглушку, моковые товары.

**Новое:**
- Список published-видео из БД: `videos` + `profiles` + `video_products→products`.
- Поиск по `title` и `profiles.display_name` (клиентская фильтрация по загруженному набору; серверный `ilike` — когда данных станет много).
- Фильтр по категориям из БД (`videos.category`); чипы строятся из реально доступных категорий.
- «Популёрные товары» → реальные `products`, привязанные к published-видео, отсортированные по количеству видео (или просто все, лимит 10).
- Пустые состояния: «Ничего не найдено», «Пока нет видео».

---

## 6. Кабинет (`/profile`)

**Убрать:** `mockVideos`, хардкод «0».

**Новое:**
- Три карточки: Просмотры, Клики, Конверсия — из `get_creator_stats()`.
- Четвёртая метрика (опционально): количество видео.
- «Последние видео» — 3 последних по `created_at` из `videos` автора, с реальным статусом и `view_count`.
- Пустое состояние, если видео нет.
- Кнопка «Загрузить видео».

---

## 7. Мои видео (`/profile/videos`)

**Исправить карточки:**
- `aspect-video` → `aspect-[9/16]`.
- Показывать `thumbnail_url`; иначе — градиент с первой буквой названия (без ложной иконки).
- Выборка дополняется: `thumbnail_url`, `hls_url`, `category`, `view_count`, `description`.

**Просмотр:** клик по карточке → модалка `VideoPreviewModal` с `<video>` (MP4) или hls.js (HLS), заголовком, статусом, просмотрами.

**Редактирование:** модалка с полями «Название», «Описание», «Категория» → `PATCH /api/videos/[id]`.

**Удаление:** подтверждение → `DELETE /api/videos/[id]`.

**Опубликовать (для черновиков):** остаётся, `POST /api/videos/[id]/publish`.

---

## 8. Сохранённые (`/profile/saved`)

**Убрать:** `mockSavedVideos`.

**Новое:** запрос `video_saves` (где `user_id = auth.uid()`) → join `videos` (+ `profiles`, товар). Сетка 9/16 с превью, названием, автором. Клик → модалка плеера. Пустое состояние остаётся.

---

## 9. Сайдбар

- `aside` → `sticky top-0 h-screen` (не уезжает при скролле страницы).
- Внутренняя прокрутка — только у списка навигации (`overflow-y-auto`), шапка и низ не скроллятся.
- Карточка пользователя и «Выйти» — **внизу списка, в потоке**, без `border-t` и без `flex`-прижатия.
- Разделители: убрать все `border-t`/`border-r` между блоками; разделение — отступами (`mt-4`/`mt-6`).
- Порядок: Лента · Топ · Поиск · ⟂ · Загрузить · ⟂ · Кабинет · Мои видео · Сохранённые · Настройки · ⟂ · Карточка пользователя · Выйти.
- Свёрнутый режим сохраняется.

---

## 10. API / файлы

| Файл | Действие |
|---|---|
| `supabase/migrations/005_categories_and_stats.sql` | **новый** — категории + RPC |
| `src/app/api/videos/[id]/route.ts` | **новый** — `PATCH` (title, description, category), `DELETE` |
| `src/lib/api/creator.ts` | **новый** — `fetchCreatorStats()`, `fetchMyVideos()`, `fetchSavedVideos()` |
| `src/components/profile/VideoPreviewModal.tsx` | **новый** — модалка плеера |
| `src/components/profile/VideoEditModal.tsx` | **новый** — модалка редактирования |
| `src/components/profile/VideoCardClient.tsx` | переписать: 9/16, превью, реальные кнопки |
| `src/app/profile/page.tsx` | переписать: реальная статистика и последние видео |
| `src/app/profile/saved/page.tsx` | переписать: реальные сохранённые |
| `src/app/explore/page.tsx` | переписать: реальные видео/товары/категории |
| `src/app/profile/uploads/page.tsx` | добавить выбор категории |
| `src/app/api/upload/route.ts` | принимать и сохранять `category` |
| `src/components/navigation/AppSidebar.tsx` | sticky, карточка в потоке, отступы вместо линий |

---

## 11. Acceptance-критерии

**G1.** В `/explore` нет выдуманных видео и товаров; показываются только записи из БД.
**G2.** Поиск в `/explore` фильтрует по названию и автору; пустой результат даёт «Ничего не найдено».
**G3.** Фильтр по категориям работает и строится из реальных категорий.
**G4.** `/profile` показывает реальные просмотры/клики/конверсию из `get_creator_stats()`.
**G5.** `/profile` показывает 3 последних реальных видео автора (или пустое состояние).
**G6.** Карточки «Мои видео» — 9/16, с превью.
**G7.** Клик по карточке открывает модалку и видео воспроизводится.
**G8.** «Редактировать» сохраняет название/описание/категорию (проверяется в БД).
**G9.** «Удалить» с подтверждением удаляет видео и убирает карточку из списка.
**G10.** `/profile/saved` показывает реально сохранённые видео; после снятия закладки в ленте — исчезает.
**G11.** Сайдбар не уезжает при прокрутке страницы; карточка пользователя внизу списка; линий-разделителей нет.
**G12.** Категория, выбранная при загрузке, сохраняется и видна в поиске.
**G13.** `npm test`, `tsc --noEmit`, `npm run build` — зелёные.

---

## 12. Риски

| Риск | Митигация |
|---|---|
| RPC не создан → дашборд падает | фолбэк: нули + сообщение «статистика недоступна» |
| Удаление видео оставляет файл в Storage | в этом спеке удаляем только запись; очистка Storage — отдельная задача (отмечено) |
| Модалка плеера и `hls.js` в jsdom | компонентные тесты пишем только на чистую логику/модалку без плеера |
| Категория не выбрана при загрузке | `category` nullable; в поиске такие видео попадают в «Все» |
| `sticky` + `h-screen` ломает ленту | проверить `/`: контент в `flex-1 min-w-0`, сайдбар фиксированной ширины |