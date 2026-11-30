-- =====================================================
-- Shople — Миграция 023: переходы по товарам для автора
-- =====================================================
-- Причина: `video_events` write-only (единственная политика — INSERT),
-- поэтому автор не видит, какие товары приносят переходы. Агрегаты по видео
-- уже считает `get_creator_stats`, но разбивки по товарам не было.
--
-- Функция повторяет подход `get_creator_stats`: SECURITY DEFINER, но выборка
-- жёстко ограничена видео текущего пользователя (`creator_id = auth.uid()`).
-- Прямой SELECT из таблицы автору по-прежнему недоступен.
--
-- Аддитивная и идемпотентная.
-- =====================================================

begin;

create index if not exists idx_events_clicks
  on public.video_events (event_type, created_at);

create or replace function public.get_creator_product_clicks(p_days int default 30)
returns table (
  product_id uuid,
  title text,
  marketplace text,
  clicks bigint,
  last_clicked_at timestamptz
)
language sql
stable
security definer
set search_path to 'public'
as $$
  with mine as (
    select id from public.videos where creator_id = auth.uid()
  ),
  clicks as (
    select
      e.product_id,
      e.video_id,
      e.created_at
    from public.video_events e
    join mine m on m.id = e.video_id
    where e.event_type = 'product_clicked'
      and e.product_id is not null
      and e.created_at >= now() - make_interval(days => greatest(coalesce(p_days, 30), 1))
  )
  select
    c.product_id,
    coalesce(
      nullif(max(vp.display_title), ''),
      p.title,
      'Товар ' || coalesce(p.marketplace::text, '')
    ) as title,
    p.marketplace::text as marketplace,
    count(*)::bigint as clicks,
    max(c.created_at) as last_clicked_at
  from clicks c
  join public.products p on p.id = c.product_id
  left join public.video_products vp
    on vp.video_id = c.video_id
   and vp.product_id = c.product_id
  group by c.product_id, p.title, p.marketplace
  order by clicks desc, max(c.created_at) desc
  limit 50;
$$;

grant execute on function public.get_creator_product_clicks(int) to authenticated;

commit;

-- =====================================================
-- Проверка (выполни отдельно):
--
--   select p.address, p.price, p.symbol from public.products p, (
--     select * from public.get_creator_product_clicks(30)
--   ) x where p.id = x.product_id limit 5;
-- =====================================================
