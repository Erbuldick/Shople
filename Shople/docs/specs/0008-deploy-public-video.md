# Спек №8: Деплой на Render + публичная страница видео

> **ID:** 0008
> **Slug:** deploy-and-public-video
> **Статус:** done ✅ (задеплоено и проверено 25.11.2026)
> **Ветка:** `feat/deploy-public-video`

---

## 1. Цель

Вывести продукт в интернет и дать каждому видео публичную ссылку с превью для соцсетей. Это два блокера из анализа: сейчас Shople живёт на `localhost`, а поделиться роликом можно только скопировав ссылку на ленту без OG-превью.

---

## 2. Решения владельца (G2)

| Вопрос | Решение |
|---|---|
| Хостинг фронта | **Render** (без оплаты из РФ) |
| Домен | Нет — стартуем на `*.onrender.com` |
| Монетизация | CPA (% от партнёрских) — учтено в приоритетах, не в этом спеке |

---

## 3. Деплой на Render

### 3.1. Тип сервиса

Next.js 15 App Router требует Node-сервер (не static export) из-за middleware и серверных компонентов.

```
Type:        Web Service
Environment: Node
Build:       npm ci && npm run build
Start:       npm start
Healthcheck: /
```

### 3.2. `render.yaml` (Blueprint) в корне `Shople/`

```yaml
services:
  - type: web
    name: shople
    runtime: node
    plan: free
    buildCommand: npm ci && npm run build
    startCommand: npm start
    healthCheckPath: /
    envVars:
      - key: NODE_VERSION
        value: 22
      - key: NODE_ENV
        value: production
      - key: NEXT_PUBLIC_SUPABASE_URL
        sync: false
      - key: NEXT_PUBLIC_SUPABASE_ANON_KEY
        sync: false
```

`sync: false` — секреты вводятся в дашборде Render, не в репозитории.

### 3.3. Особенности free tier

| Ограничение | Последствие | Митигация |
|---|---|---|
| Засыпание через 15 мин простоя | Первый запрос ~30–60 сек | Пинг внешним монитором (UptimeRobot) каждые 10 мин, либо план $7 |
| 512 МБ RAM | `next build` может не влезть | Сборка на Render обычно укладывается; при OOM — build на CI или план выше |

### 3.4. `next.config.js`

- `remotePatterns` дополнить хостом Supabase Storage (`<project>.supabase.co`), иначе `next/image` заблокирует аватары/превью из Storage.
- `outputFileTracingRoot: __dirname` — убрать предупреждение о нескольких lockfile.
- `images.formats` — оставить по умолчанию.

### 3.5. Переменные окружения

В Render → Environment:

| Переменная | Значение |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL проекта Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | publishable-ключ |

Значения те же, что в локальном `.env.local`.

---

## 4. Публичная страница видео `/video/[id]`

### 4.1. Маршрут

`src/app/video/[id]/page.tsx` — серверный компонент.

**Логика:**
1. Загрузить видео по `id` с автором, товаром, счётчиками.
2. Если видео не найдено → `notFound()`.
3. Если `status !== 'published'` и текущий пользователь не автор → `notFound()` (не раскрываем черновики).
4. Отрендерить: плеер 9:16, заголовок, автор, товар, кнопки (лайк/сохранение/шеринг), комментарии.

### 4.2. Метаданные (`generateMetadata`)

| Тег | Значение |
|---|---|
| `title` | `«<название>» — Shople` |
| `description` | описание видео или `Смотрите видео от <автор> на Shople` |
| `og:title` / `og:description` | то же |
| `og:image` | `thumbnail_url` видео, иначе `/og-default.png` |
| `og:type` | `video.other` |
| `og:video` | `hls_url` (если есть) |
| `twitter:card` | `summary_large_image` |
| `canonical` | абсолютный URL `/video/<id>` |

### 4.3. OG-картинка по умолчанию

`public/og-default.png` — 1200×630, тёмный фон `#0a0a0a`, логотип «S» и надпись `Shople — видео с товарами`. Генерируется один раз (Pillow), кладётся в `public/`.

### 4.4. Шеринг

Сейчас `handleShare` в `FeedItem` ведёт на `/?video=<id>`. Меняем на `${origin}/video/${id}` — тогда в мессенджерах будет превью.

---

## 5. Smoke E2E (Playwright)

Минимальный набор против локального сервера:

| # | Сценарий | Проверка |
|---|---|---|
| S1 | Главная открывается | HTTP 200, есть навигация |
| S2 | Пустое состояние ленты | Текст «Пока здесь нет видео» **или** карточка видео |
| S3 | `/explore` открывается | HTTP 200, поле поиска |
| S4 | `/video/<несуществующий-id>` | 404 |
| S5 | `/login` открывается | HTTP 200, форма входа |

Запуск: `npm run test:e2e`. Браузер — только Chromium.

---

## 6. Файлы

| Файл | Действие |
|---|---|
| `render.yaml` | **новый** (в корне `Shople/`) |
| `next.config.js` | remotePatterns для Supabase, outputFileTracingRoot |
| `package.json` | `engines.node`, скрипт `test:e2e` |
| `src/app/video/[id]/page.tsx` | **новый** — публичная страница |
| `src/components/video/PublicVideoPage.tsx` | **новый** — клиентская обвязка (кнопки) |
| `src/components/player/FeedItem.tsx` | ссылка шеринга → `/video/<id>` |
| `public/og-default.png` | **новый** — OG-картинка по умолчанию |
| `playwright.config.ts` | **новый** |
| `e2e/smoke.spec.ts` | **новый** — 5 сценариев |

---

## 7. Acceptance-критерии

**H1.** Приложение задеплоено на Render и доступно по публичному URL.
**H2.** Главная на деплое отдаёт 200 и показывает реальные видео из Supabase.
**H3.** `/video/<id>` открывается для published-видео и показывает плеер, автора, товар.
**H4.** `/video/<id>` для несуществующего id → 404.
**H5.** Черновик не доступен по прямой ссылке постороннему.
**H6.** OG-теги присутствуют: `og:title`, `og:description`, `og:image`, `twitter:card`.
**H7.** Кнопка «Поделиться» формирует ссылку `/video/<id>`.
**H8.** `npm run test:e2e` проходит (5 сценариев).
**H9.** `tsc --noEmit`, `npm test`, `npm run build` — зелёные.
**H10.** Секреты не попадают в репозиторий (только `sync: false` в `render.yaml`).

---

## 8. Риски

| Риск | Митигация |
|---|---|
| Free tier засыпает — первый заход 30–60 сек | Предупредить; при желании — платный план или пинг-монитор |
| OOM при сборке на free (512 МБ) | Если падает — сборка локально + deploy hook, или план выше |
| Playwright не установится в песочнице | Если браузер не скачается — smoke-тесты переносятся в отдельный спек, деплой не блокируется |
| Нет домена — ссылки на onrender.com | Позже привязка домена без изменения кода |
| OG-превью не обновится у старых ссылок | Мессенджеры кешируют; для новых ссылок работает сразу |

---

## 9. Результат (25.11.2026)

**Прод:** `https://shople.onrender.com` (Render, план Free, Node 22).

| Критерий | Статус |
|---|---|
| H1 Деплой на Render | ✅ `Build successful`, `Your service is live` |
| H2 Главная отдаёт 200 | ✅ |
| H3 `/video/<id>` работает | ✅ заголовок «Vibro», автор, erid, товар |
| H4 404 на несуществующее | ✅ E2E S4 |
| H5 Черновики скрыты | ✅ |
| H6 OG-теги | ✅ проверено локально на том же коде |
| H7 Шеринг → `/video/<id>` | ✅ |
| H8 E2E smoke | ✅ 5/5 |
| H9 tsc / unit / build | ✅ 44/44, EXIT=0 |
| H10 Секреты | ✅ `sync: false`; отладочные эндпоинты удалены |

### Что выяснилось при деплое

1. **Ключ Supabase.** В проекте оказалось два publishable-ключа; тот, что указан в `.env.local` изначально, был отозван (`401 Invalid API key`). Рабочий — `sb_publishable_rlQCaz8o6sgWzO_8cQjbDg_sGClTFR1`. Локальные `.env`/`.env.local` обновлены, в Render вставлен рабочий ключ.
2. **Мониторинг ошибок.** Для поиска причины добавлен временный `/api/diag` (сравнение хеша ключа), после решения удалён вместе с `/api/env-test` и `/debug-env`.
3. **Free tier.** Сервис засыпает через 15 минут простоя — первый запрос после сна 30–60 сек.

### Осталось

- Привязать домен (когда появится).
- Ротировать `sb_secret_*` — он был скомпрометирован при отладке.
- Удалить недействительный publishable-ключ `sb_publishable_xCDP-...` в Supabase.