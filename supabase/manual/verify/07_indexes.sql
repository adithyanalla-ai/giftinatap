-- READ-ONLY. Expected: V7 count. Lists non-primary-key, non-unique-constraint indexes by table.
select tablename, count(*) as index_count, string_agg(indexname, ', ' order by indexname) as indexes
from pg_indexes
where schemaname = 'public'
group by tablename order by tablename;
