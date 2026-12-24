-- READ-ONLY. Table-level privileges held by the three API roles (V8). Expected: the matrix in docs/manual-supabase-setup.md.
-- Hosted Supabase gives new tables no privileges; migration 0005 grants exactly these.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
group by grantee, table_name
order by grantee, table_name;
