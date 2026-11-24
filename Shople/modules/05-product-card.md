# Модуль 5: Карточка Товара

## Цель
Создать карточку товара поверх видео с кнопкой «Купить» (Mobzio диплинк).

### Компоненты
1. `src/components/product/ProductCard.tsx` — карточка
2. `src/lib/deeplink.ts` — утилита для генерации диплинков

### UI
- Левый нижний угол экрана
- Миниатюра товара (обёрнутая в `<video>` фон)
- Название товара (2 строки макс)
- Цена
- Кнопка «Купить» (яркий акцент, полупрозрачный фон)
- `backdrop-filter: blur(8px)` для полупрозрачности

### Логика
```typescript
// src/components/product/ProductCard.tsx
function handleBuyClick(product: Product) {
  const deeplink = generateDeeplink(product) // Mobzio URL
  window.open(deeplink, '_blank')
  // Отправить event
  trackEvent(product.video_id, 'product_clicked')
}
```

### Проверка
- [ ] Карточка видна поверх видео
- [ ] Не перекрывает ключевые объекты в кадре
- [ ] Клик открывает маркетплейс через диплинк
- [ ] backdrop-filter: blur работает

## Ссылки
- [Mobzio Docs](https://mobzio.com/docs)
