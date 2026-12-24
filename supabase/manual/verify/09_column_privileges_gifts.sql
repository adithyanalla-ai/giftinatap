-- READ-ONLY. Column-level write privileges on public.gifts for authenticated customers. Expected: see V9.
-- UPDATE: name, content, expires_at, status ONLY. INSERT: owner_id, template_id, name, content, expires_at, client_draft_id, status, slug.
select privilege_type, string_agg(column_name, ', ' order by column_name) as columns
from information_schema.column_privileges
where table_schema = 'public' and table_name = 'gifts' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE')
group by privilege_type order by privilege_type;
