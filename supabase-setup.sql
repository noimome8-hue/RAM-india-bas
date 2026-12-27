-- INDIAN OFFICIAL RAM : database, storage buckets and access policies.
-- Run once in Supabase Dashboard -> SQL Editor. Safe to run again.

create table if not exists public.media (
  id               uuid primary key,
  type             text not null check (type in ('photo','video','link','apk')),
  file_name        text not null check (char_length(file_name) between 1 and 300),
  storage_path     text unique,
  file_size        bigint check (file_size is null or file_size > 0),
  mime_type        text,
  link_url         text check (link_url is null or link_url ~* '^https?://'),
  link_title       text,
  link_description text,
  link_image       text,
  status           text not null default 'pending' check (status in ('pending','published','hidden')),
  created_at       timestamptz not null default now(),
  published_at     timestamptz,
  constraint media_shape check (
    (type = 'link' and link_url is not null and storage_path is null) or
    (type <> 'link' and storage_path is not null and file_size is not null and mime_type is not null)
  ),
  constraint media_published_has_time check (status <> 'published' or published_at is not null)
);

create index if not exists media_feed_idx on public.media (published_at desc, id desc) where status = 'published';
create index if not exists media_pending_idx on public.media (created_at) where status = 'pending';

create table if not exists public.rate_limits (
  key          text primary key,
  hits         integer not null,
  window_start timestamptz not null
);

-- RLS on with NO policies: the browser (anon / authenticated) can never read or write.
-- Only the server, using the service-role key, can.
alter table public.media enable row level security;
alter table public.rate_limits enable row level security;
revoke all on public.media, public.rate_limits from anon, authenticated;
grant all on public.media, public.rate_limits to service_role;

-- Newest first, keyset pagination.
create or replace function public.media_feed(p_before timestamptz default null, p_before_id uuid default null, p_limit integer default 13)
returns setof public.media language sql stable set search_path = public as $$
  select * from public.media
  where status = 'published'
    and (p_before is null or (published_at, id) < (p_before, p_before_id))
  order by published_at desc, id desc
  limit least(greatest(p_limit, 1), 50);
$$;

create or replace function public.media_get(p_id uuid)
returns setof public.media language sql stable set search_path = public as $$
  select * from public.media where id = p_id;
$$;

-- Same id twice returns the existing row, so a retry can never create a duplicate post.
create or replace function public.media_create_pending(p_id uuid, p_type text, p_file_name text, p_storage_path text, p_file_size bigint, p_mime_type text)
returns setof public.media language plpgsql set search_path = public as $$
begin
  insert into public.media (id, type, file_name, storage_path, file_size, mime_type)
  values (p_id, p_type, p_file_name, p_storage_path, p_file_size, p_mime_type)
  on conflict (id) do nothing;
  return query select * from public.media where id = p_id;
end $$;

create or replace function public.media_publish(p_id uuid)
returns setof public.media language plpgsql set search_path = public as $$
begin
  update public.media set status = 'published', published_at = clock_timestamp()
  where id = p_id and status = 'pending';
  return query select * from public.media where id = p_id;
end $$;

create or replace function public.media_publish_link(p_id uuid, p_url text, p_name text, p_title text, p_description text, p_image text)
returns setof public.media language plpgsql set search_path = public as $$
begin
  insert into public.media (id, type, file_name, link_url, link_title, link_description, link_image, status, published_at)
  values (p_id, 'link', p_name, p_url, p_title, p_description, p_image, 'published', clock_timestamp())
  on conflict (id) do nothing;
  return query select * from public.media where id = p_id;
end $$;

create or replace function public.media_delete_pending(p_id uuid)
returns void language sql set search_path = public as $$
  delete from public.media where id = p_id and status = 'pending';
$$;

-- Unfinished uploads older than 26 hours (resumable URLs live for 24 hours).
create or replace function public.media_stale_pending()
returns setof public.media language sql stable set search_path = public as $$
  select * from public.media where status = 'pending' and created_at < now() - interval '26 hours' limit 10;
$$;

-- Atomic fixed-window rate limiter that works across all serverless instances.
create or replace function public.rate_limit_take(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql set search_path = public as $$
declare v_hits integer;
begin
  insert into public.rate_limits as r (key, hits, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else least(r.hits + 1, 1000000) end,
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_limit;
end $$;

create or replace function public.rate_limit_refund(p_key text)
returns void language sql set search_path = public as $$
  update public.rate_limits set hits = greatest(hits - 1, 0) where key = p_key;
$$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'media\_%' or p.proname like 'rate\_limit\_%')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- Private buckets. Files are reachable only through short-lived signed URLs made by the server.
-- 52428800 bytes = 50 MB (the Supabase Free plan maximum).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('media-photos', 'media-photos', false, 52428800, array['image/jpeg','image/png','image/webp']),
  ('media-videos', 'media-videos', false, 52428800, array['video/mp4','video/webm']),
  ('media-apks',   'media-apks',   false, 52428800, array['application/vnd.android.package-archive'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Extra guard on top of RLS. If a project does not allow this, the buckets are still private.
do $$
begin
-- Explicitly block direct browser access to these buckets, even if a broad policy is added later.
  drop policy if exists "ram media: no direct client access" on storage.objects;
  create policy "ram media: no direct client access" on storage.objects
    as restrictive for all to anon, authenticated
    using (bucket_id not in ('media-photos','media-videos','media-apks'))
    with check (bucket_id not in ('media-photos','media-videos','media-apks'));
exception when others then
  raise notice 'Extra storage policy skipped: %', sqlerrm;
end $$;

select 'Setup complete' as result, count(*) as buckets from storage.buckets where id in ('media-photos','media-videos','media-apks');
