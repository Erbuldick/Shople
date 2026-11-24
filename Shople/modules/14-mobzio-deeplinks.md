# Модуль 14: Mobzio Диплинки

## Цель
Интегрировать Mobzio API для генерации диплинков и атрибуции.

### Компоненты
1. `src/lib/mobzio.ts` — обёртка над Mobzio API
2. `src/components/product/ProductCard.tsx` — обновление с диплинком

### Логика
```typescript
// src/lib/mobzio.ts
export async function generateDeeplink(product: Product): Promise<string> {
  const apiKey = process.env.NEXT_PUBLIC_MOBZIO_API_KEY
  const response = await fetch(`https://api.mobzio.com/v1/deeplink`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      marketplace: product.marketplace,
      product_id: product.product_id,
    }),
  })
  const data = await response.json()
  return data.deeplink_url
}
```

### Логика диплинков
1. Клик на «Купить» → вызов Mobzio API
2. Получение диплинк-URL
3. Открытие в новом окне `window.open(deeplink, '_blank')`
4. Fallback: если не может открыть диплинк → скачивание приложения

### Проверка
- [ ] Диплинк генерируется корректно
- [ ] Открывает карточку товара в приложении маркетплейса
- [ ] Fallback работает (открывает страницу в браузере)
- [ ] Атрибуция переходов сохраняется

## Ссылки
- [Mobzio API](https://mobzio.com/docs/api)
