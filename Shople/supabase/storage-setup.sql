-- =====================================================
-- Shople — Storage setup: bucket Videos
-- =====================================================
-- Bucket публичный: файлы читает кто угодно (гость видит ленту).
-- Загружать / обновлять / удалять — только владелец по пути <uid>/<file>.
-- =====================================================

-- Создаём bucket (idempotent)
insert into storage.buckets (id, name, public)
values ('Videos', 'Videos', true)
on conflict (id) do update set public = true;

-- RLS
alter table storage.objects enable row level security;

-- Авторизованные загружают: путь должен начинаться со своего uid
drop policy if exists "shople_upload_own" on storage.objects;
create policy "shople_upload_own"
on storage.objects for insert
with check (
  bucket_id = 'Videos'
  and auth.uid() is not null
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Публичное чтение
drop policy if exists "shople_read_any" on storage.objects;
create policy "shople_read_any"
on storage.objects for select
using (bucket_id = 'Videos');

-- Обновление — только владелец
drop policy if exists "shople_update_own" on storage.objects;
create policy "shople_update_own"
on storage.objects for update
using (bucket_id = 'Videos' and auth.uid()::text = owner);

-- Удаление — только владелец
drop policy if exists "shople_delete_own" on storage.objects;
create policy "shople_delete_own"
on storage.objects for delete
using (bucket_id = 'Videos' and auth.uid()::text = owner);