# Спек №3: VdoHide HLS-транскодинг

> **ID:** 0003
> **Slug:** vdohide-hls
> **Статус:** draft — ждёт утверждения (G2)
> **Зависит от:** спеки 0001 (лента) + 0002 (загрузка Storage)
> **Ветка:** `feat/vdohide-hls`

---

## 1. Цель и контекст

Сейчас загруженное видео хранится как MP4 в Supabase Storage и отдаётся напрямую браузеру. Это расходует лимит Storage (1 ГБ) при каждом воспроизведении целиком, без адаптивного битрейта. VdoHide — сервис HLS-транскодинга: загружаем MP4 → получаем HLS-плейлист (.m3u8) + CDN. Плеер (hls.js) уже умеет играть HLS.

**Что считаем успехом:** видео загружается → отправляется на VdoHide → через несколько минут hls_url обновляется на HLS-ссылку → лента воспроизводит HLS через hls.js.

---

## 2. Текущее состояние

| Компонент | Статус |
|---|---|
| `/api/upload` | Сохраняет MP4 в Supabase Storage, пишет `hls_url` = Storage URL |
| `HlsPlayer` | Умеет и HLS (hls.js), и MP4 (video.src) |
| `proxy/src/index.ts` | Express-сервер: upload → VdoHide + вебхуки. **Не задеплоен.** |
| VdoHide API | Нет ключа в env. Ссылка: `https://api.vdohide.com` |

**Факт:** прокси написан и функционально готов. Он:
- Принимает файл через multer (до 500 МБ)
- Отправляет в VdoHide API (`POST /v1/videos`)
- Получает `{ video_id, hls_url }`
- Создаёт запись в Supabase (через service_role key)
- Обрабатывает вебхуки (`POST /webhooks/vdohide`) для обновления статуса

---

## 3. Архитектура

```
[Браузер] → /api/upload (Next.js) → [Supabase Storage] + [VdoHide API]
                                               ↓                    ↓
                                    MP4 (Storage)          HLS (VdoHide CDN)
                                               ↓                    ↓
                                    vdohide_video_id на VdoHide ← вебхук
                                               ↓
                                    update status + hls_url
```

### Два пути

**Storage-first (текущий):** MP4 → Storage → published. Видео доступно сразу как MP4.
**VdoHide-async:** MP4 → Storage + **VdoHide API** → VdoHide транскодит → **вебхук** → `hls_url` меняется на HLS → плеер переключается на HLS.

Ход: 1) Storage сразу, 2) VdoHide асинхронно, 3) когда HLS готов — обновление.

### Зачем Storage-first, если VdoHide всё равно даёт HLS?

Если VdoHide недоступен (нет ключа, лимит, ошибка) — видео работает как MP4. HLS — апгрейд, а не замена.

---

## 4. Scope

### Must-have

1. **VdoHide API key** в `NEXT_PUBLIC_VDOHIDE_API_KEY` (или в `proxy/.env`).
2. `/api/upload` — после сохранения в Storage, отправляет файл в VdoHide API (прямо, без прокси).
3. `vdohide_video_id` сохраняется в `videos` (нужна миграция `005`: `alter table videos add column if not exists vdohide_video_id text` — колонка уже существует с миграции 002, так что только убедиться).
4. **Вебхук от VdoHide** → `POST /api/webhooks/vdohide` → обновляет `hls_url` и `status`.
5. Если HLS готов — `fetchFeedVideos()` отдаёт HLS-ссылку, `HlsPlayer` играет через hls.js.
6. Если HLS не готов (ещё транскодится) — плеер играет MP4 из Storage.

### Should-have

7. Статус видео: `processing` → `published` (сейчас сразу `published`).
8. Уведомление автору в `/profile/videos`, когда HLS готов.

### Won't-have (в этом спеке)

- Деплой отдельного Render-прокси (прокси остаётся референсом, `/api/upload` вызывает VdoHide напрямую).
- Mobzio (диплинки) — отдельный спек.
- Каскадное обновление старых MP4 (их можно перекодировать отдельно).

---

## 5. Варианты реализации

### Вариант A — Прямые вызовы из Next.js API (рекомендую)

`/api/upload` вызывает VdoHide API напрямую через `fetch`. Не нужен отдельный сервер, не нужен Render.

**Плюсы:** ✓ Нет деплоя, ✓ Меньше движущихся частей, ✓ Можно в том же Vercel  
**Минусы:** — VdoHide API-ключ будет в env Vercel (безопасно, но не в браузере)

### Вариант B — Прокси на Render (как в исходном плане)

Express-прокси на Render принимает файл → отправляет в VdoHide → пишет в Supabase.

**Плюсы:** ✓ Изолирован, ✓ rate-limit отдельно  
**Минусы:** — Нужен Render-аккаунт, — Деплой, — Сложнее отладка

### Рекомендация

**Вариант A** — прямой вызов из `/api/upload`. Прокси (`proxy/src/index.ts`) сохраняем как референс, но не используем.

---

## 6. API / контракты

### VdoHide API (внешний)

Ожидаемая структура (документация VdoHide):

| Endpoint | Метод | Описание |
|---|---|---|
| `/v1/videos` | `POST` | Загрузить видео → получить `{ video_id, hls_url }` |
| `/v1/transcode` | `POST` | Запросить транскодинг существующего видео |

**Вебхук от VdoHide:**

```json
{
  "video_id": "vdohide-uuid",
  "status": "completed" | "failed",
  "hls_url": "https://cdn.vdohide.com/.../index.m3u8"
}
```

### `POST /api/webhooks/vdohide` (новый эндпоинт)

```typescript
// request body — тело вебхука от VdoHide
interface VdoHideWebhook {
  video_id: string;      // vdohide_video_id
  status: 'completed' | 'failed';
  hls_url?: string;      // только при status === 'completed'
}

// response 200 OK (иначе VdoHide будет переотправлять)
{ "ok": true }
```

**Логика:**
1. Найти `videos` по `vdohide_video_id`.
2. Если `status === 'completed'` → обновить `hls_url` и `status = 'published'`.
3. Если `status === 'failed'` → `status = 'failed'`, оставить MP4-ссылку как fallback.

### `POST /api/upload` — доработка

После сохранения в Storage + insert в `videos`:

```typescript
// Асинхронная отправка на VdoHide (не блокирует ответ)
supabase.from('videos').update({ status: 'processing' }).eq('id', videoRow.id)

const vdohideRes = await fetch('https://api.vdohide.com/v1/videos', {
  method: 'POST',
  headers: { 'Authorization': `Bearer ${VDOHIDE_API_KEY}` },
  body: formData, // тот же файл
})

if (vdohideRes.ok) {
  const { video_id } = await vdohideRes.json()
  await supabase.from('videos').update({ vdohide_video_id: video_id }).eq('id', videoRow.id)
}
```

**Важно:** файл уже есть в памяти (FormData), можно отправить и в VdoHide без повторного чтения.

---

## 7. Acceptance-критерии

**C1. VdoHide API-ключ задан** — `VDOHIDE_API_KEY` в `.env.local` (не пустой, не заглушка).

**C2. Видео отправляется на VdoHide** — при загрузке MP4, после Storage, `POST /v1/videos` уходит с файлом.

**C3. vdohide_video_id сохраняется** — в `videos` заполняется колонка `vdohide_video_id` после успешного ответа VdoHide.

**C4. Вебхук processed** — при `POST /api/webhooks/vdohide` с `status=completed`, `hls_url` обновляется, `status` проставляется `published`.

**C5. HLS проигрывается** — после вебхука лента начинает играть HLS через hls.js (не MP4).

**C6. Fallback MP4** — если VdoHide вернул ошибку, видео остаётся как MP4 и играется.

**C7. Статус processing** — пока VdoHide транскодит, статус `processing` (в библиотеке автора видно).

**C8. Без VdoHide ключа** — загрузка работает как сейчас (MP4 в Storage), VdoHide шаг пропускается без ошибки.

**C9. Сборка и типы** — `tsc --noEmit` и `npm run build` без ошибок.

---

## 8. План работ

1. **Завести `VDOHIDE_API_KEY`** в `.env.local` — без этого ничего не работает.
2. Доработать `/api/upload` — после Storage отправить файл в VdoHide, обновить `status` → `processing`, сохранить `vdohide_video_id`.
3. Создать `POST /api/webhooks/vdohide` — принимать вебхук, обновлять `hls_url` + `status`.
4. `providers/url.ts` — экранировать VdoHide URL, добавить в `next.config.js` remotePatterns.
5. Проверка C1–C9.

---

## 9. Риски и открытые вопросы

| Риск | Митигация |
|---|---|
| Нет VdoHide API-ключа | Спек не начнётся — нужен ключ |
| VdoHide API несовместим с ожиданиями | Ответы: `{ video_id, hls_url }` — если иначе, адаптируем на этапе реализации |
| Вебхук не доходит (локальный dev) | Использовать `ngrok` / `smoo.sh` для туннеля; или опрашивать статус по `video_id` |
| HLS-плеер не играет конкретный HLS-поток VdoHide | Уже работает с hls.js — проверяли на этапе спека 0001 |

**Открытые вопросы:**

1. **VdoHide API-ключ есть?** Да/Нет — от этого зависит, можно ли вообще начать.
2. **Тип вебхука:** VdoHide присылает `POST` с JSON → просто принимаем. Если вебхук не поддерживается — делаем polling.
3. **Render-прокси:** нужен или референс удалить?

---

## 10. Чек-лист готовности спека

- [x] Все обязательные разделы заполнены.
- [x] Acceptance-критерии проверяемы (C1–C9).
- [ ] VdoHide API-ключ подтверждён (нужен ответ владельца).
- [ ] **Владелец утвердил спек (G2)** — ожидается.