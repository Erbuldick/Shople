-- =====================================================
-- Shople — Миграция 022: аватар профиля
-- =====================================================
-- Причина: аватара не было вовсе — в навигации и профиле показывалась первая
-- буква имени. Файлы кладём в отдельный публичный bucket `Avatars`, чтобы
-- картинки профилей не мешались с видео и не наследовали видео-лимиты.
--
-- Путь: `<uid>/avatar-<ts>.jpg`. Политики — как у `Videos`: читают все,
-- пишут и удаляют только владельцы своей папки.
--
-- Идемпотентная, данные не меняет.
-- =====================================================

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'Avatars',
  'Avatars',
  true,
  2097152, -- 2 МБ: сюда попадает уже ужатая картинка 512×512
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Avatars read for all" on storage.objects;
create policy "Avatars read for all"
  on storage.objects for select
  using (bucket_id = 'Avatars');

drop policy if exists "Avatars insert own" on storage.objects;
create policy "Avatars insert own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'Avatars'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

drop policy if exists "Avatars update own" on storage.objects;
create policy "Avatars update own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'Avatars'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  )
  with check (
    bucket_id = 'Avatars'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

drop policy if exists "Avatars delete own" on storage.objects;
create policy "Avatars delete own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'Avatars'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select id, public, file_size_limit, allowed_mime_types
--     from storage.buckets where id = 'Avatars';
--
--   select policyname, cmd from pg_policies
--    where schemaname='storage' and tablename='objects'
--      and policyname like 'Avatars%';
-- =====================================================
