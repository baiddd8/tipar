-- Tipar — schéma Supabase
-- À coller tel quel dans SQL Editor → New query → Run.
-- Prérequis : Authentication → Sign In / Providers → "Allow anonymous sign-ins" activé.

create extension if not exists pgcrypto with schema extensions;

-- ───────────── Tables ─────────────
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null check (char_length(title) between 1 and 120),
  password_hash text,
  created_at timestamptz not null default now()
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  emoji text not null check (char_length(emoji) between 1 and 16),
  color text not null default '#ff6fae',
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  qty text check (char_length(qty) <= 40),
  group_id uuid references public.groups on delete set null,
  done boolean not null default false,
  price_cents int check (price_cents >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.members (
  event_id uuid not null references public.events on delete cascade,
  user_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

create index if not exists groups_event_idx on public.groups(event_id);
create index if not exists items_event_idx on public.items(event_id);

-- ───────────── Sécurité (RLS) ─────────────
alter table public.events  enable row level security;
alter table public.groups  enable row level security;
alter table public.items   enable row level security;
alter table public.members enable row level security;

-- L'appareil a-t-il rejoint l'événement ?
create or replace function public.is_member(p_event uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where event_id = p_event and user_id = auth.uid());
$$;

drop policy if exists groups_member on public.groups;
create policy groups_member on public.groups for all to authenticated
  using (public.is_member(event_id)) with check (public.is_member(event_id));

drop policy if exists items_member on public.items;
create policy items_member on public.items for all to authenticated
  using (public.is_member(event_id)) with check (public.is_member(event_id));

-- events et members : aucun accès direct, tout passe par les fonctions ci-dessous.
revoke all on public.events, public.members from anon, authenticated;
revoke all on public.groups, public.items from anon;
grant select, insert, update, delete on public.groups, public.items to authenticated;

-- ───────────── Fonctions appelées par la page ─────────────

-- Crée un événement (+ ses groupes) et y inscrit le créateur. Renvoie le slug du lien.
create or replace function public.create_event(p_title text, p_password text default null, p_groups jsonb default '[]')
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_slug text; g jsonb; i int := 0;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  v_slug := rtrim(translate(encode(gen_random_bytes(16), 'base64'), '+/', '-_'), '=');
  insert into events(slug, title, password_hash)
  values (v_slug, p_title,
          case when coalesce(p_password, '') = '' then null else crypt(p_password, gen_salt('bf')) end)
  returning id into v_id;
  insert into members(event_id, user_id) values (v_id, auth.uid());
  for g in select * from jsonb_array_elements(p_groups) loop
    insert into groups(event_id, name, emoji, color, position)
    values (v_id, g->>'name', coalesce(g->>'emoji', '⭐'), coalesce(g->>'color', '#ff6fae'), i);
    i := i + 1;
  end loop;
  return v_slug;
end $$;

-- Dit si un lien existe et s'il demande un mot de passe (null = lien inconnu).
create or replace function public.event_needs_password(p_slug text)
returns boolean language sql stable security definer set search_path = public as $$
  select password_hash is not null from events where slug = p_slug;
$$;

-- Rejoint un événement avec le lien (+ mot de passe si besoin). Renvoie id et titre.
create or replace function public.join_event(p_slug text, p_password text default null)
returns table(id uuid, title text) language plpgsql security definer set search_path = public, extensions as $$
declare e events;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  select * into e from events where slug = p_slug;
  if not found then raise exception 'not_found'; end if;
  if e.password_hash is not null
     and (p_password is null or crypt(p_password, e.password_hash) <> e.password_hash) then
    raise exception 'bad_password';
  end if;
  insert into members(event_id, user_id) values (e.id, auth.uid()) on conflict do nothing;
  return query select e.id, e.title;
end $$;

-- Renommer l'événement (membres seulement).
create or replace function public.rename_event(p_event uuid, p_title text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_member(p_event) then raise exception 'forbidden'; end if;
  update events set title = p_title where id = p_event;
end $$;

revoke execute on function public.is_member(uuid), public.create_event(text, text, jsonb),
  public.event_needs_password(text), public.join_event(text, text), public.rename_event(uuid, text) from public, anon;
grant execute on function public.is_member(uuid), public.create_event(text, text, jsonb),
  public.event_needs_password(text), public.join_event(text, text), public.rename_event(uuid, text) to authenticated;

-- ───────────── Temps réel ─────────────
do $$ begin
  alter publication supabase_realtime add table public.items;
exception when duplicate_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.groups;
exception when duplicate_object then null; end $$;
-- Pour recevoir les suppressions avec event_id (filtre côté client)
alter table public.items  replica identity full;
alter table public.groups replica identity full;
