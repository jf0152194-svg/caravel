-- Caravel backend: schema v2 (public profiles, follows, trade ideas)
-- Run once in Supabase > SQL Editor > New query > Run. Safe to run again.

-- Public profile: what anyone can see at caravel…/?u=handle
create table if not exists public.profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  handle     text not null unique check (handle ~ '^[a-z0-9_.]{2,20}$'),
  name       text not null default '' check (char_length(name) <= 40),
  bio        text not null default '' check (char_length(bio) <= 200),
  avatar     text check (avatar is null or char_length(avatar) <= 80000),   -- small data: URL
  stats      jsonb not null default '{}'::jsonb check (pg_column_size(stats) < 4000),
  updated_at timestamptz not null default now()
);

-- Who follows whom (the League ranks you against the people you follow)
create table if not exists public.follows (
  follower   uuid not null references auth.users(id) on delete cascade,
  followee   uuid not null references public.profiles(user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index if not exists follows_followee on public.follows(followee);

-- A trade idea: a chart snapshot, a side, levels and a note, shareable by link
create table if not exists public.ideas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(user_id) on delete cascade,
  sym        text not null check (sym ~ '^[A-Z0-9]{2,20}$'),
  perp       boolean not null default false,
  side       text not null default 'none' check (side in ('long', 'short', 'none')),
  range      text not null default '1D' check (char_length(range) <= 8),
  entry      double precision,
  tp         double precision,
  sl         double precision,
  note       text not null default '' check (char_length(note) <= 600),
  points     jsonb not null default '[]'::jsonb check (pg_column_size(points) < 30000),
  created_at timestamptz not null default now()
);
create index if not exists ideas_user_time on public.ideas(user_id, created_at desc);
create index if not exists ideas_time on public.ideas(created_at desc);

alter table public.profiles enable row level security;
alter table public.follows  enable row level security;
alter table public.ideas    enable row level security;

-- Everyone (even signed-out visitors) can read; only the owner can write.
drop policy if exists "profiles: read" on public.profiles;
drop policy if exists "profiles: insert own" on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;
drop policy if exists "profiles: delete own" on public.profiles;
create policy "profiles: read"       on public.profiles for select to anon, authenticated using (true);
create policy "profiles: insert own" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "profiles: update own" on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "profiles: delete own" on public.profiles for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "follows: read" on public.follows;
drop policy if exists "follows: insert own" on public.follows;
drop policy if exists "follows: delete own" on public.follows;
create policy "follows: read"       on public.follows for select to anon, authenticated using (true);
create policy "follows: insert own" on public.follows for insert to authenticated with check ((select auth.uid()) = follower);
create policy "follows: delete own" on public.follows for delete to authenticated using ((select auth.uid()) = follower);

drop policy if exists "ideas: read" on public.ideas;
drop policy if exists "ideas: insert own" on public.ideas;
drop policy if exists "ideas: delete own" on public.ideas;
create policy "ideas: read"       on public.ideas for select to anon, authenticated using (true);
create policy "ideas: insert own" on public.ideas for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "ideas: delete own" on public.ideas for delete to authenticated using ((select auth.uid()) = user_id);

grant select on public.profiles, public.follows, public.ideas to anon;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, delete on public.follows, public.ideas to authenticated;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();   -- defined in 01_schema.sql
