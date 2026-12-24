-- GiftInATap live isolation and security test.  Run in the Supabase SQL Editor of the GiftInATap project ONLY.
--
-- SAFE BY DESIGN: everything below happens inside ONE transaction that always ends with a deliberate error, so Postgres
-- rolls back every synthetic user, gift, order and entitlement. Nothing persists; no cleanup is required.
-- The editor will show a red "ISOLATION REPORT" error. That is the expected, correct outcome: read the report text.
-- Success = "FAILED: 0". A report that stops early with a different error means the test itself could not run: do not trust it.
--
-- It uses synthetic accounts (example.invalid addresses), never real customers, and sends nothing anywhere.

create or replace function pg_temp.run(p_sql text, p_uid uuid, p_role text) returns text language plpgsql as $f$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', p_role)::text, true);
  execute format('set local role %I', p_role);
  begin
    execute 'select count(*) from (' || p_sql || ') s' into n;
    execute 'reset role';
    return 'rows:' || n;
  exception when others then
    execute 'reset role';
    return 'err:' || sqlerrm;
  end;
end $f$;

create or replace function pg_temp.dml(p_sql text, p_uid uuid, p_role text) returns text language plpgsql as $f$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', p_role)::text, true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql;
    get diagnostics n = row_count;
    execute 'reset role';
    return 'rows:' || n;
  exception when others then
    execute 'reset role';
    return 'err:' || sqlerrm;
  end;
end $f$;

create temp table _r (n serial, name text, passed boolean, detail text);
create or replace function pg_temp.chk(p_name text, p_pass boolean, p_detail text default '') returns void language sql as
  $f$ insert into _r (name, passed, detail) values (p_name, coalesce(p_pass, false), p_detail) $f$;

do $test$
declare
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); adm uuid := gen_random_uuid();
  ga uuid; gb uuid; ord uuid; item uuid; ent uuid; ent_b uuid; vid uuid; r text; k int; n_pass int; n_fail int; report text;
begin
  -- ---------- synthetic data (as the table owner) ----------
  insert into auth.users (id, email) values (a, 'iso-a@example.invalid'), (b, 'iso-b@example.invalid'), (adm, 'iso-admin@example.invalid');
  insert into public.user_roles (user_id, role) values (adm, 'admin');
  perform pg_temp.chk('signup trigger created a profile and customer role for each synthetic user',
    (select count(*) from public.profiles where id in (a, b, adm)) = 3 and (select count(*) from public.user_roles where role = 'customer' and user_id in (a, b, adm)) = 3);

  insert into public.gifts (owner_id, template_id, name, content) values (a, 'little-memories', 'A draft', '{"k":1}') returning id into ga;
  insert into public.gifts (owner_id, template_id, name, content) values (b, 'little-memories', 'B draft', '{"k":1}') returning id into gb;
  insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values (ga, a, 'p1', a || '/' || ga || '/p1.webp', 1000, 'image/webp');
  insert into storage.objects (bucket_id, name, owner) values ('gift-media', a || '/' || ga || '/p1.webp', a);
  insert into public.pack_workspaces (owner_id, pack_id, name) values (a, 'wedding-story-pack', 'A pack');
  insert into public.orders (gift_id, owner_id, amount_paise, idempotency_key, payment_status) values (ga, a, 0, 'iso-test-order-' || a, 'pending') returning id into ord;

  -- ---------- 1. customer B versus customer A ----------
  r := pg_temp.run('select 1 from public.profiles where id = ''' || a || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot read A''s account profile', r = 'rows:0', r);
  r := pg_temp.run('select 1 from public.gifts where id = ''' || ga || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot read A''s drafts', r = 'rows:0', r);
  r := pg_temp.dml('update public.gifts set name = ''hacked'' where id = ''' || ga || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot modify A''s drafts', (r = 'rows:0' or r like 'err:%') and (select name from public.gifts where id = ga) = 'A draft', r);
  r := pg_temp.dml('delete from public.gifts where id = ''' || ga || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot delete A''s drafts', (r = 'rows:0' or r like 'err:%') and exists (select 1 from public.gifts where id = ga), r);
  r := pg_temp.run('select 1 from public.gift_media where gift_id = ''' || ga || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot read A''s photo records', r = 'rows:0', r);
  r := pg_temp.run('select 1 from storage.objects where bucket_id = ''gift-media'' and name like ''' || a || '/%''', b, 'authenticated');
  perform pg_temp.chk('B cannot read A''s private photographs (storage)', r = 'rows:0', r);
  r := pg_temp.dml('insert into storage.objects (bucket_id, name, owner) values (''gift-media'', ''' || a || '/' || ga || '/evil.webp'', ''' || b || ''')', b, 'authenticated');
  perform pg_temp.chk('B cannot upload into A''s storage folder', r like 'err:%', r);
  r := pg_temp.dml('insert into storage.objects (bucket_id, name, owner) values (''gift-media'', ''' || b || '/' || gb || '/ok.webp'', ''' || b || ''')', b, 'authenticated');
  perform pg_temp.chk('B can upload into B''s own storage folder', r = 'rows:1', r);
  r := pg_temp.dml('insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values (''' || gb || ''', ''' || b || ''', ''x'', ''' || a || '/' || ga || '/p1.webp'', 1000, ''image/webp'')', b, 'authenticated');
  perform pg_temp.chk('B cannot point a media record at A''s photograph path', r like 'err:%', r);
  r := pg_temp.dml('insert into public.gift_media (gift_id, owner_id, slot_id, storage_path, bytes, mime) values (''' || ga || ''', ''' || b || ''', ''x'', ''' || b || '/' || ga || '/x.webp'', 1000, ''image/webp'')', b, 'authenticated');
  perform pg_temp.chk('B cannot attach media to A''s gift', r like 'err:%', r);
  r := pg_temp.run('select 1 from public.pack_workspaces', b, 'authenticated');
  perform pg_temp.chk('B cannot see A''s gift pack workspaces', r = 'rows:0', r);
  r := pg_temp.run('select 1 from public.orders', b, 'authenticated');
  perform pg_temp.chk('B cannot see A''s orders', r = 'rows:0', r);

  -- ---------- 2. self-service privilege escalation ----------
  r := pg_temp.dml('update public.gifts set status = ''published'' where id = ''' || gb || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot publish their own gift by editing status', r like 'err:%' or r = 'rows:0', r);
  r := pg_temp.dml('update public.gifts set slug = ''selfpublish01'' where id = ''' || gb || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot write a publish slug', r like 'err:%', r);
  r := pg_temp.run('select public.publish_gift_with_entitlement(''' || ga || ''', gen_random_uuid(), ''abcdefgh1234'')', b, 'authenticated');
  perform pg_temp.chk('B cannot call the publish function', r like 'err:%permission denied%', r);
  r := pg_temp.run('select public.create_entitlements_for_order(''' || ord || ''')', b, 'authenticated');
  perform pg_temp.chk('B cannot call the entitlement-creation function', r like 'err:%permission denied%', r);
  r := pg_temp.dml('insert into public.entitlements (owner_id, order_id, order_item_id, template_id, slot) values (''' || b || ''', ''' || ord || ''', gen_random_uuid(), ''little-memories'', 1)', b, 'authenticated');
  perform pg_temp.chk('B cannot grant themselves a paid entitlement', r like 'err:%', r);
  r := pg_temp.dml('insert into public.orders (owner_id, amount_paise, idempotency_key, payment_status) values (''' || b || ''', 0, ''forged-paid'', ''paid'')', b, 'authenticated');
  perform pg_temp.chk('B cannot create an order or falsify payment status', r like 'err:%', r);
  r := pg_temp.dml('update public.orders set payment_status = ''paid'' where id = ''' || ord || '''', a, 'authenticated');
  perform pg_temp.chk('even the order''s owner cannot mark their own order paid', r like 'err:%' or r = 'rows:0', r);
  perform pg_temp.chk('the order is still pending', (select payment_status from public.orders where id = ord) = 'pending');
  r := pg_temp.dml('insert into public.user_roles (user_id, role) values (''' || b || ''', ''admin'')', b, 'authenticated');
  perform pg_temp.chk('B cannot grant themselves the admin role', r like 'err:%', r);
  perform pg_temp.chk('B is not an admin', (select count(*) from public.user_roles where user_id = b and role = 'admin') = 0);
  r := pg_temp.dml('update public.products set price_paise = 14900 where id = ''wedding-story-pack''', b, 'authenticated');
  perform pg_temp.chk('B cannot change approved catalogue prices', (r like 'err:%' or r = 'rows:0') and (select price_paise from public.products where id = 'wedding-story-pack') = 59900, r);
  r := pg_temp.dml('update public.templates set price_paise = 14900 where id = ''sacred-beginnings''', b, 'authenticated');
  perform pg_temp.chk('B cannot change a template price', (r like 'err:%' or r = 'rows:0') and (select price_paise from public.templates where id = 'sacred-beginnings') = 34900, r);

  -- ---------- 3. administrator-only data ----------
  r := pg_temp.run('select 1 from public.audit_logs', b, 'authenticated');
  perform pg_temp.chk('B cannot read audit logs', r = 'rows:0', r);
  r := pg_temp.run('select 1 from public.enquiries', b, 'authenticated');
  perform pg_temp.chk('B cannot read enquiries', r = 'rows:0', r);
  r := pg_temp.run('select 1 from public.notification_outbox', b, 'authenticated');
  perform pg_temp.chk('B cannot read the notification outbox', r = 'rows:0', r);
  r := pg_temp.run('select 1 from public.user_roles where user_id <> ''' || b || '''', b, 'authenticated');
  perform pg_temp.chk('B cannot read other users'' roles', r = 'rows:0', r);
  r := pg_temp.run('select * from public.claim_due_notifications(5, ''x'')', b, 'authenticated');
  perform pg_temp.chk('B cannot run the notification worker functions', r like 'err:%permission denied%', r);
  r := pg_temp.run('select 1 from public.gifts', adm, 'authenticated');
  perform pg_temp.chk('an administrator can read all gifts (support view)', r = 'rows:2', r);
  r := pg_temp.run('select 1 from public.profiles', adm, 'authenticated');
  perform pg_temp.chk('an administrator can read all profiles', r = 'rows:3', r);

  -- ---------- 4. anonymous visitors ----------
  r := pg_temp.run('select 1 from public.templates', null, 'anon');
  perform pg_temp.chk('anonymous visitors can read the 12 templates', r = 'rows:12', r);
  r := pg_temp.run('select 1 from public.products', null, 'anon');
  perform pg_temp.chk('anonymous visitors can read the 18 approved products', r = 'rows:18', r);
  r := pg_temp.run('select 1 from public.gifts', null, 'anon');
  perform pg_temp.chk('anonymous visitors cannot read gifts', r like 'err:%permission denied%', r);
  r := pg_temp.run('select 1 from public.gift_versions', null, 'anon');
  perform pg_temp.chk('anonymous visitors cannot read published snapshots directly', r like 'err:%permission denied%', r);
  r := pg_temp.run('select 1 from storage.objects where bucket_id = ''gift-media''', null, 'anon');
  perform pg_temp.chk('anonymous visitors cannot read private storage', r = 'rows:0' or r like 'err:%', r);
  perform pg_temp.chk('the gift-media bucket is private', (select public from storage.buckets where id = 'gift-media') = false);

  -- ---------- 5. the owner can do their own work ----------
  r := pg_temp.dml('update public.gifts set name = ''A renamed'', content = ''{"k":2}'' where id = ''' || ga || '''', a, 'authenticated');
  perform pg_temp.chk('A can rename and edit their own draft', r = 'rows:1', r);
  r := pg_temp.dml('update public.gifts set status = ''archived'' where id = ''' || ga || '''', a, 'authenticated');
  perform pg_temp.chk('A can archive a draft', r = 'rows:1', r);
  r := pg_temp.dml('update public.gifts set status = ''draft'' where id = ''' || ga || '''', a, 'authenticated');
  perform pg_temp.chk('A can restore an archived draft', r = 'rows:1', r);
  r := pg_temp.dml('insert into public.gifts (owner_id, template_id, name, content, client_draft_id) values (''' || a || ''', ''royal-vows'', ''Imported'', ''{}'', ''local-draft-0001'')', a, 'authenticated');
  perform pg_temp.chk('A can import a local draft once', r = 'rows:1', r);
  r := pg_temp.dml('insert into public.gifts (owner_id, template_id, name, content, client_draft_id) values (''' || a || ''', ''royal-vows'', ''Imported again'', ''{}'', ''local-draft-0001'')', a, 'authenticated');
  perform pg_temp.chk('importing the same local draft twice is rejected (no duplicates)', r like 'err:%', r);

  -- ---------- 6. restricted test entitlement and publishing (server path, rolled back) ----------
  update public.orders set payment_status = 'paid', amount_paise = 19900 where id = ord;   -- SYNTHETIC, rolled back: no payment exists
  insert into public.order_items (order_id, product_id, unit_price_paise) values (ord, 'little-memories', 19900) returning id into item;
  r := pg_temp.run('select public.create_entitlements_for_order(''' || ord || ''')', null, 'service_role');
  perform pg_temp.chk('the service role can create entitlements for a paid order', r = 'rows:1', r);
  perform pg_temp.chk('a one-gift order yields exactly one unused entitlement', (select count(*) from public.entitlements where order_id = ord and status = 'unused') = 1);
  perform pg_temp.run('select public.create_entitlements_for_order(''' || ord || ''')', null, 'service_role');
  perform pg_temp.chk('creating entitlements twice is idempotent (still one)', (select count(*) from public.entitlements where order_id = ord) = 1);
  select id into ent from public.entitlements where order_id = ord;

  -- an unpaid order must not yield entitlements
  declare pend uuid; begin
    insert into public.orders (owner_id, amount_paise, idempotency_key, payment_status) values (a, 19900, 'iso-test-pending-' || a, 'pending') returning id into pend;
    r := pg_temp.run('select public.create_entitlements_for_order(''' || pend || ''')', null, 'service_role');
    perform pg_temp.chk('a pending (unpaid) order cannot produce entitlements', r like 'err:%not paid%', r);
  end;

  -- B's own paid order and entitlement (same template) must not be usable on A's gift
  declare ordb uuid; itemb uuid; begin
    insert into public.orders (owner_id, amount_paise, idempotency_key, payment_status) values (b, 19900, 'iso-test-order-b-' || b, 'paid') returning id into ordb;
    insert into public.order_items (order_id, product_id, unit_price_paise) values (ordb, 'little-memories', 19900) returning id into itemb;
    perform public.create_entitlements_for_order(ordb);
    select id into ent_b from public.entitlements where order_id = ordb;
  end;
  r := pg_temp.run('select public.publish_gift_with_entitlement(''' || ga || ''', ''' || ent_b || ''', ''crossuse12345'')', null, 'service_role');
  perform pg_temp.chk('B''s entitlement cannot publish A''s gift', r like 'err:%another customer%', r);
  perform pg_temp.chk('A''s gift is still a draft', (select status from public.gifts where id = ga) = 'draft');

  r := pg_temp.run('select public.publish_gift_with_entitlement(''' || ga || ''', ''' || ent || ''', ''isoTestSlug0001'')', null, 'service_role');
  perform pg_temp.chk('A''s own entitlement publishes A''s gift (server path)', r = 'rows:1', r);
  perform pg_temp.chk('the gift is published with its slug and timestamp', (select status = 'published' and slug = 'isoTestSlug0001' and published_at is not null and published_version_id is not null from public.gifts where id = ga));
  perform pg_temp.chk('the entitlement is consumed and tied to this gift', (select status = 'consumed' and gift_id = ga from public.entitlements where id = ent));
  perform pg_temp.chk('an immutable snapshot (version 1) was written', (select count(*) from public.gift_versions where gift_id = ga and version = 1) = 1);
  perform pg_temp.chk('the publish was audited', (select count(*) from public.audit_logs where entity_id = ga::text and action = 'gift.publish') = 1);

  r := pg_temp.dml('update public.gifts set content = ''{"k":99}'' where id = ''' || ga || '''', a, 'authenticated');
  perform pg_temp.chk('the owner cannot edit a live published gift directly', r = 'rows:0' or r like 'err:%', r);
  perform pg_temp.chk('the recipient snapshot is unchanged', (select content ->> 'k' from public.gift_versions where gift_id = ga and version = 1) = '2');
  r := pg_temp.run('select v.content from public.gifts g join public.gift_versions v on v.id = g.published_version_id where g.slug = ''isoTestSlug0001'' and g.status = ''published''', null, 'service_role');
  perform pg_temp.chk('the server can resolve a recipient link by slug to the snapshot', r = 'rows:1', r);
  r := pg_temp.run('select 1 from public.gifts where slug = ''isoTestSlug0001''', null, 'anon');
  perform pg_temp.chk('an anonymous browser cannot query the database for the slug directly (recipients go through the server)', r like 'err:%permission denied%', r);
  r := pg_temp.run('select 1 from public.gifts where slug = ''isoTestSlug0001''', b, 'authenticated');
  perform pg_temp.chk('another customer cannot see the published row either', r = 'rows:0', r);

  declare ga2 uuid; begin
    insert into public.gifts (owner_id, template_id, name, content) values (a, 'little-memories', 'Second', '{}') returning id into ga2;
    r := pg_temp.run('select public.publish_gift_with_entitlement(''' || ga2 || ''', ''' || ent || ''', ''isoTestSlug0002'')', null, 'service_role');
    perform pg_temp.chk('a consumed entitlement cannot publish a second gift', r like 'err:%not available%', r);
    r := pg_temp.run('select public.publish_gift_with_entitlement(''' || ga || ''', ''' || ent || ''', ''isoTestSlug9999'')', null, 'service_role');
    perform pg_temp.chk('a published gift keeps its original link', r like 'err:%keeps its link%', r);
  end;

  r := pg_temp.run('select public.unpublish_gift(''' || ga || ''', ''' || a || ''')', null, 'service_role');
  perform pg_temp.chk('unpublishing works (server path)', r = 'rows:1' and (select status from public.gifts where id = ga) = 'unpublished', r);
  perform pg_temp.chk('the unpublish was audited', (select count(*) from public.audit_logs where entity_id = ga::text and action = 'gift.unpublish') = 1);
  r := pg_temp.run('select v.content from public.gifts g join public.gift_versions v on v.id = g.published_version_id where g.slug = ''isoTestSlug0001'' and g.status = ''published''', null, 'service_role');
  perform pg_temp.chk('an unpublished link no longer resolves for recipients', r = 'rows:0', r);
  r := pg_temp.run('select public.publish_gift_with_entitlement(''' || ga || ''', ''' || ent || ''', ''isoTestSlug0001'')', null, 'service_role');
  perform pg_temp.chk('re-publishing with the same entitlement and link works (version 2)', r = 'rows:1' and (select count(*) from public.gift_versions where gift_id = ga) = 2, r);

  -- ---------- 7. RSVP / responses (owner-visible only) ----------
  insert into public.responses (gift_id, kind, payload) values (ga, 'rsvp', '{"name":"Synthetic Guest","attending":true,"guests":2}');
  r := pg_temp.run('select 1 from public.responses where gift_id = ''' || ga || '''', a, 'authenticated');
  perform pg_temp.chk('the gift owner can read RSVP responses for their gift', r = 'rows:1', r);
  r := pg_temp.run('select 1 from public.responses where gift_id = ''' || ga || '''', b, 'authenticated');
  perform pg_temp.chk('another customer cannot read RSVP responses', r = 'rows:0', r);
  r := pg_temp.run('select 1 from public.responses', null, 'anon');
  perform pg_temp.chk('anonymous visitors cannot read responses', r like 'err:%permission denied%', r);
  r := pg_temp.dml('insert into public.responses (gift_id, kind, payload) values (''' || ga || ''', ''rsvp'', ''{}'')', null, 'anon');
  perform pg_temp.chk('anonymous visitors cannot write responses directly (they go through a validating server route)', r like 'err:%permission denied%', r);

  -- ---------- 8. notification outbox ----------
  declare enq uuid; ob uuid; begin
    insert into public.enquiries (request_key, type, name, email, source_page, privacy_acknowledged) values ('iso-test-req-' || a, 'contact', 'Synthetic', 'iso@example.invalid', '/contact', true) returning id into enq;
    insert into public.notification_outbox (enquiry_id) values (enq) returning id into ob;
    begin
      insert into public.notification_outbox (enquiry_id) values (enq);
      perform pg_temp.chk('a second outbox row for the same enquiry and provider is rejected (duplicate protection)', false);
    exception when unique_violation then
      perform pg_temp.chk('a second outbox row for the same enquiry and provider is rejected (duplicate protection)', true);
    end;
    begin
      insert into public.enquiries (request_key, type, name, email, source_page, privacy_acknowledged) values ('iso-test-req-' || a, 'contact', 'Synthetic', 'iso@example.invalid', '/contact', true);
      perform pg_temp.chk('a repeated request key is rejected (double-click protection)', false);
    exception when unique_violation then
      perform pg_temp.chk('a repeated request key is rejected (double-click protection)', true);
    end;
    r := pg_temp.run('select * from public.claim_due_notifications(5, ''iso-worker'')', null, 'service_role');
    perform pg_temp.chk('the worker claims the due notification', r = 'rows:1' and (select attempts from public.notification_outbox where id = ob) = 1, r);
    r := pg_temp.run('select * from public.claim_due_notifications(5, ''iso-worker-2'')', null, 'service_role');
    perform pg_temp.chk('a second worker cannot claim a locked row', r = 'rows:0', r);
    perform pg_temp.run('select public.finish_notification(''' || ob || ''', 500, ''synthetic failure'')', null, 'service_role');
    perform pg_temp.chk('a failed delivery is rescheduled with back-off', (select status = 'failed' and next_attempt_at > now() from public.notification_outbox where id = ob));
    update public.notification_outbox set next_attempt_at = now() where id = ob;
    perform pg_temp.run('select * from public.claim_due_notifications(5, ''iso-worker'')', null, 'service_role');
    perform pg_temp.run('select public.finish_notification(''' || ob || ''', 200, null)', null, 'service_role');
    perform pg_temp.chk('a 2xx response marks the notification sent', (select status = 'sent' and delivered_at is not null from public.notification_outbox where id = ob));
    perform pg_temp.run('select public.finish_notification(''' || ob || ''', 500, ''late failure'')', null, 'service_role');
    perform pg_temp.chk('a sent notification can never revert to failed', (select status from public.notification_outbox where id = ob) = 'sent');
  end;

  -- ---------- 8b. restricted test entitlements ----------
  r := pg_temp.run('select public.grant_test_entitlement(''' || b || ''', ''little-memories'', ''' || b || ''', ''trying to self grant'')', b, 'authenticated');
  perform pg_temp.chk('a customer cannot grant themselves a test entitlement', r like 'err:%permission denied%', r);
  r := pg_temp.run('select public.grant_test_entitlement(''' || b || ''', ''little-memories'', ''' || adm || ''', ''isolation test grant'')', null, 'service_role');
  perform pg_temp.chk('the service role can grant a restricted test entitlement', r = 'rows:1', r);
  perform pg_temp.chk('the grant is a waived zero-amount order, never "paid"', exists (select 1 from public.orders where owner_id = b and payment_status::text = 'waived' and amount_paise = 0));
  perform pg_temp.chk('the grant is audited', (select count(*) from public.audit_logs where action = 'entitlement.test_grant') = 1);

  -- ---------- 9. audit log is append-only ----------
  begin
    update public.audit_logs set action = 'tampered' where entity_id = ga::text;
    perform pg_temp.chk('audit entries cannot be edited (even by the table owner)', false);
  exception when others then
    perform pg_temp.chk('audit entries cannot be edited (even by the table owner)', sqlerrm like '%append-only%', sqlerrm);
  end;

  -- ---------- report (the error below rolls everything back) ----------
  select count(*) filter (where passed), count(*) filter (where not passed) into n_pass, n_fail from _r;
  select string_agg(case when passed then 'PASS  ' else 'FAIL  ' end || name || case when not passed and detail <> '' then '   -> ' || detail else '' end, E'\n' order by n) into report from _r;
  raise exception E'ISOLATION REPORT (expected error; all synthetic data rolled back)\nPASSED: %  FAILED: %\n\n%', n_pass, n_fail, report;
end $test$;
