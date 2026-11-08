-- Undo 0013: put back every value it removed, from its backup table.
-- The backup table and helper function are left in place (nothing deleted).
update public.media m
   set alt_text = b.old_value
  from public.photo_text_backup_2026_11 b
 where b.source = 'media' and b.column_name = 'alt_text' and b.row_id = m.id;

update public.merchant_gallery g
   set caption = b.old_value
  from public.photo_text_backup_2026_11 b
 where b.source = 'merchant_gallery' and b.column_name = 'caption' and b.row_id = g.id;
