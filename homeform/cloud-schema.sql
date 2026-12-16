-- Run once in the Supabase SQL Editor before enabling HOMEFORM cloud sync.
create table if not exists public.homeform_user_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  data_key text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, data_key)
);

alter table public.homeform_user_state enable row level security;
grant select, insert, update, delete on public.homeform_user_state to authenticated;

drop policy if exists "Users can read their own HOMEFORM data" on public.homeform_user_state;
create policy "Users can read their own HOMEFORM data"
  on public.homeform_user_state for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can insert their own HOMEFORM data" on public.homeform_user_state;
create policy "Users can insert their own HOMEFORM data"
  on public.homeform_user_state for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own HOMEFORM data" on public.homeform_user_state;
create policy "Users can update their own HOMEFORM data"
  on public.homeform_user_state for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own HOMEFORM data" on public.homeform_user_state;
create policy "Users can delete their own HOMEFORM data"
  on public.homeform_user_state for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Enable Postgres Changes so other signed-in devices receive updates.
do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'homeform_user_state'
  ) then
    alter publication supabase_realtime add table public.homeform_user_state;
  end if;
end $$;
