-- READ-ONLY. Expected: see section 3 (V3) in docs/manual-supabase-setup.md. Compare policy_count per table, and confirm the
-- storage.objects policy gift_media_owner_rw exists for role authenticated only.
select schemaname, tablename, count(*) as policy_count, string_agg(policyname || ' [' || cmd || ']', ', ' order by policyname) as policies
from pg_policies
where schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects' and policyname like 'gift_media%')
group by schemaname, tablename
order by schemaname, tablename;
