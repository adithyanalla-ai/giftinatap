-- READ-ONLY. Our functions only (extension functions are excluded).
-- Expected: 12 rows. search_path_pinned = true on every row. Only has_role is executable by authenticated;
-- the six server-only functions are executable by service_role only; the trigger functions by nobody.
select p.proname as function_name,
       p.prosecdef as security_definer,
       exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%') as search_path_pinned,
       has_function_privilege('anon', p.oid, 'execute') as anon_can_execute,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated_can_execute,
       has_function_privilege('service_role', p.oid, 'execute') as service_role_can_execute
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
order by p.proname;
