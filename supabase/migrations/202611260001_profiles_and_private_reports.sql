create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text not null default '',
  phone_number text check (phone_number is null or char_length(phone_number) <= 40),
  city text check (city is null or char_length(city) <= 120),
  state text check (state is null or char_length(state) <= 120),
  country text check (country is null or char_length(country) <= 120),
  postal_code text check (postal_code is null or char_length(postal_code) <= 24),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  preferred_language text not null default 'en' check (char_length(preferred_language) <= 16),
  preferred_aqi_standard text not null default 'CPCB' check (preferred_aqi_standard in ('CPCB')),
  preferred_city text check (preferred_city is null or char_length(preferred_city) <= 120),
  preferred_city_country text check (preferred_city_country is null or char_length(preferred_city_country) <= 120),
  preferred_city_latitude double precision check (preferred_city_latitude is null or preferred_city_latitude between -90 and 90),
  preferred_city_longitude double precision check (preferred_city_longitude is null or preferred_city_longitude between -180 and 180),
  preferred_activity text not null default 'Exercise' check (preferred_activity in ('Exercise', 'Commute', 'Outdoor time')),
  preferred_activity_hour smallint not null default 8 check (preferred_activity_hour between 0 and 23),
  sensitivities text[] not null default '{}',
  preferred_theme text not null default 'light' check (preferred_theme in ('light', 'dark')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((preferred_city_latitude is null) = (preferred_city_longitude is null)),
  check (sensitivities <@ array['children', 'older adults', 'sensitive household']::text[])
);

create table if not exists public.pollution_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type text not null check (type in ('Construction dust', 'Vehicle smoke', 'Garbage burning', 'Industrial smoke', 'Other')),
  description text not null check (char_length(description) between 8 and 500),
  location text not null default '' check (char_length(location) <= 120),
  reported_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists pollution_reports_user_created_idx
  on public.pollution_reports (user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  )
  on conflict (id) do update
  set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_aircare on auth.users;
create trigger on_auth_user_created_aircare
after insert or update of email on auth.users
for each row execute function public.handle_new_auth_user();

alter table public.profiles enable row level security;
alter table public.pollution_reports enable row level security;

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
on public.profiles for insert to authenticated
with check ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

drop policy if exists "Users can read their own reports" on public.pollution_reports;
create policy "Users can read their own reports"
on public.pollution_reports for select to authenticated
using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own reports" on public.pollution_reports;
create policy "Users can create their own reports"
on public.pollution_reports for insert to authenticated
with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own reports" on public.pollution_reports;
create policy "Users can delete their own reports"
on public.pollution_reports for delete to authenticated
using ((select auth.uid()) = user_id);

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (
  full_name, phone_number, city, state, country, postal_code, avatar_url,
  preferred_language, preferred_aqi_standard, preferred_city, preferred_city_country,
  preferred_city_latitude, preferred_city_longitude, preferred_activity,
  preferred_activity_hour, sensitivities, preferred_theme, updated_at
) on public.profiles to authenticated;

revoke all on public.pollution_reports from anon, authenticated;
grant select, insert, delete on public.pollution_reports to authenticated;
