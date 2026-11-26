-- =====================================================
-- Shople — Миграция 009: product_id в событиях
-- =====================================================
-- Позволяет понять, какой товар кликают, а не только видео.
-- Аддитивная, идемпотентная.
-- =====================================================

begin;

alter table public.video_events
  add column if not exists product_id uuid references public.products(id) on delete set null;

create index if not exists idx_events_product on public.video_events(product_id);

commit;

-- =====================================================
-- Проверка:
--   select column_name from information_schema.columns
--    where table_schema='public' and table_name='video_events';
-- =====================================================
