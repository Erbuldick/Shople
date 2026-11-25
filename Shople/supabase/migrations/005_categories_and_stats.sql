-- =====================================================
-- Shople — Миграция 005: категории видео + статистика автора
-- =====================================================
-- Аддитивная, идемпотентная. Существующие данные не трогает.
-- Применение: Supabase Dashboard → SQL Editor → Run.
-- =====================================================

begin;

-- -----------------------------------------------------
-- 1. Категория видео
-- -----------------------------------------------------
alter table public.videos
  add column if not exists category text;

create index if not exists idx_videos_category on public.videos(category);

-- -----------------------------------------------------
-- 2. Статистика автора (RPC)
--    video_events остаётся write-only: чужие события нечитаемы,
--    функция возвращает только агрегаты по видео текущего автора.
-- -----------------------------------------------------
create or replace function public.get_creator_stats()
returns table (
  total_views bigint,
  total_clicks bigint,
  video_count bigint,
  conversion numeric
)
language sql
security definer
set search_path = public
stable
as $$
  with mine as (
    select id, view_count
    from public.videos
    where creator_id = auth.uid()
  ),
  views as (
    select coalesce(sum(view_count), 0)::bigint as v from mine
  ),
  clicks as (
    select count(*)::bigint as c
    from public.video_events e
    join mine m on m.id = e.video_id
    where e.event_type = 'product_clicked'
  ),
  cnt as (
    select count(*)::bigint as n from mine
  )
  select
    views.v                                as total_views,
    clicks.c                               as total_clicks,
    cnt.n                                  as video_count,
    case
      when views.v > 0 then round(100.0 * clicks.c / views.v, 2)
      else 0::numeric
    end                                    as conversion
  from views, clicks, cnt;
$$;

grant execute on function public.get_creator_stats() to authenticated;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   -- колонка появилась
--   select column_name from information_schema.columns
--    where table_schema='public' and table_name='videos' and column_name='category';
--
--   -- функция есть (в списке с get_creator_stats)
--   select proname from pg_proc where proname = 'get_creator_stats';
--
--   -- статистика от имени авторизованного пользователя
--   select * from public.get_creator_stats();
-- =====================================================
