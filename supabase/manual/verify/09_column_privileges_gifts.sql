-- READ-ONLY. Column-level write privileges of customers (V9): gifts and profiles.
select table_name, privilege_type, string_agg(column_name, ', ' order by column_name) as columns
from information_schema.column_privileges
where table_schema = 'public' and grantee = 'authenticated' and table_name in ('gifts', 'profiles') and privilege_type in ('INSERT', 'UPDATE')
group by table_name, privilege_type
order by table_name, privilege_type;
