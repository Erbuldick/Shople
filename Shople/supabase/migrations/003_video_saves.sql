-- =====================================================
-- Shople — Миграция 003: video_saves
-- =====================================================

begin;

create table if not exists public.video_saves (
  id         uuid primary key default gen_random_uuid(),
  video_id   uuid not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- UNIQUE constraint (idempotent)
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'video_saves_video_id_user_id_key'
      and conrelid = 'public.video_saves'::regclass
  ) then
    alter table public.video_saves
      add constraint video_saves_video_id_user_id_key
      unique (video_id, user_id);
  end if;
end $$;

create index if not exists idx_saves_video on public.video_saves(video_id);
create index if not exists idx_saves_user  on public.video_saves(user_id);

-- RLS
alter table public.video_saves enable row level security;

drop policy if exists "saves_read_public" on public.video_saves;
create policy "saves_read_public"
  on public.video_saves for select
  using (true);

drop policy if exists "saves_insert_own" on public.video_saves;
create policy "saves_insert_own"
  on public.video_saves for insert
  with check (user_id = auth.uid());

drop policy if exists "saves_delete_own" on public.video_saves;
create policy "saves_delete_own"
  on public.video_saves for delete
  using (user_id = auth.uid());

-- Права (повтор для безопасности)
grant select on public.video_saves to anon, authenticated;
grant insert, delete on public.video_saves to authenticated;

commit;