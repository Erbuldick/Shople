# Модуль 9: Creator Studio — Библиотека Видео

## Цель
Создать библиотеку видео автора с карточками и статусами.

### Компоненты
1. `src/app/creatorstudio/library/page.tsx` — страница библиотеки
2. `src/components/library/VideoCard.tsx` — карточка видео
3. `src/components/library/VideoGrid.tsx` — сетка карточек
4. `src/components/library/StatusBadge.tsx` — бейдж статуса

### Данные
```typescript
export async function getCreatorVideos(creatorId: string) {
  const supabase = createServerClient(url, key)
  const { data } = await supabase
    .from('videos')
    .select(`
      *,
      video_products(products(*))
    `)
    .eq('creator_id', creatorId)
    .order('created_at', { ascending: false })
  return data
}
```

### UI
- Сетка карточек (2 колонки на десктопе, 1 на мобильном)
- Каждая карточка: превью видео, название, статус-бейдж, привязанный товар
- Статусы: draft (серый), processing (жёлтый), published (зелёный), rejected (красный)
- Пагинация по 20 видео на страницу

### Проверка
- [ ] Все видео автора видны
- [ ] Статусы корректны
- [ ] Привязанные товары отображаются
- [ ] Пагинация работает

## Ссылки
- [Supabase .order()](https://supabase.com/docs/reference/javascript/order)
