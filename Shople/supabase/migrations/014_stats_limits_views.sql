-- =====================================================
-- Shople — Миграция 014: агрегаты, лимит комментариев,
--                        честные просмотры
-- =====================================================
-- 1) RPC get_video_stats — один запрос вместо трёх сломанных
-- 2) Лимит 10 комментариев в минуту
-- 3) Дедупликация просмотров на сервере
-- Идемпотентно.
-- =====================================================

begin;

-- -----------------------------------------------------
-- 1. Агрегаты лайков/сохранений/комментариев одним вызовом
-- -----------------------------------------------------
create or replace function public.get_video_stats(p_video_ids uuid[])
returns table (
  video_id uuid,
  likes bigint,
  saves bigint,
  comments bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select
    ids.id as video_id,
    coalesce((select count(*) from public.video_likes  l where l.video_id = ids.id), 0)::bigint as likes,
    coalesce((select count(*) from public.video_saves  s where s.video_id = ids.id), 0)::bigint as saves,
    coalesce((select count(*) from public.comments    c where c.video_id = ids.id), 0)::bigint as comments
  from unnest(p_video_ids) as ids(id);
$$;

grant execute on function public.get_video_stats(uuid[]) to anon, authenticated;

-- -----------------------------------------------------
-- 2. Лимит комментариев: 10 в минуту на пользователя
-- -----------------------------------------------------
create or replace function public.enforce_comment_rate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  recent_count int;
begin
  select count(*)
    into recent_count
    from public.comments
   where user_id = new.user_id
     and created_at > now() - interval '1 minute';

  if recent_count >= 10 then
    raise exception 'Слишком много комментариев. Подождите минуту.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists comments_rate_limit on public.comments;
create trigger comments_rate_limit
  before insert on public.comments
  for each row execute function public.enforce_comment_rate();

-- -----------------------------------------------------
-- 3. Просмотры: дедупликация по (видео, зритель, день)
-- -----------------------------------------------------
create table if not exists public.video_views (
  video_id   uuid not null references public.videos(id) on delete cascade,
  viewer_key text not null,
  viewed_on  date not null default current_date,
  created_at timestamptz not null default now(),
  primary key (video_id, viewer_key, viewed_on)
);

alter table public.video_views enable row level security;
-- Доступа напрямую нет: только через security definer функцию
revoke all on public.video_views from anon, authenticated;

create index if not exists idx_video_views_day on public.video_views (viewed_on);

-- Старую сигнатуру убираем, иначе вызов с одним аргументом станет неоднозначным
drop function if exists public.increment_video_view(uuid);

create or replace function public.increment_video_view(
  p_video_id uuid,
  p_viewer_key text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
  inserted int := 0;
begin
  v_key := nullif(trim(coalesce(p_viewer_key, '')), '');

  if v_key is null then
    -- Авторизованного различаем по uid, гостя — по IP из заголовков
    v_key := coalesce(
      auth.uid()::text,
      nullif(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), ''),
      'unknown'
    );
  end if;

  v_key := left(v_key, 128);

  insert into public.video_views (video_id, viewer_key)
  select p_video_id, v_key
   where exists (
     select 1 from public.videos v
      where v.id = p_video_id and v.status = 'published'
   )
  on conflict do nothing;

  get diagnostics inserted = row_count;

  if inserted > 0 then
    update public.videos
       set view_count = coalesce(view_count, 0) + 1
     where id = p_video_id;
    return true;
  end if;

  return false;
end;
$$;

grant execute on function public.increment_video_view(uuid, text) to anon, authenticated;

commit;

-- =====================================================
-- Проверка:
--   select * from public.get_video_stats(array(select id from public.videos limit 3));
--   select proname, pronargs from pg_proc where proname = 'increment_video_view';
--   select tgname from pg_trigger where tgname = 'comments_rate_limit';
-- =====================================================
