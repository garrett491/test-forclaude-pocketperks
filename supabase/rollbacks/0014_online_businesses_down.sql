-- Undo 0014. Online-only businesses go back to showing in their home town
-- only. Nothing else is touched.
alter table public.merchants drop column if exists is_online;
