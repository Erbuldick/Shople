# Модуль 13: Профили Авторов + Комментарии

## Цель
Создать страницы авторов и комментарии к видео.

### Компоненты
1. `src/app/profile/[id]/page.tsx` — страница профиля
2. `src/components/profile/AuthorProfile.tsx` — профиль
3. `src/components/comments/CommentSection.tsx` — секция комментариев
4. `src/components/comments/CommentInput.tsx` — форма ввода
5. `src/components/comments/CommentItem.tsx` — один комментарий

### Данные
```typescript
export async function getAuthorProfile(id: string) {
  const supabase = createServerClient(url, key)
  const { data: profile } = await supabase
    .from('profiles')
    .select('*, videos(count)')
    .eq('id', id)
    .single()
  return profile
}

export async function getVideoComments(videoId: string) {
  const supabase = createServerClient(url, key)
  const { data } = await supabase
    .from('comments')
    .select(`
      *,
      profiles(email, avatar_url)
    `)
    .eq('video_id', videoId)
    .order('created_at', { ascending: true })
  return data
}
```

### Таблица comments (дополнительно)
| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| video_id | uuid → videos.id | FK |
| user_id | uuid → profiles.id | FK |
| text | text | NOT NULL |
| created_at | timestamptz | |

### UI
- **Профиль:** аватар, имя, био, статистика (подписчики, видео), сетка видео
- **Комментарии:** список комментариев + форма ввода
- Тёмная тема, карточки комментариев

### Проверка
- [ ] Профиль автора загружается
- [ ] Статистика корректна
- [ ] Комментарии отображаются
- [ ] Форма ввода работает

## Ссылки
- [Supabase Relational Data](https://supabase.com/docs/guides/database/postgres/relational-databases)
