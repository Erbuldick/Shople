-- =====================================================
-- Shople — Миграция 010: гигиена
-- =====================================================
-- 1) Инкремент просмотров (сейчас view_count всегда 0)
-- 2) Валидация длины комментариев
-- Аддитивная, идемпотентная.
-- =====================================================

begin;

-- -----------------------------------------------------
-- 1. Просмотры
-- -----------------------------------------------------
create or replace function public.increment_video_view(p_video_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.videos
     set view_count = coalesce(view_count, 0) + 1
   where id = p_video_id
     and status = 'published';
$$;

grant execute on function public.increment_video_view(uuid) to anon, authenticated;

-- -----------------------------------------------------
-- 2. Комментарии: длина 1..2000
-- -----------------------------------------------------
-- Сначала подрезаем существующие нарушения, иначе CHECK не создастся
update public.comments
   set text = left(text, 2000)
 where char_length(text) > 2000;

delete from public.comments
 where char_length(coalesce(text, '')) = 0;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'comments_text_length'
      and conrelid = 'public.comments'::regclass
  ) then
    alter table public.comments
      add constraint comments_text_length
      check (char_length(text) between 1 and 2000);
  end if;
end $$;

commit;

-- =====================================================
-- Проверка:
--
--   -- функция есть
--   select proname from pg_proc where proname = 'increment_video_view';
--
--   -- текущие просмотры
--   select id, title, view_count from public.videos order by created_at desc limit 5;
--
--   -- ограничение на длину
--   select conname from pg_constraint where conname = 'comments_text_length';
-- =====================================================
