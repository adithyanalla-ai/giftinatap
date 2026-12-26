-- READ-ONLY. Run AFTER migration 0007 (V5.4). Four result sets; compare each with docs/v5.4-integration.md section 3.

-- (a) The private bucket. Expect exactly one row: public = false, file_size_limit = 26214400 (25 MiB), 13 allowed types.
select id, public, file_size_limit, coalesce(array_length(allowed_mime_types, 1), 0) as allowed_types from storage.buckets where id = 'media-library';

-- (b) The six new tables, row-level security on, and who may do what at TABLE level (S=select I=insert U=update D=delete).
-- Expect: anon '' everywhere; authenticated 'S' on media_assets, gift_assets, gift_version_assets and '' on the other three (customers insert
-- and rename media_assets through COLUMN grants, shown in (c)); service_role as listed in the guide.
select c.relname as table_name, c.relrowsecurity as rls_on,
  concat(case when has_table_privilege('anon', c.oid, 'select') then 'S' else '' end, case when has_table_privilege('anon', c.oid, 'insert') then 'I' else '' end,
         case when has_table_privilege('anon', c.oid, 'update') then 'U' else '' end, case when has_table_privilege('anon', c.oid, 'delete') then 'D' else '' end) as anon,
  concat(case when has_table_privilege('authenticated', c.oid, 'select') then 'S' else '' end, case when has_table_privilege('authenticated', c.oid, 'insert') then 'I' else '' end,
         case when has_table_privilege('authenticated', c.oid, 'update') then 'U' else '' end, case when has_table_privilege('authenticated', c.oid, 'delete') then 'D' else '' end) as authenticated,
  concat(case when has_table_privilege('service_role', c.oid, 'select') then 'S' else '' end, case when has_table_privilege('service_role', c.oid, 'insert') then 'I' else '' end,
         case when has_table_privilege('service_role', c.oid, 'update') then 'U' else '' end, case when has_table_privilege('service_role', c.oid, 'delete') then 'D' else '' end) as service_role
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  and c.relname in ('media_settings', 'account_quotas', 'media_assets', 'media_deletions', 'gift_assets', 'gift_version_assets')
order by c.relname;

-- (c) Column-level privileges customers hold on media_assets. Expect INSERT on 11 columns (id, owner_id, kind, source, name, mime, bytes,
-- storage_path, duration_seconds, width, height) and UPDATE on name only. Never status, never bytes after insert.
select privilege_type, string_agg(column_name, ', ' order by column_name) as columns
from information_schema.column_privileges
where table_schema = 'public' and table_name = 'media_assets' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE')
group by privilege_type order by privilege_type;

-- (d) Policies on the new tables and on the library bucket. Expect 5 table policies and 3 storage policies (read, insert, delete; no update).
select schemaname, tablename, policyname, cmd from pg_policies
where (schemaname = 'public' and tablename in ('media_assets', 'gift_assets', 'gift_version_assets'))
   or (schemaname = 'storage' and tablename = 'objects' and policyname like 'media_library_%')
order by schemaname, tablename, policyname;
