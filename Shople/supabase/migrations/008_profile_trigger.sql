-- =====================================================
-- Shople — Миграция 008: гарантировать создание профиля
-- =====================================================
-- Симптом: пользователь регистрируется, письмо приходит,
-- но в public.profiles нет записи → ломаются подписки, лента, кабинет.
-- Причина: триггер на auth.users отсутствовал или был удалён.
-- Идемпотентно: пересоздаёт функцию и триггер.
-- =====================================================

begin;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, avatar_url, bio)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.raw_user_meta_data->>'avatar_url',
    null
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Досоздаём профили для пользователей, зарегистрированных без триггера
insert into public.profiles (id, display_name)
select
  u.id,
  coalesce(u.raw_user_meta_data->>'display_name', split_part(coalesce(u.email, ''), '@', 1))
from auth.users u
on conflict (id) do nothing;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   -- 1) триггер существует
--   select tgname from pg_trigger where tgrelid = 'auth.users'::regclass;
--
--   -- 2) все пользователи имеют профиль (должно быть 0)
--   select count(*) from auth.users u
--     left join public.profiles p on p.id = u.id
--    where p.id is null;
-- =====================================================
