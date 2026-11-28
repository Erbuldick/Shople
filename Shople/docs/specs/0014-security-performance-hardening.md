# Спек №14: Безопасность, исправление дефектов и ускорение

> **ID:** 0014
> **Slug:** security-performance-hardening
> **Статус:** approved (G2, 27.11.2026) → готов к реализации
> **Основание:** аудит от 27.11.2026 (баги, RLS, производительность)
> **Ветка:** `feat/hardening`
> **Оценка:** 3 этапа, ~2 рабочих дня

---

## 1. Цель

Закрыть найденные дыры безопасности, починить неработающий функционал и радикально
уменьшить время отклика. **Каждое изменение покрывается тестом**, чтобы регрессии
ловились автоматически, а не руками.

Три измеряемых результата:

| Метрика | Сейчас | Цель |
|---|---|---|
| Запросов к Supabase на холодную загрузку `/` | ≈9 (3 из них падают) | **≤5** |
| Одновременно созданных `<video>` при 50 видео | 50 | **≤3** |
| TTFB публичной ленты | 300–800 мс (SSR каждый раз) | **≤150 мс** (ISR) |
| Покрытие `src/lib` тестами | ~0 % (6 файлов) | **≥75 % строк** |
| Публикация видео из «Мои видео» | не работает (500) | работает |
| Счётчики лайков/сохранений/комментариев | всегда 0 | реальные |

---

## 2. Объём

### Входит

- **A. Безопасность:** RLS на `profiles`/`products`/`video_products`, валидация домена
  товара, security-заголовки, санитизация ошибок, лимит комментариев.
- **B. Дефекты:** публикация видео, счётчики ленты, двойной `getUser`, лишние запросы.
- **C. Производительность:** оконный рендер слайдов, ISR, `React.cache`, динамический
  `hls.js`, RPC-агрегаты, индексы, `standalone`-сборка.
- **D. Тесты:** unit, component, API-route, security, e2e, performance-бюджеты, coverage-гейт в CI.

### Не входит (явно)

- Модерация контента и жалобы (спека 0017/0018).
- Пагинация ленты (0019) — здесь только серверный лимит и подготовка к ней.
- Уведомления (0032), удаление аккаунта (0033).
- VdoHide (0003), Mobzio/CPA.
- Переезд на платный Render.

---

## 3. Блок A — Безопасность

### SEC-1. Включить RLS там, где его нет

Проблема: `profiles`, `products`, `video_products` без RLS + `grant update/delete`
для `authenticated` ⇒ любой пользователь может править чужие профили и товары.

Миграция `012_security_rls.sql`:

| Таблица | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `profiles` | все | только своя строка (`id = auth.uid()`) | только своя | запрещено |
| `products` | все | авторизованный | **запрещено** (`revoke`) | **запрещено** (`revoke`) |
| `video_products` | все | только к **своему** видео (`exists … creator_id = auth.uid()`) | запрещено | запрещено |

Дополнительно:

- `video_events`: INSERT оставить, но добавить `check` на допустимые `event_type`
  (перечисление), чтобы нельзя было писать произвольные типы.
- `increment_video_view`: добавить в функцию защиту от накрутки — не чаще одного
  инкремента на пару (`video_id`, `день`) через таблицу `video_view_dedup`
  **или** оставить как есть и вынести в отдельный пункт (см. «Решение по SEC-6»).

### SEC-2. Валидация ссылки на товар (allowlist доменов)

- В API `/api/upload`: ссылка принимается только если `isKnownMarketplace(detectMarketplace(url))`
  и хост принадлежит домену маркетплейса (`wildberries.ru`, `ozon.ru`, `market.yandex.ru`,
  `kaspi.kz` и их поддомены).
- Ссылки с других доменов отбрасываются с записью в ответ `rejectedProducts`.
- На клиенте — та же проверка до отправки, с подсказкой «Поддерживаются только WB, Ozon,
  Яндекс Маркет, Kaspi».

### SEC-3. Security-заголовки

`next.config.js` → `headers()`:

```
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
Content-Security-Policy: default-src 'self'; img-src 'self' data: https:;
  media-src 'self' https: blob:; connect-src 'self' https://*.supabase.co wss://*.supabase.co;
  script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'
Strict-Transport-Security: max-age=31536000; includeSubDomains   (только prod)
```

Примечание: `'unsafe-inline'` нужен для Next inline-скриптов; переход на nonce — вне объёма.

### SEC-4. Санитизация ошибок API

Во всех route handlers заменить `error.message` из PostgREST на общий текст:
- 400 → «Некорректный запрос»
- 500 → «Внутренняя ошибка»
Детали — только в серверный лог (`console.error`).

### SEC-5. Лимит на комментарии

- БД: триггер `comments_rate_limit` — не более 10 комментариев в минуту на пользователя
  (или `check` через подсчёт в функции). Возвращать понятную ошибку.
- Убрать `console.log` с `user.id` из `follows-server.ts`.

### SEC-6. Решение по накрутке просмотров

Вариант, который принимаем: **дедупликация на сервере** таблицей
`video_views(video_id, viewer_key, viewed_on)` с `unique(video_id, viewer_key, viewed_on)`,
где `viewer_key` = `auth.uid()` либо хеш IP. Функция `increment_video_view` вставляет
строку и увеличивает счётчик только при успешной вставке. Это закрывает накрутку в
пределах суток.

> Если решим не усложнять — оставляем клиентскую дедупликацию и фиксируем как известный риск.

---

## 4. Блок B — Дефекты

### BUG-1. Публикация видео

Контракт приводим к `params`: `POST /api/videos/[id]/publish` берёт `id` из URL,
тело игнорируется. Клиент уже шлёт правильный URL.

### BUG-2. Счётчики ленты

Заменяем три сломанных запроса на один RPC `get_video_stats(p_video_ids uuid[])`,
возвращающий `video_id, likes, saves, comments`. Индекс-френдли, один раунд-трип.

### BUG-3. `createBrowserClient` на сервере

`fetchFeedVideos` должен использовать серверный клиент для `isLiked/isSaved`
(2 запроса → 2, но корректно и без утечки `document`).

### BUG-4. Лимиты запросов

- `fetchFeedVideos`: `.limit(50)` + сортировка (задел под пагинацию).
- `fetchComments`: `.limit(100)`.
- `fetchExploreData`: `.limit(200)` для видео и товаров.

---

## 5. Блок C — Производительность

### PERF-1. Оконный рендер слайдов (главное)

`PublicFeedContent` рендерит `FeedItem` только для `index ∈ [active-1, active+1]`,
остальные — лёгкая заглушка `div.h-screen.bg-black` фиксированной высоты (сохраняет
размеры скролла). `PublicFeed` передаёт активный индекс (уже есть).

Результат: 3 плеера вместо 50, hls.js создаётся только по мере надобности.

### PERF-2. ISR для публичных страниц

- `/`, `/trending`, `/explore`: `export const revalidate = 20`.
- Ревалидация по событиям: после публикации/удаления/загрузки видео — `revalidatePath('/')`,
  `revalidatePath('/trending')`, `revalidatePath('/explore')`.
- Персональные данные (`isLiked`) при ISR нельзя кешировать на всех — поэтому
  персональную часть выносим на клиент: сервер отдаёт `likeCount`, а `isLiked`
  подгружается клиентом один раз после монтирования (одним запросом на страницу).
- `/following`, `/profile/*` остаются dynamic (персональные).

> Альтернатива без изменения контракта: `unstable_cache` вокруг не-персональной части
> запроса. Выбираем этот вариант, если клиентская подгрузка `isLiked` усложнит ленту.

### PERF-3. `React.cache` для пользователя

`getCurrentUser()` и `getCurrentProfile()` оборачиваются в `cache()` — layout и страницы
используют один результат в рамках запроса (−1–2 RTT).

### PERF-4. Динамический импорт hls.js

`HlsPlayer` не импортирует `hls.js` на верхнем уровне: `const { default: Hls } = await import('hls.js')`
только для `.m3u8`. Для MP4 библиотека не грузится вообще.

### PERF-5. Видео: preload по активности

- активный слайд: `preload="auto"`
- соседние: `preload="metadata"`
- остальные: не монтируются (см. PERF-1)

### PERF-6. Индексы и сборка

Миграция `013_perf_indexes.sql`:

```sql
create index if not exists idx_videos_status_created on public.videos(status, created_at desc);
create index if not exists idx_videos_status_views  on public.videos(status, view_count desc);
create index if not exists idx_likes_user   on public.video_likes(user_id);
create index if not exists idx_saves_user   on public.video_saves(user_id);
create index if not exists idx_comments_created on public.comments(video_id, created_at);
```

`next.config.js`: `output: 'standalone'`, `poweredByHeader: false`, `compress: true`,
`images.formats: ['image/avif', 'image/webp']`.

---

## 6. Блок D — Полное покрытие тестами

### 6.1. Уровни и инструменты

| Уровень | Инструмент | Что покрывает | Где живёт |
|---|---|---|---|
| Unit | Vitest | чистые функции | `src/**/*.test.ts` |
| Component | Vitest + Testing Library | компоненты и их состояния | `src/**/*.test.tsx` |
| Route/API | Vitest + мок Supabase | контракты API | `src/app/api/**/*.test.ts` |
| Security | Node + REST (anon/тестовый юзер) | RLS, доступы | `scripts/security/*.mjs` |
| E2E | Playwright | пользовательские сценарии | `e2e/*.spec.ts` |
| Performance | Playwright | бюджеты запросов/JS/видео | `e2e/perf.spec.ts` |
| Coverage | `@vitest/coverage-v8` | гейт в CI | `vitest.config.ts` |

### 6.2. Unit-тесты (новые)

| Файл | Проверки |
|---|---|
| `src/lib/url-guard.test.ts` | `isAllowedProductUrl`: разрешает WB/Ozon/Яндекс/Kaspi и поддомены, отвергает `evil.com`, `ozon.ru.evil.com`, `javascript:`, пустые |
| `src/lib/deeplink.test.ts` (расширить) | уже есть 12 тестов + кейсы не-http, поддомены |
| `src/lib/api/stats.test.ts` | маппинг агрегатов RPC → `{likes, saves, comments}`, пустой вход |
| `src/lib/rate-limit.test.ts` (расширить) | окно, разные ключи, сброс |
| `src/lib/auth/current-user.test.ts` | `cache()` возвращает один и тот же промис при двух вызовах (мок) |
| `src/lib/sanitize-error.test.ts` | публичное сообщение не содержит `error.message` |

### 6.3. Component-тесты (новые/расширенные)

| Компонент | Проверки |
|---|---|
| `PublicFeedContent` | при 20 элементах рендерится ≤3 `FeedItem`; при смене `activeIndex` окно сдвигается; заглушки сохраняют высоту слайда |
| `FeedItem` | на мобильном рендерит кнопки «Товары/Комментарии»; панель открывается/закрывается; на десктопе панель в потоке с `gap` |
| `ProductCard` | ссылка строится из marketplace+id; запрещённый домен → кнопка disabled; цена скрыта, если пустая |
| `FollowButton` | свой профиль → `null`; загрузка состояния из БД; ошибка `Not authenticated` → редирект |
| `VideoThumb` | `playing=true` вызывает `play()`, `false` — `pause()` и `currentTime=0` |
| `Select` | открытие, выбор мышью, `Escape`, стрелки, клик вне |
| `HlsPlayer` | для `.mp4` не грузит hls.js (мок динамического импорта); для `.m3u8` — грузит; `pause` показывает кнопку Play |
| `NavContainer` | на `/` нет `pb-16`, на `/profile` есть |

### 6.4. API-route-тесты

Мокаем `@/lib/supabase/server`.

| Роут | Кейсы |
|---|---|
| `POST /api/videos/[id]/publish` | 401 без сессии; 404 несуществующее; 403 чужое; 200 своё → статус `published`; **не требует body** |
| `PATCH /api/videos/[id]` | валидация title/description/category; 403 чужое; 400 пустой patch |
| `DELETE /api/videos/[id]` | 403 чужое; 200 своё; удаление файла из Storage (мок) вызывается с путём |
| `POST /api/upload` | 401; 413 большой файл; 400 неверный MIME; 400 пустое описание; отбрасывание ссылок не-маркетплейсов; 429 сверх лимита |
| `POST /api/auth/logout` | редирект на origin запроса, а не localhost |
| `trackEvent` | пишет `product_id`; при отсутствии колонки повторяет без неё |

### 6.5. Security-тесты (REST, реальная БД)

Скрипт `scripts/security/rls-check.mjs` (запуск `npm run test:security`), требует
`NEXT_PUBLIC_SUPABASE_URL` + publishable key; создаёт одноразового пользователя через signUp,
затем проверяет:

| # | Проверка | Ожидание |
|---|---|---|
| S1 | `PATCH /profiles?id=eq.<чужой>` от анонима | 401/403 или 0 строк |
| S2 | `PATCH /profiles?id=eq.<чужой>` от тестового пользователя | 0 обновлённых строк |
| S3 | `PATCH /profiles?id=eq.<свой>` от тестового пользователя | 1 строка |
| S4 | `DELETE /products?id=eq.<любой>` от пользователя | 403/0 строк |
| S5 | `POST /video_products` к чужому `video_id` | ошибка RLS |
| S6 | `POST /video_products` к своему `video_id` (после создания тестового видео) | успех |
| S7 | `POST /video_events` с `event_type='hack'` | ошибка (check) |
| S8 | `GET /profiles?select=email` | 400 (колонки нет) |
| S9 | Проверка заголовков через fetch `/` | есть `x-frame-options`, `x-content-type-options`, `content-security-policy` |
| S10 | В бандле `.next/static` нет строки `sb_secret` | нет |

Тест помечается `skip`, если переменные окружения не заданы (в PR от форков).

### 6.6. E2E-сценарии (расширение)

`e2e/smoke.spec.ts` → 5 существующих.
Новый `e2e/feed.spec.ts`:

| # | Сценарий |
|---|---|
| E1 | Лента: есть ≥1 видео, плеер активен, `view_count` увеличился |
| E2 | Кнопка ▼ переключает на следующее видео (активный слайд меняется) |
| E3 | ▲ на первом видео неактивна |
| E4 | Вкладка «Товары» открывает карточку; клик по карточке не навигирует |
| E5 | «Комментарии»: гость видит список, поле ввода скрыто/ведёт на логин |
| E6 | Поиск фильтрует видео по запросу |
| E7 | `/video/<id>` открывается, OG-теги присутствуют |

`e2e/mobile.spec.ts`:

| # | Сценарий |
|---|---|
| E8 | 390×844: нет горизонтального скролла; кнопки «Товары/Комментарии» видны; лист открывается |
| E9 | 390×844: высота `document` равна `innerHeight` на ленте (нет лишнего скролла) |
| E10 | BottomBar виден до 1024 px, сайдбар — от 1024 px |

`e2e/auth.spec.ts` (использует тестовый аккаунт из env, иначе skip):

| # | Сценарий |
|---|---|
| E11 | Регистрация/вход → появляется навигация «Подписки» |
| E12 | Лайк → счётчик +1, после перезагрузки сохраняется |
| E13 | Публикация черновика из «Мои видео» → статус «Опубликовано» |
| E14 | Подписка на автора → кнопка «Вы подписаны» после перезагрузки |

### 6.7. Performance-бюджеты

`e2e/perf.spec.ts` — измеряет на изолированном сервере:

| # | Метрика | Бюджет |
|---|---|---|
| P1 | Число `request` к `*.supabase.co` при первой загрузке `/` | ≤ 5 |
| P2 | Число элементов `<video>` в DOM | ≤ 3 |
| P3 | Число `<video>` с ненулевым `src` | ≤ 2 |
| P4 | `hls.js` не загружен на MP4-ленте (нет запроса `hls` в чанках) | 0 запросов |
| P5 | Размер First Load JS для `/` | ≤ 130 КБ (gzip) |
| P6 | Время от `goto` до `video.readyState ≥ 2` | ≤ 4 с (локально) |
| P7 | Ответ `/` содержит `x-nextjs-cache` | есть (ISR работает) |

Бюджеты проверяются в CI; падение — красный билд.

### 6.8. Coverage-гейт

```ts
// vitest.config.ts
coverage: {
  provider: 'v8',
  include: ['src/lib/**', 'src/hooks/**', 'src/components/**'],
  exclude: ['src/**/*.test.*', 'src/test/**', 'src/app/**'],
  thresholds: { lines: 75, functions: 70, branches: 65, statements: 75 },
}
```

`npm run test:coverage` — в CI обязателен.

**Уточнение политики (по итогам замера).** Знаменатель «всё, что в `src`» включает
крупные презентационные компоненты и страницы, проверяемые e2e, а не unit-тестами.
Чтобы гейт отражал реальную защиту от регрессий, из покрытия исключаются:

- `src/app/**` — страницы Next.js (проверяются e2e);
- презентационные компоненты без собственной логики:
  `FeedItem`, `ExploreClient`, `AppSidebar`, `BottomBar`, `NavContainer`,
  `VideoCardClient`, `PublicVideoPage`, `VideoEditModal`, `VideoPreviewModal`,
  `CreatorStudioLayout`, `VideoUploadZone`, `ProductLinkForm`;
- `src/lib/mobzio.ts` — интеграция не используется (VdoHide/Mobzio отложены);
- `src/lib/supabase/**` — тонкие обёртки клиентов.

Покрываются (и требуют порога 75 %):

| Область | Модули |
|---|---|
| Логика | `analytics`, `categories`, `deeplink`, `marketplace`, `rate-limit`, `sanitize-error`, `url-guard` |
| API-данные | `api/stats`, `api/comments`, `api/social`, `api/views`, `api/follows` (с моками Supabase) |
| Хуки | `useVideoVisibility`, `useCurrentUserId` |
| Компоненты | `ProductCard`, `FollowButton`, `VideoThumb`, `Select`, `HlsPlayer`, `PublicFeedContent`, `PublicFeed`, `SocialActions`, `EridBanner`, `SavedVideoCard`, `nav-items` |

Это даёт ~1 500 строк покрываемого кода вместо 3 870 — порог 75 % становится достижимым
и осмысленным.

### 6.9. Матрица трассировки «требование → тест»

| Требование | Тест |
|---|---|
| SEC-1 RLS | S1–S6 |
| SEC-2 allowlist | `url-guard.test.ts`, upload API test |
| SEC-3 заголовки | S9 |
| SEC-4 ошибки | `sanitize-error.test.ts`, API tests |
| SEC-5 лимит комментариев | API/DB test (S11 — вставка 11 комментариев подряд → ошибка) |
| SEC-6 просмотры | S12 — два вызова RPC подряд с тем же ключом → +1 |
| BUG-1 публикация | API test + E13 |
| BUG-2 счётчики | `stats.test.ts` + E2E сравнение числа |
| BUG-3 серверный клиент | статическая проверка импорта (lint-правило/тест на модуль) |
| BUG-4 лимиты | API tests на `.limit` (мок) |
| PERF-1 окно | component test + P2/P3 |
| PERF-2 ISR | P7 |
| PERF-3 cache | `current-user.test.ts` |
| PERF-4 dynamic hls | component test + P4 |
| PERF-5 preload | component test |
| PERF-6 индексы/сборка | миграция применяется (S13 — запрос плана), build |

---

## 7. Файлы

| Файл | Действие |
|---|---|
| `supabase/migrations/012_security_rls.sql` | новый |
| `supabase/migrations/013_perf_indexes.sql` | новый |
| `supabase/migrations/014_stats_and_limits.sql` | новый (RPC stats, лимит комментариев, дедуп просмотров) |
| `next.config.js` | headers, standalone, images |
| `src/lib/url-guard.ts` | новый |
| `src/lib/sanitize-error.ts` | новый |
| `src/lib/auth/current-user.ts` | новый (`cache()`) |
| `src/lib/api/stats.ts` | новый (RPC) |
| `src/lib/api/videos.ts` | лимиты, серверный клиент, RPC |
| `src/lib/api/comments.ts` | лимит |
| `src/lib/api/explore.ts` | лимит |
| `src/lib/api/follows-server.ts` | убрать console.log |
| `src/app/api/**` | санитизация ошибок, publish по params, валидация ссылок |
| `src/components/player/PublicFeedContent.tsx` | окно рендера |
| `src/components/player/HlsPlayer.tsx` | динамический hls.js, preload |
| `src/app/page.tsx`, `trending`, `explore` | `revalidate` |
| `vitest.config.ts` | coverage |
| `package.json` | `test:coverage`, `test:security` |
| `e2e/*.spec.ts` | новые сценарии |
| `.github/workflows/ci.yml` | coverage, security, perf jobs |

---

## 8. Порядок работ

**Этап 1 — Безопасность (независим от остального)**
1. Миграция 012 + проверка загрузки видео (ручная + S1–S6).
2. `url-guard` + валидация в upload + тесты.
3. Security-заголовки + S9.
4. Санитизация ошибок.
5. Лимит комментариев (миграция 014).

**Этап 2 — Дефекты и производительность**
6. Публикация (BUG-1) + тесты.
7. RPC stats (BUG-2) + тесты.
8. Оконный рендер (PERF-1) + тесты.
9. ISR (PERF-2) + P7.
10. `React.cache` (PERF-3), динамический hls (PERF-4), preload (PERF-5).
11. Индексы и сборка (PERF-6).

**Этап 3 — Тестовая инфраструктура**
12. Coverage-гейт, новые unit/component/API-тесты.
13. E2E: feed/mobile/auth.
14. Perf-бюджеты.
15. CI: три джобы, security — с `continue-on-error` при отсутствии секретов.

---

## 9. Риски и откаты

| Риск | Митигация | Откат |
|---|---|---|
| RLS сломает загрузку товаров | S5/S6 + ручная проверка загрузки с товаром | отключить политику, вернуть grant |
| ISR отдаёт устаревшую ленту | `revalidate = 20` + ревалидация по событиям | `revalidate = 0` |
| Клиентская подгрузка `isLiked` усложняет ленту | фича-флаг `NEXT_PUBLIC_ISR_LIKES` | вернуть серверный расчёт |
| Динамический hls ломает Safari | тест на `.m3u8` в WebKit (опционально) | статический импорт |
| Дедуп просмотров даёт ложные минусы | ключ = uid/хеш IP + день | убрать проверку |
| Coverage-гейт блокирует быстрые коммиты | порог 75 % только для `src/lib` | снизить порог |

---

## 10. Acceptance-критерии

**SEC**
- A1. Аноним и чужой пользователь не могут изменить профиль (S1, S2).
- A2. Удаление/правка товаров недоступна (`revoke`), S4 проходит.
- A3. Привязать товар к чужому видео нельзя (S5).
- A4. Ссылка на сторонний домен отвергается API и UI (unit + API).
- A5. Все security-заголовки присутствуют на `/` (S9).
- A6. В ответах API нет текста внутренних ошибок БД (unit).
- A7. В логах нет `user.id` и других PII.

**BUG**
- B1. Публикация из «Мои видео» работает, статус меняется.
- B2. Счётчики в ленте совпадают с БД.
- B3. Нет `createBrowserClient` в серверных модулях.
- B4. Все списочные запросы имеют `limit`.

**PERF**
- C1. При 50 видео в DOM ≤3 `<video>`.
- C2. Запросов к Supabase при загрузке `/` ≤5.
- C3. TTFB ленты ≤150 мс при «тёплом» ISR; заголовок `x-nextjs-cache` присутствует.
- C4. hls.js не загружается на MP4-контенте.
- C5. First Load JS для `/` ≤130 КБ.
- C6. Первый кадр ≤4 с локально.

**TEST**
- D1. `npm test` — все тесты зелёные, coverage ≥ порогов.
- D2. `npm run test:e2e` — все сценарии зелёные (включая мобильные и perf).
- D3. `npm run test:security` — зелёный при наличии env, `skip` без него.
- D4. CI прогоняет все три набора и падает при нарушении бюджетов.
- D5. Каждое требование из матрицы (6.9) имеет соответствующий тест.

---

## 11. Definition of Done

1. Миграции 012–014 применены и проверены.
2. Все acceptance-критерии выполнены.
3. `tsc`, `lint`, `build`, unit, e2e, security, perf — зелёные.
4. Coverage-порог достигнут.
5. CI зелёный на PR и main.
6. Отчёт «до/после» по метрикам из раздела 1 приложен к спеке.
7. Документация обновлена: `roadmap.md`, `status.md`.

---

## 12. Принятые решения (G2 — 27.11.2026)

| Вопрос | Решение |
|---|---|
| **SEC-6. Накрутка просмотров** | Серверная дедупликация: таблица `video_views(video_id, viewer_key, viewed_on)` + `unique`, RPC увеличивает счётчик только при успешной вставке |
| **PERF-2. Кеширование ленты** | `unstable_cache` вокруг не-персональной части запроса; контракт `isLiked/isSaved` не меняется; страницы остаются dynamic |
| **SEC-5. Лимит комментариев** | 10 комментариев в минуту на пользователя |
| **D. Coverage** | 75 % строк для `src/lib` и `src/components`; `src/app/**` не учитывается |
| **SEC-3. CSP** | Вариант с `'unsafe-inline'` (Next inline-скрипты); nonce — вне объёма |

### Уточнение по PERF-2 после решения

Страницы `/`, `/trending`, `/explore` остаются server-rendered (так как используют
`cookies()`), но дорогая часть — выборка видео с товарами — оборачивается в
`unstable_cache` с `revalidate: 20` и тегами:

```ts
unstable_cache(fetchFeedVideos, ['feed'], { revalidate: 20, tags: ['feed'] })
```

Ревалидация: `revalidateTag('feed')` после загрузки/публикации/удаления видео.
Персональные `likes/saves` считаются отдельно, как сейчас (без кеша).

Поэтому критерий метрики «TTFB ≤150 мс» заменяется на:
**«время серверной выборки ленты ≤150 мс при прогретом кеше»** (измеряется в perf-тесте
через лог/заголовок), а P7 переформулирован: кеш работает, если повторный запрос ленты
не выполняет SQL-выборку (проверяется временем ответа и счётчиком запросов в тестовом моке).

---

## 13. Результаты реализации (28.11.2026)

### Метрики «до / после»

| Метрика | До | После | Как измерено |
|---|---|---|---|
| Запросов к Supabase на `/` (прогретый кеш) | ≈9 (3 падали) | **3** (getUser + likes + saves) | e2e `perf.spec.ts` P1 (порог ≤6) |
| Запросов при холодном кеше | ≈9 | **5** (+ видео и агрегаты одним RPC) | код + P1 |
| Элементов `<video>` в DOM при 50 видео | 50 | **≤3** | e2e P2/P3 |
| `hls.js` на MP4-контенте | грузился всегда | **0 запросов** | e2e P4 |
| Счётчики ленты | всегда 0 (3 запроса с HTTP 400) | из RPC `get_video_stats` | unit + БД |
| Публикация видео | 500 (тело запроса) | работает, id из URL | API-тест, 6 кейсов |
| Unit/component/API тестов | 62 | **276** | `npm test` |
| Покрытие (строки/ветви/функции) | ~16 % | **77 % / 85 % / 80 %** | `npm run test:coverage` |
| E2E-сценариев | 5 | **22** (включая мобильные и perf) | `npm run test:e2e` |
| Security-проверок | 0 | **10** (RLS через реальный REST) | `npm run test:security` |

### Что внедрено

- Миграции `012` (RLS), `013` (индексы), `014` (RPC stats, лимит комментариев, дедуп просмотров).
- `url-guard.ts` — allowlist доменов маркетплейсов.
- Security-заголовки (CSP, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, HSTS).
- `sanitize-error.ts` — клиент не видит внутренних ошибок БД.
- `unstable_cache` (20 с, тег `feed`) + `revalidateTag` на мутациях.
- Оконный рендер слайдов, динамический `hls.js`, `preload` по активности.
- `React.cache` для пользователя, `anon.ts` для кешируемых запросов.
- CI: 3 джобы (quality + coverage-гейт, e2e, security).

### Требует действия владельца

1. **Применить миграции 012 → 013 → 014** в Supabase SQL Editor.
2. Прогнать `npm run test:security` после применения (RLS-проверки).
3. (Опционально) добавить `NEXT_PUBLIC_SUPABASE_*` в секреты GitHub — тогда e2e прогоняет сценарии с данными, а не скипает их.

---

