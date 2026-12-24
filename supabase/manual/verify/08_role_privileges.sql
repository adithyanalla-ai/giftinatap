-- READ-ONLY. Table privileges held by the two public-facing roles. Expected: see V8.
-- anon: SELECT on templates, products, pack_members only. authenticated: never INSERT/UPDATE/DELETE on server-only tables.
select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by grantee, table_name
order by grantee, table_name;
