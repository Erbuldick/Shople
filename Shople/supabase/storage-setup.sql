-- Создаём bucket для хранения видео
insert into storage.buckets (id, name, public)
values ('videos', 'videos', false)
on conflict do nothing;

-- Если bucket уже существует, убеждаемся что он публичный (для ленте)
update storage.buckets set public = true where id = 'videos';

-- RLS для storage
alter table storage.objects enable row level security;

-- Разрешаем авторизованным загружать видео
create policy "Users can upload videos"
on storage.objects for insert
with check (bucket_id = 'videos' and auth.uid() is not null);

-- Разрешаем читать публичные видео
create policy "Anyone can read videos"
on storage.objects for select
using (bucket_id = 'videos' and public = true);

-- Разрешаем обновлять только владельцам
create policy "Users can update own videos"
on storage.objects for update
using (bucket_id = 'videos' and auth.uid()::text = owner);

-- Разрешаем удалять только владельцам
create policy "Users can delete own videos"
on storage.objects for delete
using (bucket_id = 'videos' and auth.uid()::text = owner);
