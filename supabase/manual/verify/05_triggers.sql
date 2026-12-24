-- READ-ONLY. Expected: 7 rows (6 in public plus on_auth_user_created on auth.users). See V5.
select event_object_schema as schema, event_object_table as table_name, trigger_name,
       string_agg(distinct event_manipulation, ',' order by event_manipulation) as events, action_timing
from information_schema.triggers
where (event_object_schema = 'public') or (event_object_schema = 'auth' and trigger_name = 'on_auth_user_created')
group by 1, 2, 3, 5
order by 1, 2, 3;
