-- READ-ONLY. The same check as the hosted role-privilege diagnostic (V13): has_table_privilege for every public table.
-- Each cell lists the privileges the role holds at TABLE level as letters: S=select I=insert U=update D=delete, '-' = none.
-- (Column-level grants, e.g. gifts INSERT/UPDATE and profiles UPDATE, are shown in V9, not here.)
select c.relname as table_name,
  concat(case when has_table_privilege('anon', c.oid, 'select') then 'S' else '' end, case when has_table_privilege('anon', c.oid, 'insert') then 'I' else '' end,
         case when has_table_privilege('anon', c.oid, 'update') then 'U' else '' end, case when has_table_privilege('anon', c.oid, 'delete') then 'D' else '' end) as anon,
  concat(case when has_table_privilege('authenticated', c.oid, 'select') then 'S' else '' end, case when has_table_privilege('authenticated', c.oid, 'insert') then 'I' else '' end,
         case when has_table_privilege('authenticated', c.oid, 'update') then 'U' else '' end, case when has_table_privilege('authenticated', c.oid, 'delete') then 'D' else '' end) as authenticated,
  concat(case when has_table_privilege('service_role', c.oid, 'select') then 'S' else '' end, case when has_table_privilege('service_role', c.oid, 'insert') then 'I' else '' end,
         case when has_table_privilege('service_role', c.oid, 'update') then 'U' else '' end, case when has_table_privilege('service_role', c.oid, 'delete') then 'D' else '' end) as service_role
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
order by c.relname;
