# Context

## Продукт
Shople — **video-first shoppable marketplace**. Короткие вертикальные видео (9:16) с привязанными товарами маркетплейсов. Пользователь смотрит видео → видит карточку товара → кликает «Купить» → открывается карточка в приложении маркетплейса (WB/Ozon/ЯМ/Kaspi).

## Ключевые сущности
- **Video** — HLS-видео от VdoHide, привязанный товар(ы), статус (draft/processing/published/rejected), erid-токен
- **Product** — название, цена, изображение, диплинк Mobzio
- **Profile** — автор видео, аватар, био
- **Event** — write-only аналитика (просмотр, клик)

## Архитектура
```
[Next.js Web] ←→ [Supabase]
       ↑              ↑
       │         [Postgres + RLS]
       │
[Render Proxy] ←→ [VdoHide API]
       ↑
  [Вебхуки о транскодинге]
```

## Схемы таблиц (ссылки на миграции)
- `profiles` — `modules/01-supabase-schema.md`
- `videos` — `modules/01-supabase-schema.md`
- `products` — `modules/01-supabase-schema.md`
- `video_products` — `modules/01-supabase-schema.md`
- `video_events` — `modules/01-supabase-schema.md`

## API Endpoints
- **VdoHide:** `POST /videos`, `POST /transcode`, вебхуки `POST /webhooks/vdohide`
- **Mobzio:** `GET /deeplink?product_id=...`
- **Render Proxy:** `POST /api/upload`, `POST /webhooks/vdohide`

## Лимиты бесплатных сервисов
| Сервис | Лимит | Риск |
|--------|-------|------|
| VdoHide | HLS + CDN free to start | Молодой сервис |
| Supabase | 500 МБ, 50к MAU | Засыпание через неделю |
| Render | 750 ч/мес | Засыпание через 15 мин |
| Mobzio | 200 переходов (триал) | Триал ограничен |
