-- READ-ONLY. Approved catalogue. Expected: V11 in docs/manual-supabase-setup.md (12 gifts, 6 packs, 18 pack members, prices in paise).
select kind, id, price_paise, available from public.products order by kind, id;
