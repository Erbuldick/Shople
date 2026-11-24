# Модуль 6: Социальная Механика

## Цель
Добавить лайки, сохранение и шеринг в правый нижний угол экрана.

### Компоненты
1. `src/components/social/SocialActions.tsx` — стек кнопок
2. `src/components/social/LikeButton.tsx` — кнопка лайка с анимацией
3. `src/components/social/SaveButton.tsx` — кнопка сохранения
4. `src/components/social/ShareButton.tsx` — шеринг

### Логика
```typescript
// LikeButton.tsx
async function toggleLike(videoId: string, currentCount: number) {
  const supabase = createBrowserClient()
  // Проверяем лайкнул ли уже
  const { data } = await supabase
    .from('video_likes')
    .select('id')
    .eq('video_id', videoId)
    .eq('user_id', user.id)
    .single()

  if (data) {
    // Убрать лайк
    await supabase.from('video_likes').delete().eq('id', data.id)
  } else {
    // Поставить лайк
    await supabase.from('video_likes').insert({ video_id: videoId, user_id: user.id })
  }
}
```

### UI
- Правый нижний угол
- Вертикальный стек иконок: лайк ❤, сохранить 🔖, шеринг ↗
- Анимация при клике (scale bounce для лайка)

### Проверка
- [ ] Лайки ставятся/убираются
- [ ] Сохранение в localStorage (или в БД для auth)
- [ ] Шеринг через Web Share API
- [ ] Анимации работают

## Ссылки
- [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)
