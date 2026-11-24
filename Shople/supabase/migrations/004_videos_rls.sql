-- =====================================================
-- Shople — Миграция 004: RLS-политики для videos
-- =====================================================
-- Причина: на `videos` включён RLS, но SELECT-политик нет —
--   анонимный пользователь получает пустой список,
--   то есть гость не видит ленту.
-- Аддитивная, идемпотентная. Существующие данные не трогает.
-- Применение: Supabase Dashboard → SQL Editor → Run.
-- =====================================================

begin;

alter table public.videos enable row level security;

-- Публичное чтение только опубликованных
drop policy if exists "videos_select_published" on public.videos;
create policy "videos_select_published"
  on public.videos for select
  using (status = 'published');

-- Автор видит свои видео в любом статусе
drop policy if exists "videos_select_own" on public.videos;
create policy "videos_select_own"
  on public.videos for select
  using (creator_id = auth.uid());

-- Автор создаёт видео только от своего имени
drop policy if exists "videos_insert_own" on public.videos;
create policy "videos_insert_own"
  on public.videos for insert
  with check (creator_id = auth.uid());

-- Автор обновляет свои видео
drop policy if exists "videos_update_own" on public.videos;
create policy "videos_update_own"
  on public.videos for update
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());

-- Автор удаляет свои видео
drop policy if exists "videos_delete_own" on public.videos;
create policy "videos_delete_own"
  on public.videos for delete
  using (creator_id = auth.uid());

-- Права доступа
grant select on public.videos to anon, authenticated;
grant insert, update, delete on public.videos to authenticated;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select policyname, cmd from pg_policies
--    where schemaname = 'public' and tablename = 'videos';
--
-- Должно быть 5 политик: SELECT x2, INSERT, UPDATE, DELETE.
-- =====================================================
