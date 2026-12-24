-- READ-ONLY. Expected: 18 rows, every row rls_enabled = true. Any false row is a defect: stop and report it.
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;
