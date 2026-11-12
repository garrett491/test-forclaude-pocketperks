-- =====================================================================
-- Pocket Perks — 0014 Online-only businesses
--
-- A business with no storefront (it sells only online) is listed in every
-- town, after the local businesses. It still keeps a home town, so nothing
-- about towns changes. Only the admin can turn this on; the business
-- portal cannot change it.
--
-- Adds one column, off for every existing business. No rows are changed
-- or removed. Safe to run more than once.
-- Undo: supabase/rollbacks/0014_online_businesses_down.sql
-- =====================================================================

alter table public.merchants
  add column if not exists is_online boolean not null default false;

comment on column public.merchants.is_online is
  'Online only (no storefront): listed in every town, after local businesses. Set in admin only.';
