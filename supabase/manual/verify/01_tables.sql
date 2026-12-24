-- READ-ONLY. Expected: 18 rows, exactly the list in docs/manual-supabase-setup.md (V1).
select table_name from information_schema.tables
where table_schema = 'public' and table_type = 'BASE TABLE'
order by table_name;
