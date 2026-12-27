-- Спека 0035: журнал попыток входа для раздела «Безопасность».
--
-- Таблица write-only: прямых политик INSERT нет. Запись идёт только через
-- SECURITY DEFINER функцию, которая берёт user_id из auth.uid(), а не из
-- аргументов — иначе клиент мог бы писать события от чужого имени.
-- Чтение — только свои строки по RLS.
--
-- Email в открытом виде не храним: только sha256(lower(email)). Этого
-- достаточно для подсчёта лимитов и поиска повторов, но не для утечки базы.

begin;

create table if not exists public.auth_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  email_hash text,
  event_type text not null check (event_type in ('login','register','reset','logout')),
  success boolean not null,
  reason text,
  ip inet,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists idx_auth_events_user
  on public.auth_events (user_id, created_at desc);

create index if not exists idx_auth_events_email
  on public.auth_events (email_hash, created_at desc);

create index if not exists idx_auth_events_ip
  on public.auth_events (ip, created_at desc);

alter table public.auth_events enable row level security;

-- Автор видит только свою историю входов
drop policy if exists "auth_events_select_own" on public.auth_events;
create policy "auth_events_select_own"
  on public.auth_events for select
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.log_auth_event(
  p_event_type text,
  p_success boolean,
  p_email_hash text default null,
  p_reason text default null,
  p_ip text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if p_event_type not in ('login','register','reset','logout') then
    raise exception 'unknown auth event type: %', p_event_type;
  end if;

  insert into public.auth_events (user_id, email_hash, event_type, success, reason, ip, user_agent)
  values (
    auth.uid(),
    nullif(left(coalesce(p_email_hash, ''), 128), ''),
    p_event_type,
    coalesce(p_success, false),
    nullif(left(coalesce(p_reason, ''), 120), ''),
    -- Мусор в IP не должен ронять запись всего события
    case
      when p_ip ~ '^[0-9.]{7,15}$' or p_ip ~ '^[0-9a-fA-F:]{3,45}$' then p_ip::inet
      else null
    end,
    nullif(left(coalesce(p_user_agent, ''), 300), '')
  );
end;
$$;

revoke all on function public.log_auth_event(text, boolean, text, text, text, text) from public;
grant execute on function public.log_auth_event(text, boolean, text, text, text, text)
  to anon, authenticated;

commit;
