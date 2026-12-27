-- =====================================================
-- Shople — Миграция 020: удаление файлов из Storage
-- =====================================================
-- Причина: в bucket `Videos` были политики INSERT и SELECT, но не DELETE.
-- `storage.remove()` при удалении видео проходил молча и ничего не удалял:
-- файлы копились в бесплатном лимите 500 МБ, а пользователь видел
-- «видео удалено».
--
-- Теперь владелец может удалять объекты только из своей папки
-- (`<uid>/...`), как и загружать их.
-- =====================================================

begin;

drop policy if exists "Delete own files" on storage.objects;
create policy "Delete own files"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'Videos'
    and (select auth.uid())::text = (storage.foldername(name))[1]
  );

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select policyname, cmd from pg_policies
--    where schemaname = 'storage' and tablename = 'objects'
--    order by cmd;
-- =====================================================
