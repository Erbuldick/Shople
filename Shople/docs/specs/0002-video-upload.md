# Спек №2: Загрузка видео end-to-end

> **ID:** 0002
> **Slug:** video-upload
> **Статус:** draft — ждёт утверждения (G2)
> **Зависит от:** спек 0001 (feed-e2e, реализован)
> **Ветка:** `feat/video-upload`

---

## 1. Цель и контекст

Автор загружает видеофайл через UI → файл сохраняется в Supabase Storage → создаётся запись `videos` → опционально создаётся товар и связывается с видео → видео появляется в ленте и воспроизводится.

**Почему сейчас:** лента работает, но наполняется только через `seed.sql`. Без загрузки продукт нельзя использовать.

---

## 2. Фактическое состояние (проверено по коду 25.11.2026)

Загрузка **уже частично реализована** — и, что важно, **через Supabase Storage, а не через VdoHide**. Это значит, что фича может работать без внешних API-ключей.

| Файл | Что делает | Состояние |
|---|---|---|
| `src/app/profile/uploads/page.tsx` | Форма: drag&drop, название, описание, ссылка на товар, прогресс | ✅ UI готов |
| `src/app/api/upload/route.ts` | Принимает FormData → Storage bucket `Videos` → insert в `videos` (status `published`) | ⚠️ работает с дефектами |
| `proxy/src/index.ts` | Express-прокси для VdoHide | ⬜ не используется этим путём, не задеплоен |
| `src/components/upload/VideoUploadZone.tsx` | Альтернативная dropzone (не подключена к странице) | ⚠️ дубль |

### Найденные дефекты (блокируют приёмку)

| # | Дефект | Где | Следствие |
|---|---|---|---|
| 1 | `description` не читается из FormData и не пишется в БД | `api/upload/route.ts` | описание теряется, в ленте пусто |
| 2 | Товар создаётся, но **не связывается** с видео (нет insert в `video_products`) | `api/upload/route.ts:113-133` | карточка товара в ленте не появляется |
| 3 | `marketplace` из формы содержит `aliexpress`, которого нет в enum БД (`wb, ozon, yandex, kaspi`) | `profile/uploads/page.tsx:17` vs миграция `002` | insert в `products` падает при выборе AliExpress |
| 4 | `HlsPlayer` не умеет играть обычный MP4 (Storage отдаёт MP4, не HLS) | `HlsPlayer.tsx:84-120` | загруженное видео не воспроизводится |
| 5 | Прогресс загрузки симулируется случайным инкрементом | `profile/uploads/page.tsx:136-144` | пользователь не видит реальный прогресс |
| 6 | Имя bucket в коде `Videos`, а в `storage-setup.sql` создаётся `videos` | `route.ts:57` vs `storage-setup.sql:3` | если bucket `Videos` не создан вручную — upload падает |
| 7 | **RLS на `videos` включён без SELECT-политики** — anon получает `[]` | живая БД | гость не видит ленту; подтверждено REST-запросом |

---

## 3. Scope

### Must-have

1. Исправить дефекты 1–7.
2. Загруженное видео появляется в ленте `/` и воспроизводится в браузере.
3. Если указана ссылка на товар — создаётся `products` + связь `video_products`, карточка видна в ленте.
4. Реальный прогресс загрузки.
5. Валидация: тип файла, размер (лимит), обязательные поля.
6. Понятные ошибки пользователю (unauthorized, слишком большой файл, неподдерживаемый формат, сбой Storage).

### Should-have

7. Автоопределение маркетплейса по ссылке (`wildberries.ru` → `wb`, `ozon.ru` → `ozon`, `market.yandex` → `yandex`, `kaspi.kz` → `kaspi`) вместо ручного выбора.
8. Статус загрузки: `processing` на время обработки → `published` после (сейчас сразу `published`).
9. Превью-кадр (thumbnail) — хотя бы первый кадр через `<video>` + canvas.

### Won't-have (в этом спеке)

- VdoHide / HLS-транскодинг (нужен API-ключ; отдельный спек).
- Деплой прокси на Render.
- Модерация и статус `rejected` в UI.
- Плейлисты и мультизагрузка (несколько файлов за раз).

---

## 4. Не-цели

- Не меняем дизайн страницы `/profile/uploads` — только поведение и исправления.
- Не трогаем ленту (спек 0001) кроме совместимости с MP4.
- Не вводим платёжную логику.

---

## 5. Пользователи и сценарии

**Автор (авторизован):**
1. Открывает `/profile/uploads`.
2. Перетаскивает MP4 (до 500 МБ), вводит название, описание, ссылку на товар.
3. Видит реальный прогресс.
4. Получает успех → видео доступно в `/` и в `/profile/videos`.
5. Если ссылка на товар указана — в ленте у видео есть карточка товара.

**Гость (не авторизован):**
- Может смотреть загруженные published-видео в `/` (после фикса RLS).
- При попытке открыть `/profile/uploads` → редирект на `/login`.

---

## 6. Сущности и схема данных

Изменения схемы — **миграция `004`**:

```sql
-- 1. RLS на videos: публичное чтение published + автор видит свои
alter table public.videos enable row level security;

drop policy if exists "videos_select_published" on public.videos;
create policy "videos_select_published"
  on public.videos for select
  using (status = 'published');

drop policy if exists "videos_select_own" on public.videos;
create policy "videos_select_own"
  on public.videos for select
  using (creator_id = auth.uid());

drop policy if exists "videos_insert_own" on public.videos;
create policy "videos_insert_own"
  on public.videos for insert
  with check (creator_id = auth.uid());

drop policy if exists "videos_update_own" on public.videos;
create policy "videos_update_own"
  on public.videos for update
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());

drop policy if exists "videos_delete_own" on public.videos;
create policy "videos_delete_own"
  on public.videos for delete
  using (creator_id = auth.uid());

-- 2. Права
grant select on public.videos to anon, authenticated;
grant insert, update, delete on public.videos to authenticated;
```

Buckets: подтвердить фактическое имя (`Videos` или `videos`) и привести `storage-setup.sql` в соответствие. Политики Storage — по `auth.uid()` в пути `<user_id>/<file>`.

Остальные таблицы (`products`, `video_products`, `videos`) — без изменений структуры.

---

## 7. API / контракты

### `POST /api/upload` (существующий, дорабатывается)

**Auth:** обязательна (иначе 401).

**Body (multipart/form-data):**

| Поле | Тип | Обяз. | Валидация |
|---|---|---|---|
| `video` | File | да | `video/*`, ≤ 500 МБ |
| `title` | string | да | 1…200 символов |
| `description` | string | нет | ≤ 2000 символов |
| `productUrl` | string | нет | валидный URL |

**Успех 200:**

```json
{
  "success": true,
  "video": {
    "id": "<uuid>",
    "title": "...",
    "status": "published",
    "hls_url": "https://<proj>.supabase.co/storage/v1/object/public/Videos/<user>/<file>"
  }
}
```

**Ошибки:**

| Код | Когда | Тело |
|---|---|---|
| 400 | нет файла/названия, неверный тип | `{ "error": "..." }` |
| 401 | нет сессии | `{ "error": "Unauthorized" }` |
| 413 | файл > лимита | `{ "error": "File too large" }` |
| 500 | сбой Storage / БД | `{ "error": "..." }` |

**Что меняется в реализации:**
1. Читать и сохранять `description`.
2. После insert видео — если есть товар: insert в `products` → insert в `video_products` (`video_id`, `product_id`, `position: 0`).
3. Marketplace определять по URL (функция `detectMarketplace`), маппить на enum `wb | ozon | yandex | kaspi`; неизвестное → `wb` + предупреждение.
4. Возвращать реальный `id` созданного видео (сейчас возвращается `crypto.randomUUID()` — фиктивный!). Использовать `.insert(...).select('id').single()`.

---

## 8. UI / UX

Страница `/profile/uploads` — **структура и дизайн сохраняются**. Меняется:

- Прогресс: реальный, через `XMLHttpRequest.upload.onprogress` (fetch не даёт прогресс отправки).
- Селектор маркетплейса: убрать `aliexpress`, оставить `wb | ozon | yandex | kaspi`; лучше — автоопределение по ссылке.
- Состояния: `idle` → `uploading (progress)` → `success` (со ссылкой на видео/ленту) → `error` (с причиной и кнопкой «Повторить»).

**Служебные состояния:** пустая форма, ошибка валидации, ошибка сервера, успех.

**Accessibility:** у dropzone — `role="button"`, `tabIndex=0`, обработка `Enter/Space`; прогресс — `role="progressbar"` с `aria-valuenow`.

---

## 9. Поведение и edge cases

| Кейс | Поведение |
|---|---|
| Не авторизован | middleware → `/login?redirect=/profile/uploads` |
| Файл > 500 МБ | клиентская валидация до отправки, понятное сообщение |
| Не видео | отклоняется по MIME/расширению |
| Bucket не существует | 500 с явным сообщением «Storage bucket not found» |
| Storage-политика запрещает путь | 500 с сообщением о правах; путь всегда `<user.id>/...` |
| Ссылка на товар невалидна | товар не создаётся, видео загружается (не блокируем) |
| Дубль товара (unique marketplace+product_id) | `on conflict do nothing` → переиспользуем существующий `product_id` |
| Прерывание загрузки | `AbortController`, кнопка «Отмена», очистка состояния |
| MP4 в HlsPlayer | прямой `video.src = url` (без hls.js) |

---

## 10. Интеграции

| Сервис | Роль | Обязателен? |
|---|---|---|
| Supabase Storage (bucket `Videos`) | хранение файлов | да |
| Supabase Postgres | `videos`, `products`, `video_products` | да |
| VdoHide | HLS-транскодинг | нет (следующий спек) |
| Render-прокси | обёртка над VdoHide | нет |

---

## 11. Аналитика

События не добавляются. Опционально: `video_uploaded` — потребует `ALTER TYPE event_type ADD VALUE`, вынесено в Should-have.

---

## 12. Безопасность и права

- Путь в Storage всегда `<auth.uid()>/<timestamp>-<safeName>` — изоляция файлов по пользователю.
- `creator_id` берётся из `auth.getUser()`, не из клиента.
- RLS: `videos` — публичное чтение только `published`, запись только своя.
- Валидация MIME на сервере, не только на клиенте.
- Имя файла санитизируется (`[^a-zA-Z0-9._-]` → `_`).

---

## 13. Варианты реализации

### Вариант A — Supabase Storage, MP4 напрямую (рекомендую)

Файл в Storage, `hls_url` = публичный URL MP4, плеер играет напрямую.

- ➕ Работает без внешних ключей; уже почти реализовано.
- ➕ Бесплатно в рамках free tier (500 МБ БД + 1 ГБ Storage).
- ➖ Нет адаптивного HLS, нет транскодинга; вес файла целиком.
- ➖ Лимит Storage 1 ГБ — быстро кончится на реальных видео.

### Вариант B — VdoHide через прокси

Как в исходном плане: прокси → VdoHide → HLS → вебхук → статус.

- ➕ HLS, адаптивный битрейт, CDN.
- ➖ Нужен API-ключ VdoHide, деплой прокси на Render, вебхуки, больше кода.
- ➖ Прокси не задеплоен; ключа в env нет.

### Вариант C — Гибрид: Storage сейчас, VdoHide позже

Загружаем в Storage (A), а транскодинг в HLS добавляем отдельным спеком, когда появится ключ VdoHide.

- ➕ Сейчас работает, потом расширяется без переделки UI.
- ➕ Абстракция «источник видео» (`mp4` | `hls`) в плеере и в данных.
- ➖ Чуть больше работы сейчас (fallback в плеере), зато нет переписывания.

**Рекомендация: C.** Реализуем A как рабочий путь, но сразу закладываем поддержку обоих типов в `HlsPlayer` (MP4 + HLS) и в `videos.hls_url` — тогда переход на VdoHide не потребует менять ленту.

---

## 14. Acceptance-критерии

**B1. Авторизованный загружает видео**
*Given* авторизован, *When* выбирает MP4 ≤ 500 МБ и жмёт «Загрузить», *Then* видит реальный прогресс 0→100%, затем сообщение об успехе.

**B2. Запись в БД**
*Then* в `videos` появляется строка с `title`, `description`, `hls_url`, `status = 'published'`, `creator_id = auth.uid()`.

**B3. Видео воспроизводится**
*When* открывает `/`, *Then* загруженное видео в ленте и играется (MP4-путь, без hls.js).

**B4. Товар привязан**
*Given* указана ссылка на товар, *Then* создаётся `products` и `video_products`, в ленте видна карточка товара.

**B5. Гость видит ленту** (фикс RLS)
*Given* видео `published`, *When* неавторизованный открывает `/`, *Then* видит видео в ленте.

**B6. Неавторизованный не может загрузить**
*When* открывает `/profile/uploads` без сессии, *Then* редирект на `/login`.

**B7. Валидация размера**
*Given* файл > 500 МБ, *Then* ошибка до отправки, запрос не уходит.

**B8. Определение маркетплейса**
*Given* `https://www.wildberries.ru/catalog/123/detail.aspx`, *Then* `marketplace = 'wb'`, `product_id = '123'`.

**B9. Описание сохраняется**
*Then* в ленте под видео отображается введённое описание.

**B10. Сборка и типы**
`npm run build` и `npx tsc --noEmit` — без ошибок.

---

## 15. План работ

1. Миграция `004`: RLS-политики `videos` + права. Применить в SQL Editor.
2. `HlsPlayer`: поддержка MP4 (`video.src`) + HLS (`hls.js`).
3. `api/upload`: `description`, реальный `videoId` из `.select()`, связь `video_products`, `detectMarketplace`, серверная валидация.
4. `profile/uploads`: реальный прогресс (XHR), автоопределение маркетплейса, отмена, обработка ошибок.
5. Привести `storage-setup.sql` к фактическому имени bucket.
6. Проверка: `tsc`, `build`, ручной прогон B1–B10.

---

## 16. Риски

| Риск | Митигация |
|---|---|
| Bucket `Videos` не существует | проверить в Dashboard → Storage; при отсутствии создать/переименовать, синхронизировать `storage-setup.sql` |
| Лимит Storage 1 ГБ | лимит 500 МБ на файл; предупреждение в UI; VdoHide в следующем спеке |
| Большие файлы через Next.js route | Next.js ограничивает body; при проблемах — прямая загрузка из браузера в Storage (`uploadToSignedUrl`) |
| RLS-фикс миграции не применён | без него B5 не пройдёт — применять до теста |
| Фиктивный `videoId` в ответе | исправляется в п.3 плана |

---

## 17. Открытые вопросы (нужно решение владельца)

1. **Bucket:** какое имя фактически в Supabase — `Videos` или `videos`? От этого зависит, падает ли upload.
2. **VdoHide:** планируем подключать в ближайшее время (тогда вариант B) или живём на Storage (вариант C)?
3. **Статус при загрузке:** сразу `published` (как сейчас) или `processing` → `published`?
4. **Лимит файла:** оставляем 500 МБ или снижаем (например, 100 МБ) из-за лимита Storage 1 ГБ?

---

## 18. Чек-лист готовности спека

- [x] Все обязательные разделы заполнены.
- [x] Дефекты зафиксированы по коду (файл:строка).
- [x] Acceptance-критерии проверяемы (B1–B10).
- [ ] Открытые вопросы закрыты (жду ответов владельца).
- [ ] **Владелец утвердил спек (G2)** — ожидается.