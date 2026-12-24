-- READ-ONLY. Counts per constraint type in schema public. Expected: check 36, foreign key 33, primary key 18, unique 15.
select contype as type,
       case contype when 'p' then 'primary key' when 'f' then 'foreign key' when 'u' then 'unique' when 'c' then 'check' when 'x' then 'exclusion' end as kind,
       count(*) as total
from pg_constraint c join pg_namespace n on n.oid = c.connamespace
where n.nspname = 'public' and contype in ('p','f','u','c')
group by contype order by contype;
