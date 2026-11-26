-- =====================================================
-- Shople — Миграция 011: @username отдельно от имени
-- =====================================================
-- Сейчас «@ник» генерируется на лету из display_name, поэтому
-- у автора фактически одно имя. Добавляем отдельный уникальный
-- username, редактируемый в настройках.
-- Аддитивная, идемпотентная.
-- =====================================================

begin;

alter table public.profiles
  add column if not exists username text;

-- Бэкфилл: имя → безопасный ник + короткий суффикс из id (гарантирует уникальность)
update public.profiles p
   set username = left(
         coalesce(
           nullif(regexp_replace(lower(coalesce(p.display_name, '')), '[^a-z0-9_]+', '_', 'g'), ''),
           'user'
         ),
         20
       ) || '_' || left(replace(p.id::text, '-', ''), 4)
 where p.username is null or p.username = '';

-- Уникальность
create unique index if not exists profiles_username_key on public.profiles (lower(username));

-- Формат: 3–30 символов, только латиница/цифры/подчёркивание
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_username_format'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_username_format
      check (username is null or username ~ '^[a-z0-9_]{3,30}$');
  end if;
end $$;

-- Новым пользователям ник тоже нужен сразу
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_name text;
begin
  base_name := left(
    coalesce(
      nullif(regexp_replace(lower(coalesce(new.raw_user_meta_data->>'display_name', split_part(coalesce(new.email, ''), '@', 1), '')), '[^a-z0-9_]+', '_', 'g'), ''),
      'user'
    ),
    20
  );

  insert into public.profiles (id, display_name, avatar_url, username)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.raw_user_meta_data->>'avatar_url',
    base_name || '_' || left(replace(new.id::text, '-', ''), 4)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

commit;

-- =====================================================
-- Проверка:
--   select id, display_name, username from public.profiles;
-- =====================================================
