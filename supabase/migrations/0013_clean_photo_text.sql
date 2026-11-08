-- =====================================================================
-- Pocket Perks — 0013 Clean up photo descriptions and captions
--
-- Some photo descriptions (alt text) and gallery captions were filled with
-- a login email address, most likely by a browser's autofill. The site now
-- refuses such text, and never shows it. This removes what is already
-- saved:
--   media.alt_text            that looks like an email, id or web link -> ''
--   merchant_gallery.caption  that looks like an email, id or web link -> null
--
-- Every value is copied to photo_text_backup_2026_11 first. Nothing else
-- is changed, and no rows are deleted. The site then uses the caption or
-- "<Business> photo <n>" for those pictures.
--
-- Safe to run more than once. Undo: supabase/rollbacks/0013_clean_photo_text_down.sql
-- =====================================================================

create table if not exists public.photo_text_backup_2026_11 (
  source      text not null,   -- 'media' or 'merchant_gallery'
  row_id      uuid not null,
  column_name text not null,   -- 'alt_text' or 'caption'
  old_value   text,
  saved_at    timestamptz not null default now(),
  primary key (source, row_id, column_name)
);

comment on table public.photo_text_backup_2026_11 is
  'Values removed by migration 0013 (email-like photo descriptions and captions). Used by its undo script.';

-- Private: readable by nobody but the database owner and the service role.
alter table public.photo_text_backup_2026_11 enable row level security;
revoke all on public.photo_text_backup_2026_11 from anon, authenticated;
grant all on public.photo_text_backup_2026_11 to service_role;

-- The same test the site uses: an email address, a uuid, or a web link.
create or replace function public.pp_looks_identifying(t text)
returns boolean
language sql
immutable
as $$
  select coalesce(t, '') ~* '[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+'
      or coalesce(t, '') ~* '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
      or coalesce(t, '') ~* '(https?://|www\.)[^[:space:]]+';
$$;
revoke all on function public.pp_looks_identifying(text) from public, anon, authenticated;

insert into public.photo_text_backup_2026_11 (source, row_id, column_name, old_value)
select 'media', id, 'alt_text', alt_text
  from public.media
 where public.pp_looks_identifying(alt_text)
on conflict (source, row_id, column_name) do nothing;

insert into public.photo_text_backup_2026_11 (source, row_id, column_name, old_value)
select 'merchant_gallery', id, 'caption', caption
  from public.merchant_gallery
 where public.pp_looks_identifying(caption)
on conflict (source, row_id, column_name) do nothing;

update public.media
   set alt_text = ''
 where public.pp_looks_identifying(alt_text);

update public.merchant_gallery
   set caption = null
 where public.pp_looks_identifying(caption);

-- What was cleaned (shown in the SQL Editor's results).
select source, column_name, count(*) as cleaned
  from public.photo_text_backup_2026_11
 group by source, column_name;
