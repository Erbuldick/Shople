-- =====================================================
-- Shople — Миграция 017: жалобы на контент
-- =====================================================
-- Позволяет пользователям пожаловаться на видео.
-- При 3+ жалобах видео автоматически скрывается из ленты
-- (переводится в draft).
-- =====================================================

begin;

create table if not exists public.content_reports (
  id        uuid not null default gen_random_uuid() primary key,
  video_id  uuid not null references public.videos(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  reason    text not null check (char_length(reason) between 10 and 1000),
  created_at timestamptz not null default now(),
  unique (video_id, user_id)
);

create index if not exists idx_reports_video on public.content_reports (video_id);

alter table public.content_reports enable row level security;

drop policy if exists "reports_insert_own" on public.content_reports;
create policy "reports_insert_own"
  on public.content_reports for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "reports_read_moderator" on public.content_reports;
drop policy if exists "reports_read_own" on public.content_reports;
-- Только автор видео и сам пользователь могут видеть жалобы
create policy "reports_read_own"
  on public.content_reports for select
  to authenticated
  using (user_id = auth.uid() or exists (
    select 1 from public.videos v where v.id = video_id and v.creator_id = auth.uid()
  ));

grant select, insert on public.content_reports to authenticated;

-- Функция: проверяет порог жалоб и скрывает видео
create or replace function public.handle_report_threshold()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  report_count int;
begin
  select count(*) into report_count
    from public.content_reports
   where video_id = new.video_id;

  if report_count >= 3 then
    update public.videos
       set status = 'draft',
           rejection_reason = 'Скрыто по жалобам пользователей',
           updated_at = now()
     where id = new.video_id
       and status = 'published';
  end if;

  return new;
end;
$$;

drop trigger if exists on_report_insert on public.content_reports;
create trigger on_report_insert
  after insert on public.content_reports
  for each row execute function public.handle_report_threshold();

commit;