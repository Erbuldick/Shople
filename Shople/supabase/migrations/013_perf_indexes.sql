-- =====================================================
-- Shople — Миграция 013: индексы под реальные запросы
-- =====================================================
-- Лента: WHERE status = 'published' ORDER BY created_at DESC
-- Топ:   WHERE status = 'published' ORDER BY view_count DESC
-- Лайки/сохранения: WHERE user_id = ? AND video_id IN (...)
-- Комментарии: WHERE video_id = ? ORDER BY created_at
-- Идемпотентно.
-- =====================================================

begin;

-- Лента и «Топ» — композитные индексы вместо раздельных
create index if not exists idx_videos_status_created
  on public.videos (status, created_at desc);

create index if not exists idx_videos_status_views
  on public.videos (status, view_count desc);

-- Лайки и сохранения конкретного пользователя
create index if not exists idx_likes_user
  on public.video_likes (user_id, video_id);

create index if not exists idx_saves_user
  on public.video_saves (user_id, video_id);

-- Комментарии видео в порядке времени
create index if not exists idx_comments_video_created
  on public.comments (video_id, created_at);

-- Комментарии пользователя (для лимита и «моих»)
create index if not exists idx_comments_user_created
  on public.comments (user_id, created_at desc);

commit;

-- =====================================================
-- Проверка:
--   select indexname from pg_indexes
--    where schemaname = 'public' and tablename = 'videos';
-- =====================================================
