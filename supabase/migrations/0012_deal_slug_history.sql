-- =====================================================================
-- Pocket Perks — 0012 Deal web addresses that can change safely
--
-- A deal's web address (its slug, the last part of /b/<business>/<deal>)
-- is made from the headline only when the deal is created. Editing the
-- headline never changed it, which is how renamed test deals kept
-- addresses like /asdfghjkkk.... The admin can now change it.
--
-- This remembers every address a deal has had. When an old address is
-- visited, the site sends a permanent (301) redirect to the current one,
-- so shared links and printed QR codes keep working.
--
-- Additive and safe to run more than once. No rows are changed or removed.
-- Undo: supabase/rollbacks/0012_deal_slug_history_down.sql
-- =====================================================================

create table if not exists public.deal_slug_redirects (
  id          uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants (id) on delete cascade,
  old_slug    text not null,
  deal_id     uuid not null references public.deals (id) on delete cascade,
  created_at  timestamptz not null default now(),

  constraint deal_slug_redirects_unique unique (merchant_id, old_slug)
);

comment on table public.deal_slug_redirects is
  'Previous web addresses of deals. /b/<business>/<old_slug> redirects (301) to the deal''s current address.';

alter table public.deal_slug_redirects enable row level security;

-- The public may read the mapping (old address -> deal). Whether the deal
-- itself is visible is still decided by the deals policy, so a redirect to
-- a paused or ended deal still ends in "not found".
revoke all on public.deal_slug_redirects from anon, authenticated;
grant select on public.deal_slug_redirects to anon, authenticated;
grant all on public.deal_slug_redirects to service_role;

drop policy if exists deal_slug_redirects_read on public.deal_slug_redirects;
create policy deal_slug_redirects_read on public.deal_slug_redirects
  for select to anon, authenticated using (true);

-- Writes happen only through this trigger.
create or replace function public.remember_deal_slug()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if old.slug is distinct from new.slug and old.slug is not null and old.slug <> '' then
    insert into public.deal_slug_redirects (merchant_id, old_slug, deal_id)
    values (old.merchant_id, old.slug, new.id)
    on conflict (merchant_id, old_slug)
      do update set deal_id = excluded.deal_id, created_at = now();
  end if;
  return new;
end;
$$;

revoke all on function public.remember_deal_slug() from public, anon, authenticated;

drop trigger if exists deals_remember_slug on public.deals;
create trigger deals_remember_slug
  after update of slug on public.deals
  for each row execute function public.remember_deal_slug();
