-- =====================================================================
-- Pocket Perks — 0011 Plans & pricing, editable pages
--
-- 1. Coupon and photo limits per plan come from the `plans` setting
--    (Admin → Plans & pricing) instead of being fixed in the database.
--    If the setting is missing or a number is blank, the previous limits
--    apply: Standard 2 coupons / 1 photo, Pro 3 / 3, Premium 3 / 9.
-- 2. The `plans` setting, filled with exactly what the "Advertise" page
--    shows today, so nothing changes until you edit it.
-- 3. Privacy, Terms and Accessibility as editable text (Admin → Pages),
--    filled with today's wording.
--
-- Additive and safe to run more than once: existing edits are kept.
-- Requires 0007 (gallery) and 0009.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Limits read from the setting
-- ---------------------------------------------------------------------

create or replace function public.plan_limit(t public.merchant_tier, kind text, fallback integer)
returns integer
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce((
    select least((tier ->> kind)::integer, 500)
    from public.site_settings s,
         jsonb_array_elements(case when jsonb_typeof(s.value -> 'tiers') = 'array' then s.value -> 'tiers' else '[]'::jsonb end) tier
    where s.key = 'plans'
      and tier ->> 'key' = t::text
      and coalesce(tier ->> kind, '') ~ '^[0-9]{1,3}$'
    limit 1
  ), fallback);
$$;

comment on function public.plan_limit(public.merchant_tier, text, integer) is
  'A plan''s coupon or photo limit from the plans setting (Admin → Plans & pricing), or the fallback when unset.';

create or replace function public.deal_limit_for_tier(t public.merchant_tier)
returns integer
language sql
stable
as $$
  select public.plan_limit(t, 'deal_limit',
    case t when 'standard' then 2 when 'pro' then 3 when 'premium' then 3 end);
$$;

create or replace function public.gallery_limit_for_tier(t public.merchant_tier)
returns integer
language sql
stable
as $$
  select public.plan_limit(t, 'gallery_limit',
    case t when 'standard' then 1 when 'pro' then 3 when 'premium' then 9 end);
$$;

grant execute on function public.plan_limit(public.merchant_tier, text, integer) to anon, authenticated, service_role;
grant execute on function public.deal_limit_for_tier(public.merchant_tier) to authenticated, service_role;
grant execute on function public.gallery_limit_for_tier(public.merchant_tier) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. The plans setting
-- ---------------------------------------------------------------------

insert into public.site_settings (key, value, label, description, is_public, is_system)
select 'plans', $plans${"headline":"Get in front of local customers","intro":"Pocket Perks is where people around here look for a deal. Put your offer on it, and every month we send you a plain report of what actually happened: how many people saw it, how many tapped Call, how many asked for directions.","promo":{"text":"","ends_at":null},"tiers":[{"key":"standard","name":"Standard","price":"$59","per":"per month","highlight":false,"deal_limit":2,"gallery_limit":1,"features":["Business profile page with hours, phone, address and directions","Photo on every deal card","Listed in search and category browsing","Shareable link for each deal"]},{"key":"pro","name":"Pro","price":"$89","per":"per month","highlight":true,"deal_limit":3,"gallery_limit":3,"features":["Everything in Standard","Tagline on your profile and cards","Shown in \"More local businesses\" on other profiles","Included in the weekly email","Social media links on your profile"]},{"key":"premium","name":"Premium","price":"$119","per":"per month","highlight":false,"deal_limit":3,"gallery_limit":9,"features":["Everything in Pro","Featured badge on your business card","A place in the featured carousel on your town’s page","Priority position in browsing","Top placement in the weekly email"]}]}$plans$::jsonb,
  'Plans & pricing', 'Edited on Admin → Plans & pricing. The coupon and photo limits here are enforced.', true, true
where not exists (select 1 from public.site_settings where key = 'plans');

-- ---------------------------------------------------------------------
-- 3. Editable pages
-- ---------------------------------------------------------------------

insert into public.content_blocks (block_key, block_type, title, payload, sort_order, is_active, is_system)
select 'page.privacy', 'rich_text', 'Privacy page',
  jsonb_build_object('body', $privacy$Pocket Perks is a free directory of local deals. You can use all of it without an account and without giving us any personal information. This page lists everything the site does collect.

## If you join the email list
We store your email address, the date, which page you signed up from, and the wording you agreed to when you signed up. We use it only to send local deals. Every email includes a way to unsubscribe, and you can also ask us to remove you (see below).

## If a business sends us an enquiry
The “List your business” form sends us the business name, your name, phone number, email address, town and any message. We use it only to reply.

## If you have a business login
People who manage a listing through the business portal have a login. We store their email address, the name they sign changes with, a scrambled copy of their special word (which nobody, including us, can read back), and a record of every change they send: what it was, when, and whether we approved it. We use this only to run the listing and to know who asked for each change.

## What we count
To show participating businesses whether their listing is working, we count how often their deals are shown and how often people open a deal or tap Call, Directions, a website link, a coupon code or Share. We also count searches, without recording who searched.

We do not store your IP address. To avoid counting the same visit twice, the server turns your connection and browser type into a one-way scrambled code. The recipe changes every day, so the code cannot follow you from one day to the next and cannot be turned back into anything that identifies you. The same kind of scrambled code is stored with email signups and business enquiries so we can stop automated abuse of those forms.

## Cookies
One cookie, named pp_town, remembers which town you chose so we can show you deals from there. It holds only the town’s name, lasts a year, and is not used for advertising or tracking. Administrators and business logins who sign in to manage the site also receive sign-in cookies. We use no advertising or analytics cookies, and no third-party trackers.

## Who else is involved
The site runs on Netlify (hosting) and Supabase (database), which process data on our behalf. Images are served from the site’s database. Business-portal emails (sign-in links and approval notices) are sent through Resend, when that is switched on. When you tap Get directions, Google Maps opens and Google’s own privacy policy applies there. Links to a business’s website or social pages take you to sites we do not control.

We do not sell or rent personal information, and we do not share it for advertising.

## Children
The site is for a general audience and is not directed at children under 13.

## Getting your information removed
Use the unsubscribe link in any email, or write to us and we will remove your address or answer any question about the information we hold.$privacy$, 'updated', '2026-09-15'), 100, true, true
where not exists (select 1 from public.content_blocks where block_key = 'page.privacy');

insert into public.content_blocks (block_key, block_type, title, payload, sort_order, is_active, is_system)
select 'page.terms', 'rich_text', 'Terms of use page',
  jsonb_build_object('body', $terms$Pocket Perks lists deals offered by local businesses. By using the site you agree to these terms. If you do not agree, please do not use it.

## Deals are offered by the businesses
Each deal is set by the business that offers it, which decides its terms, limits and how it is honoured. Pocket Perks publishes deals on the businesses’ behalf and is not the seller. We work to keep listings accurate and remove offers when their end date passes, but a business may change or end an offer at any time. If anything matters to you — price, hours, availability — check with the business before you go.

## Using a deal
Unless a deal says otherwise, show it on your phone at the business. Deals have no cash value, cannot be sold, and are subject to the terms shown with them and any the business applies at the counter.

## Names, logos and pictures
Business names, logos and photos belong to the businesses they identify and are shown with their permission to identify them. Showing them does not mean Pocket Perks owns them or that a business endorses anything beyond its own listing. Pocket Perks is not affiliated with any town or government body whose name appears on the site.

## Fair use of the site
Please do not misuse the site: no automated scraping at a volume that harms it, no attempts to get around its security, and no submitting forms with false or someone else’s information.

## Links to other sites
Links to business websites, social pages and maps take you to sites we do not control.

## No warranty
The site is provided as it is. To the extent the law allows, Pocket Perks is not liable for a business’s refusal or failure to honour a deal, or for losses arising from use of the site.

## Changes
We may update these terms. The date at the top shows when they last changed.$terms$, 'updated', '2026-09-15'), 101, true, true
where not exists (select 1 from public.content_blocks where block_key = 'page.terms');

insert into public.content_blocks (block_key, block_type, title, payload, sort_order, is_active, is_system)
select 'page.accessibility', 'rich_text', 'Accessibility page',
  jsonb_build_object('body', $access$We want everyone to be able to find and use a local deal, including people who use a screen reader, a keyboard, voice control, zoom or larger text. We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.

## What we have done
- Every page works with a keyboard alone, with a visible focus outline and a “Skip to content” link.
- Pages use real headings, lists, buttons and links, so screen readers can navigate them.
- Text and controls meet AA colour-contrast levels, and buttons are large enough to tap.
- The featured slideshow can be paused, moved by hand and swiped, and it stays still for anyone whose device asks for reduced motion.
- Pages stay usable when zoomed to 200% or with larger text, on phones and desktops.
- Forms have labels, and errors are explained in words, not just colour.
- Deal details are written as text, not only inside pictures.

## What we know is not perfect
Logos, photos and flyers are supplied by the businesses. We ask for a text description of each and include the important details of every deal as text, but a picture may occasionally contain wording that is not repeated elsewhere. If you find one, tell us and we will fix it.

## Tell us about a problem
If anything on Pocket Perks is hard to use, please let us know what page and what happened. We will reply and, where we can, provide the information another way while we fix it.$access$, 'updated', '2026-09-15'), 102, true, true
where not exists (select 1 from public.content_blocks where block_key = 'page.accessibility');
