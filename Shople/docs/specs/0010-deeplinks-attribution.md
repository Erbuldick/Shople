# Спек №10: Диплинки маркетплейсов и атрибуция кликов

> **ID:** 0010
> **Slug:** deeplinks-attribution
> **Статус:** approved (G2) → in-progress
> **Зависит от:** спеки 0001, 0002, 0007
> **Ветка:** `feat/deeplinks`

---

## 1. Цель

Клик «Купить» должен открывать карточку товара в приложении маркетплейса на телефоне и на сайте — на десктопе, с корректной атрибуцией клика. **Без Mobzio** — universal links маркетплейсов работают и сами.

Заодно закрыть дыру в аналитике: сейчас `product_clicked` пишется без указания товара, поэтому нельзя понять, какой товар кликают.

---

## 2. Текущее состояние

| Компонент | Статус |
|---|---|
| `products.deeplink` | хранит ссылку, введённую автором при загрузке |
| `ProductCard` | `window.open(deeplink, '_blank')` — на мобильном universal link часто не срабатывает |
| `video_events` | пишется `product_clicked`, но **без `product_id`** |
| Fallback | `deeplink` может быть `null` / `'#'` → клик никуда не ведёт |
| Mobzio | не используется (ключ не нужен) |

---

## 3. Как работают universal links

| Маркетплейс | Ссылка открывает приложение |
|---|---|
| Wildberries | `https://www.wildberries.ru/catalog/<id>/detail.aspx` |
| Ozon | `https://www.ozon.ru/product/<id>/` |
| Яндекс Маркет | `https://market.yandex.ru/product--<id>` |
| Kaspi | `https://kaspi.kz/shop/p/<id>/` |

Если приложение не установлено — открывается сайт маркетплейса. Дополнительные схемы (`wb://`, `ozon://`) не нужны: universal links работают надёжнее и не требуют обрабатывать «приложение не открылось».

---

## 4. Что делаем

### 4.1. Утилита `src/lib/deeplink.ts`

```ts
buildProductUrl({ deeplink, marketplace, productId }) → string
openProductUrl(url) → void   // mobile: location.href, desktop: window.open
isMobileUserAgent() → boolean
```

Правила:
1. Если `deeplink` задан и не `'#'` — используем его как есть (там может быть партнёрская ссылка автора).
2. Иначе строим по `marketplace + productId`.
3. Если данных нет — `'#'` (кнопка «Купить» становится неактивной).

### 4.2. Открытие ссылки

| Устройство | Способ | Почему |
|---|---|---|
| Mobile | `window.location.href = url` | Universal link срабатывает только при прямом переходе; `window.open` часто блокируется |
| Desktop | `window.open(url, '_blank', 'noopener')` | Не уводит со страницы |

### 4.3. Атрибуция

Миграция `009`: добавить `product_id` в `video_events`.

- `trackEvent(videoId, eventType, productId?)` — третий аргумент.
- `product_clicked` пишется с `product_id`.
- RPC `get_creator_stats` не меняется (считает по `event_type`).

Дополнительно: добавляем в ссылку метки источника, если у маркетплейса они поддерживаются:

```
?utm_source=shople&utm_medium=video&utm_campaign=<videoId>
```

Добавляем **только** если ссылка ведёт на домен маркетплейса и в ней ещё нет `utm_source`.

### 4.4. UI

- `ProductCard` — кнопка «Купить» ведёт через `openProductUrl`; если ссылки нет — `disabled` и подпись «Ссылка недоступна».
- Показываем ненавязчивое «Открываем…» на 1.5 сек? Нет — лишнее, universal link сам переключает.

---

## 5. Файлы

| Файл | Действие |
|---|---|
| `supabase/migrations/009_event_product.sql` | **новый** — `product_id` в `video_events` |
| `src/lib/deeplink.ts` | **новый** — построение и открытие ссылок |
| `src/lib/analytics.ts` | `trackEvent` принимает `productId` |
| `src/components/product/ProductCard.tsx` | использовать `openProductUrl`, пропсы `marketplace`/`productId` |
| `src/lib/api/videos.ts`, `explore.ts`, `video.ts` | отдавать `marketplace` и `productId` товара |
| `src/types/index.ts` | расширить тип товара в `FeedItemData` |
| `src/components/player/FeedItem.tsx`, `video/PublicVideoPage.tsx`, `explore/ExploreClient.tsx` | передавать товар целиком и `productId` в аналитику |

---

## 6. Acceptance-критерии

**K1.** Десктоп: клик «Купить» открывает ссылку в новой вкладке.
**K2.** Мобильный: клик «Купить» — переход в текущем окне (срабатывает universal link).
**K3.** Если `deeplink` пуст — ссылка строится по `marketplace + productId`.
**K4.** Если данных нет совсем — кнопка неактивна, текст «Ссылка недоступна».
**K5.** `product_clicked` пишется с непустым `product_id` (проверка SQL).
**K6.** UTM-метки добавляются один раз и только к доменам маркетплейсов.
**K7.** Работает для `wb`, `ozon`, `yandex`, `kaspi`.
**K8.** `tsc`, `npm test`, `npm run build` — зелёные.

---

## 7. Риски

| Риск | Митигация |
|---|---|
| Ozon требует slug, а не только id | Основной путь — `deeplink` автора; fallback по id работает для многих ссылок |
| UTM ломает партнёрскую ссылку | Добавляем только если `utm_source` ещё нет |
| `window.open` блокируется | На мобильных используем `location.href` |
| `product_id` может отсутствовать у старых событий | Колонка nullable |