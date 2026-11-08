-- Undo 0012. Old deal addresses stop redirecting afterwards: anyone using
-- one gets "not found". Deals themselves are not touched.
drop trigger if exists deals_remember_slug on public.deals;
drop function if exists public.remember_deal_slug();
drop table if exists public.deal_slug_redirects;
