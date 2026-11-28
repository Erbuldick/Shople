-- =====================================================
-- Shople — Миграция 015: исправления по advisors
-- =====================================================
-- 1) Удалить дублирующиеся индексы (остались от старых миграций)
-- 2) Индекс на video_products.product_id (foreign key без индекса)
-- 3) Закрыть публичный RPC-доступ к триггерной функции и триггеру профилей
-- =====================================================

begin;

-- 1. Дубли индексов
drop index if exists public.idx_videos_creator;
drop index if exists public.videos_creator_id_idx;
drop index if exists public.idx_videos_status;
drop index if exists public.videos_status_idx;

-- 2. Недостающий индекс на внешний ключ
create index if not exists idx_video_products_product
  on public.video_products (product_id);

-- 3. Закрываем публичный RPC-доступ к enforce_comment_rate и handle_new_user
-- (это trigger-функции, не предназначенные для прямого вызова)
revoke execute on function public.enforce_comment_rate() from anon;
revoke execute on function public.handle_new_user() from anon;

commit;