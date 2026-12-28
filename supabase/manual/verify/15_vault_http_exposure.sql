-- READ-ONLY. V5.9.2. Run in the Supabase SQL editor of the Tap For Surprise project. Nothing here changes anything.
-- Question: can an anonymous visitor or a signed-in customer reach Vault secrets, or the HTTP request headers that scheduled jobs send?

-- A. Which roles can read the Vault tables/views?   EXPECTED: anon = false, authenticated = false (service_role/postgres may be true)
select 'vault.secrets' as object, has_table_privilege('anon', 'vault.secrets', 'select') as anon, has_table_privilege('authenticated', 'vault.secrets', 'select') as authenticated
union all select 'vault.decrypted_secrets', has_table_privilege('anon', 'vault.decrypted_secrets', 'select'), has_table_privilege('authenticated', 'vault.decrypted_secrets', 'select');

-- B. Which roles can execute Vault functions?      EXPECTED: no row with anon = true or authenticated = true
select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as authenticated
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'vault' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));

-- C. pg_net request log (holds the Authorization header the cron jobs send).   EXPECTED: anon = false, authenticated = false for every row
select c.relname, has_table_privilege('anon', c.oid, 'select') as anon, has_table_privilege('authenticated', c.oid, 'select') as authenticated
from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'net' and c.relkind in ('r', 'v');

-- D. Can customers call net.http_* to make the database send requests?   EXPECTED: no rows
select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as authenticated
from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'net' and p.proname like 'http%' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'));

-- E. Is the cron schema reachable?   EXPECTED: anon = false, authenticated = false (cron.job holds the schedule command text)
select 'cron.job' as object, has_table_privilege('anon', 'cron.job', 'select') as anon, has_table_privilege('authenticated', 'cron.job', 'select') as authenticated;

-- F. Which schemas does the public API (PostgREST) expose?   EXPECTED: public (and graphql_public) only. vault, net, cron, extensions must NOT be listed.
select rolname, rolconfig from pg_roles where rolname = 'authenticator';

-- G. Do any cron job commands contain a literal secret instead of a Vault lookup? (SHOWS COMMAND TEXT: do not paste results anywhere public)
--    EXPECTED: false for every row (the secret is read from vault at run time)
select jobname, command !~* '(bearer\s+[a-z0-9_\-\.]{20,})' as no_literal_secret from cron.job;
-- If A-E show any true for anon/authenticated, tell the assistant the object name; do not revoke extension grants blindly: the cron jobs run as postgres and depend on them.
