-- =====================================================================
-- One-time: give the two renamed test deals proper web addresses.
-- Run AFTER 0012_deal_slug_history.sql. Changes only these two rows.
--
--   /b/crossroads-pizza/asdfghjkkkkkkkkkkkkkkkkkk   ->  /b/crossroads-pizza/50-party-pack
--   /b/the-ohio-grille/burger-is-8-get-our-burger   ->  /b/the-ohio-grille/burger-bundle-deal
--
-- 0012 records each old address, so the old links redirect (301) to the
-- new ones. If either new address is already used by another deal of the
-- same business, that line fails and changes nothing.
-- =====================================================================

update public.deals d
   set slug = '50-party-pack'
  from public.merchants m
 where m.id = d.merchant_id
   and m.slug = 'crossroads-pizza'
   and d.slug = 'asdfghjkkkkkkkkkkkkkkkkkk';

update public.deals d
   set slug = 'burger-bundle-deal'
  from public.merchants m
 where m.id = d.merchant_id
   and m.slug = 'the-ohio-grille'
   and d.slug = 'burger-is-8-get-our-burger';

-- Check: should list both deals with their new addresses, and the two old
-- addresses in the redirect table.
select m.slug as business, d.slug as address, d.headline
  from public.deals d join public.merchants m on m.id = d.merchant_id
 where d.slug in ('50-party-pack', 'burger-bundle-deal');

select m.slug as business, r.old_slug as old_address, d.slug as now_goes_to
  from public.deal_slug_redirects r
  join public.merchants m on m.id = r.merchant_id
  join public.deals d on d.id = r.deal_id
 where r.old_slug in ('asdfghjkkkkkkkkkkkkkkkkkk', 'burger-is-8-get-our-burger');

-- Undo (only if needed): swap the two addresses back.
--   update public.deals d set slug = 'asdfghjkkkkkkkkkkkkkkkkkk' from public.merchants m
--    where m.id = d.merchant_id and m.slug = 'crossroads-pizza' and d.slug = '50-party-pack';
--   update public.deals d set slug = 'burger-is-8-get-our-burger' from public.merchants m
--    where m.id = d.merchant_id and m.slug = 'the-ohio-grille' and d.slug = 'burger-bundle-deal';
