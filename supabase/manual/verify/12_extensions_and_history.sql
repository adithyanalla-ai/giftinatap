-- READ-ONLY. Extensions and (if you used the CLI) migration history.
select extname, extnamespace::regnamespace as schema from pg_extension where extname in ('pgcrypto', 'pg_cron', 'pg_net', 'supabase_vault') order by 1;
select version, name from supabase_migrations.schema_migrations order by version;
