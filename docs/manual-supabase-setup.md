# GiftInATap — manual Supabase setup (Windows PowerShell + dashboard)

Audience: the owner, running every step by hand, one at a time. Target: the dedicated **Giftinatap** project
(organisation *adithyanalla-ai's Org*, region *West EU (Ireland)*). **Never run anything against Hyd CCS.**

Branch: `feature/giftinatap-v5-cinematic-public-launch` · PR #9 (draft, do not merge without owner approval).
Razorpay is deferred. Nothing here enables payments or unrestricted publishing.

---

## 0. Read this first: what this setup does and does not switch on

**Setting up the database now is safe and useful, but it does not by itself make the website use it.**
The application code currently contains the *contracts* (seams) for Supabase, not the Supabase client implementations:

| Capability | State in the repository today |
|---|---|
| Database schema, security rules, storage bucket, publish/unpublish functions, outbox worker functions | **Written, audited, tested locally (127 database assertions, run under hosted-like restricted default privileges). Ready to apply (this guide).** |
| Sign-up / sign-in / password reset | Pages exist; `src/lib/auth.ts` rejects every call ("Accounts are not enabled yet"). No Supabase client is installed (`@supabase/supabase-js` is not a dependency). |
| Cloud drafts, dashboard, packs workspace | Contracts only (`gifts/repository.ts` returns "unconfigured"). Drafts still live in the browser. |
| Photo upload to Storage | Contract only (`storage/photo-store.ts`). Photos stay on the device. |
| Admin | Denied in production (`server/admin.ts`). No real session check exists yet. |
| Notification outbox worker | Logic and tests exist; `GET /api/cron/outbox` answers `503 not_configured` until a database adapter exists. |
| Enquiries | Delivered straight to Formspree; nothing is stored in Supabase yet. |

Therefore, **do not set any `NEXT_PUBLIC_*_ENABLED` flag to `true` yet.** If you did, the interface would offer features whose
code still rejects the request. The adapters are the next engineering task; they need this database to exist so they can be
tested against it. Sections 1-4 (database, verification, auth settings, storage) and 7 (outbox) can be done today.

How to use this guide: every SQL step is a **separate file** in the repository so you run one thing at a time.

| Folder | Purpose |
|---|---|
| `supabase/migrations/` | The five migrations that change the database |
| `supabase/manual/verify/` | Thirteen **read-only** checks, each with expected results below |
| `supabase/manual/tests/live_isolation_test.sql` | One self-cleaning security test using synthetic users (always rolls back) |

---

## 1. Prerequisites (PowerShell)

```powershell
# Pick any folder you like
cd $HOME\Documents
git clone https://github.com/adithyanalla-ai/giftinatap.git
cd giftinatap
git checkout feature/giftinatap-v5-cinematic-public-launch
git pull
node --version        # 20 or newer is fine
```

Supabase CLI without installing anything globally (always run from the repository folder):

```powershell
npx supabase@latest --version
npx supabase login    # opens the browser; sign in as the owner of adithyanalla-ai's Org
```

### 1.1 Confirm you are looking at the right project

In the Supabase dashboard open the **Giftinatap** project, then *Project Settings → General*. Confirm all three:

- Name: **Giftinatap**
- Region: **West EU (Ireland)**
- Organisation: **adithyanalla-ai's Org**

Copy the **Reference ID** (20 lowercase letters). Hyd CCS has the reference `oqfrclrytvyhytireiry`. The guard below stops you if you paste it by mistake:

```powershell
$ref = Read-Host "Paste the GIFTINATAP project reference ID"
if ($ref -eq "oqfrclrytvyhytireiry") { throw "That is the Hyd CCS project. STOP." }
if ($ref -notmatch '^[a-z]{20}$')    { throw "That does not look like a project reference." }
"OK: $ref"
```

---

## 2. Migrations

### 2.1 The files, order and what each does

Apply **in this order, once each**. Each file is a single transaction: if it errors, nothing from that file is applied.

| # | File (GitHub) | Purpose | SHA-256 |
|---|---|---|---|
| 1 | [`0001_init.sql`](https://github.com/adithyanalla-ai/giftinatap/blob/feature/giftinatap-v5-cinematic-public-launch/supabase/migrations/0001_init.sql) | Profiles, roles, 12 templates, gifts, media, orders, responses, RLS, the private `gift-media` bucket | `CC45DFB985DA60B4DAD5A93BC37F6E5140B8007326FAB96B6079A360A878AD3C` |
| 2 | [`0002_packs_entitlements_enquiries.sql`](https://github.com/adithyanalla-ai/giftinatap/blob/feature/giftinatap-v5-cinematic-public-launch/supabase/migrations/0002_packs_entitlements_enquiries.sql) | Approved prices, 6 gift packs, order items, entitlements, enquiries, notification outbox | `B20DAF9C96C66FB78A7D803581AEA336027DDDF42D9798C606260D60A4651727` |
| 3 | [`0003_snapshots_audit_workspaces.sql`](https://github.com/adithyanalla-ai/giftinatap/blob/feature/giftinatap-v5-cinematic-public-launch/supabase/migrations/0003_snapshots_audit_workspaces.sql) | Signup trigger, column-level grants, published snapshots, audit log, pack workspaces, outbox worker functions | `1970868AEE84A2675565F047CAA897501F0A06B36FF61857E633FB6C38F5FC97` |
| 4 | [`0004_hardening.sql`](https://github.com/adithyanalla-ai/giftinatap/blob/feature/giftinatap-v5-cinematic-public-launch/supabase/migrations/0004_hardening.sql) | Corrections found by the pre-execution audit (section 2.2), plus the audited test-entitlement function | `6A4732446DF6DE94C4CFC56BB86CC26081A2627A43C0C035F082384713585414` |
| 5 | [`0005_explicit_grants.sql`](https://github.com/adithyanalla-ai/giftinatap/blob/feature/giftinatap-v5-cinematic-public-launch/supabase/migrations/0005_explicit_grants.sql) | **Explicit least-privilege table grants** for `anon`, `authenticated` and `service_role` (hosted Supabase grants new tables nothing, so without this file every customer and server query fails with `permission denied`) | `59506D5C54CB24300A9C4A5B7120BC7DECCD3C95A8EC854CE0F30E3F639903F7` |
| 6 | [`0006_integration_hardening.sql`](https://github.com/adithyanalla-ai/giftinatap/blob/feature/giftinatap-v5-cinematic-public-launch/supabase/migrations/0006_integration_hardening.sql) | **Two findings from the hosted verification** (see section 2.2c): slug is no longer an insertable column, and the server credential no longer has any privilege on `payment_events`. Adds the RSVP duplicate-protection column and index | `5BC9902DA0C3A3C08EDC60851144BD2ED26CC5A194D517DA20F51A7E38353C36` |
| 7 | [`0007_media_library.sql`](https://github.com/adithyanalla-ai/giftinatap/blob/feature/giftinatap-v5-cinematic-public-launch/supabase/migrations/0007_media_library.sql) | **V5.4 My Media.** Private `media-library` bucket, media/quota/association tables, deletion queue, limit and ownership triggers, storage policies. Idempotent; does not touch 0001-0006 or the existing `gift-media` bucket. Verify with `supabase/manual/verify/14_media_library.sql`; full steps in `docs/v5.4-integration.md` | `05886A0FE48E9EB53EF3D532476E51916B6A21BA3D6E2DFF3D5D098E0E7E9984` |

> **Already applied 0001-0005 on the hosted project (your case)?** Run **only `0006`, then `0007`** (V5.4; see `docs/v5.4-integration.md` section 2; never re-run 0001-0005). For 0006: (it is safe to re-run), then re-run V8, V9 and V13 and compare with the corrected expected results below, then run the live isolation test again (still 81 checks). Do not re-run 0001-0005.

> **Already applied 0001-0004 on the hosted project?** Then run **only `0005`** (paste it in the SQL Editor, or `npx supabase db push`), followed by the verification files V8, V9 and V13, and then the isolation test. 0005 is safe to re-run. On a project where the earlier four ran, the diagnostic showed every table privilege as `false`; V13 must show the matrix below afterwards.

Check the files on your machine are the audited ones:

```powershell
Get-FileHash .\supabase\migrations\*.sql -Algorithm SHA256 | Select-Object @{n='File';e={Split-Path $_.Path -Leaf}}, Hash
```

The hashes must equal the table above (compare case-insensitively). If they differ, run `git pull` again; do not edit the files.

**Required extensions:** none to enable by hand. `0001` runs `create extension if not exists pgcrypto`; it is not actually needed
(`gen_random_uuid()` is built in) and `0004` moves it to the `extensions` schema. For the outbox scheduler (section 7) you will
separately enable `pg_cron`, `pg_net` and Vault.

### 2.2 Security corrections found by the audit (all in `0004`, nothing applied anywhere before)

| # | Finding in 0001-0003 | Risk | Correction |
|---|---|---|---|
| 1 | `anon` and `authenticated` held every privilege on every table (Supabase's default), protected only by RLS | One future policy mistake would expose a table | `anon`: SELECT on the three catalogue tables only. `authenticated`: no write privileges on server-only tables (orders, entitlements, enquiries, outbox, audit, responses, roles, snapshots) |
| 2 | `gift_media.storage_path` was free text and the server signs URLs from it | A customer could store another customer's file path and receive a signed URL for it | Check constraint: the path must start with `<owner_id>/<gift_id>/` and contain no `..` |
| 3 | Owners could insert a gift with `entitlement_id`, `published_at` or `published_version_id` preset | Pre-claiming another entitlement id; forged timestamps | Column-level INSERT grant limited to content columns |
| 4 | Account deletion failed for any user who had an audit entry (the append-only trigger blocked the foreign-key `SET NULL`) | Customers could never delete their account; test users could not be cleaned up | The trigger now permits exactly the "clear actor" change and nothing else |
| 5 | Admin catalogue policies applied to `anon` too, forcing `has_role()` to run for anonymous visitors | Needless exposure of a SECURITY DEFINER function | Policies restricted `to authenticated`; `has_role` not executable by anon |
| 6 | Three functions had no pinned `search_path`; trigger-only SECURITY DEFINER functions were callable as RPC | Search-path hijack; unintended RPC surface | `search_path` pinned on every function; EXECUTE revoked on trigger functions |
| 7 | Archived gifts could not be restored by their owner | Functional gap | Update policy allows `archived → draft` |
| 8 | A self-referencing sub-select in the update policy made Postgres report "infinite recursion" when policies were rewritten | Fragile policy | Removed (the column-level grant already prevents owners writing `slug`) |
| 9 | Every policy called `auth.uid()` per row | Slow at scale (Supabase performance advisor) | Rewritten as `(select auth.uid())`, re-runnable |
| 10 | Missing indexes on 16 foreign keys | Slow joins / deletes | Indexes added |
| 11 | Storage policy applied to every role | Wider than needed | Scoped `to authenticated` |

Not changed (by design): there is intentionally **no anonymous policy** on gifts. Recipients are served by a server route using
the secret key, from an immutable snapshot, only for `published`, unexpired gifts.

### 2.2b What 0005 does and why (grants audit)

RLS policies only filter rows that a role is *already allowed to touch*; table grants decide whether the role may touch the table at all. The hosted diagnostic proved no grants existed (24 role/table combinations, 4 privileges each, all `false`). 0005 first removes every table and sequence privilege the three API roles hold in schema `public` (so it is idempotent and cannot leave a stray grant), turns off default grants for future tables, then grants only what the application needs:

| Role | Gets | Deliberately does **not** get |
|---|---|---|
| `anon` | SELECT on `templates`, `products`, `pack_members` | Anything on gifts, profiles, orders, responses, media, roles, snapshots, enquiries, audit, outbox, payment events |
| `authenticated` (customer) | SELECT on own-row tables (rows still filtered by RLS); INSERT/UPDATE/DELETE on `gift_media`, `pack_workspaces`, `pack_workspace_gifts`; DELETE on `gifts`; **column-level** INSERT/UPDATE on `gifts` (not `slug`, `entitlement_id`, `published_*`); UPDATE `profiles.display_name` | Any write on orders, order_items, entitlements, responses, gift_versions, user_roles, audit_logs, outbox, enquiries, payment_events (so payment status cannot be falsified and snapshots are immutable to customers) |
| `authenticated` (admin/support) | The same grants; the extra reach comes from the existing `has_role()` policies (read profiles, gifts, orders, entitlements, enquiries, responses, outbox, audit; admin-only catalogue edits) | Nothing beyond the policies. A customer with these grants matches no admin policy and sees/changes nothing extra |
| `service_role` (server, bypasses RLS) | SELECT on tables the server reads (recipient resolution reads `gifts` + `gift_versions` + `gift_media`; support/admin views); INSERT on `responses` (RSVP), `enquiries`, `notification_outbox`, `audit_logs`; EXECUTE on the six server functions | UPDATE/DELETE on gifts, gift_versions, orders, order_items, entitlements, payment_events, user_roles. Publishing, unpublishing, entitlement and outbox state changes happen only inside SECURITY DEFINER functions. **Payment-table writes are intentionally not granted yet**: Razorpay is deferred, and its migration will add exactly the writes it needs |

Not every `false` became `true`: in the final matrix (V13) has far more `-` than letters, and `payment_events`, `pack_workspaces` and `pack_workspace_gifts` are unreachable by the server on purpose.

**Why published snapshots stay immutable:** nobody except the table owner (`postgres`, SQL Editor) holds UPDATE or DELETE on `gift_versions`, and no write policy exists. **Why orders cannot be falsified:** no API role can INSERT or UPDATE `orders`. **Local test:** `npm run test:db` now starts with hosted-style empty privileges, asserts the exact grant matrix, asserts every public table is reachable by some API role (so a future migration that adds a table without grants fails CI), and re-runs the isolation checks.

### 2.2c What 0006 does and why (two findings from the hosted verification)

| Finding | Decision | Change |
|---|---|---|
| (a) `gifts` INSERT column privileges included `slug` | A forged slug was already blocked by the insert policy (`status = 'draft' and slug is null`), but a privilege that should not exist is removed rather than relied on. The slug is created only by `publish_gift_with_entitlement` | `revoke insert on gifts`, then grant INSERT on `owner_id, template_id, name, content, expires_at, client_draft_id, status` only. Update already excluded slug |
| (b) `service_role` could SELECT `payment_events` | **Not needed.** Nothing reads it before Razorpay exists; it is a webhook idempotency log written and read only by the (deferred) payment code. Least privilege says remove it | `revoke all on payment_events from service_role`. The Razorpay migration will grant exactly what it needs |
| RSVP duplicate protection | One reply per guest per invitation, enforced by the database and not only by the API | `responses.dedupe_key` plus a unique index on `(gift_id, kind, dedupe_key)` where the key is not null |

Regression tests: `tests/db/rls.test.mjs` (131 checks, including forged-slug insert and update, duplicate `client_draft_id`, RSVP dedupe, `service_role` denied on `payment_events`) and the 81-check isolation test, both unchanged in intent.

### 2.3 Compatibility with a newly created project

Verified: all five migrations run, in order, with zero errors on a local PostgreSQL 17 (PGlite) with stubs of Supabase's `auth`
and `storage` schemas and roles (`npm run test:db`: 127 assertions; the harness gives new tables NO default privileges, exactly like hosted Supabase). **Not yet verified:** the same run on the live project.
That is what sections 2.4-3 prove. The two places most likely to differ from the local stub, and what to send me if they do:

1. `create trigger ... on auth.users` (in `0003`) requires the `postgres` role to own or have TRIGGER on `auth.users`. This is the standard pattern in Supabase's own starter, so it should work.
2. The live `storage.objects` table has more columns than the stub; the migration only creates a *policy* on it, never inserts.

If any file errors, copy the **exact error text and which file** and stop; do not retry with edits.

### 2.4 Route A (recommended): Supabase CLI, migration history tracked

```powershell
# From the repository folder
npx supabase init          # answer N to the VS Code / IntelliJ prompts; creates supabase\config.toml, leaves migrations alone
npx supabase link --project-ref $ref      # prompts for the database password (Project Settings -> Database; reset it there if unknown)
npx supabase migration list               # Local shows 0001-0005; Remote column is empty on a new project
npx supabase db push --dry-run            # MUST list exactly 0001, 0002, 0003, 0004, 0005 and nothing else (if 0001-0004 are already applied: only 0005)
npx supabase db push                      # confirm with Y
npx supabase migration list               # all five now appear on both sides
```

If `link` asks for a password, type it at the prompt; do not put it in a command line or script. If the CLI complains about
the file names, use Route B (the numeric prefix `0001_` is valid, but I could not test the CLI from here).

### 2.5 Route B: SQL Editor, then reconcile migration history

1. Dashboard → **SQL Editor → New query**.
2. For each file, in order, copy it to the clipboard, paste, **Run**, and wait for "Success":

```powershell
Get-Content -Raw .\supabase\migrations\0001_init.sql | Set-Clipboard
# paste in the editor, Run.  Then repeat for 0002_packs_entitlements_enquiries.sql, 0003_snapshots_audit_workspaces.sql, 0004_hardening.sql
```

3. After the last succeeds, tell the CLI the history so a later `db push` does not try to re-apply them:

```powershell
npx supabase init                          # only if you have not already
npx supabase link --project-ref $ref
npx supabase migration repair --status applied 0001 0002 0003 0004 0005
npx supabase migration list                # all five on both sides
```

Never run a migration file twice in Route B except `0004` (it is written to be re-runnable and a test proves that).

---

## 3. Database verification (read-only, one file at a time)

Run each file from `supabase/manual/verify/` in the SQL Editor **after all five migrations**. They only SELECT. Compare with the
expected results; any difference is a defect: stop and send me the output.

```powershell
Get-Content -Raw .\supabase\manual\verify\01_tables.sql | Set-Clipboard   # then paste, Run. Repeat for 02 ... 13.
```

The expected values below were produced by running these exact files against the migrated local database.
Postgres may order rows identically, but the **set** and **counts** are what matter.

### V1. Tables

File: `supabase/manual/verify/01_tables.sql`. 18 rows. Exactly these tables.

```text
audit_logs
enquiries
entitlements
gift_media
gift_versions
gifts
notification_outbox
order_items
orders
pack_members
pack_workspace_gifts
pack_workspaces
payment_events
products
profiles
responses
templates
user_roles
```

### V2. Row-level security enabled

File: `supabase/manual/verify/02_rls_enabled.sql`. 18 rows, and every row must show `true`.

```text
audit_logs | true
enquiries | true
entitlements | true
gift_media | true
gift_versions | true
gifts | true
notification_outbox | true
order_items | true
orders | true
pack_members | true
pack_workspace_gifts | true
pack_workspaces | true
payment_events | true
products | true
profiles | true
responses | true
templates | true
user_roles | true
```

### V3. Policies

File: `supabase/manual/verify/03_policies.sql`. 18 rows: policy names per table. `gifts` has no policy that allows anonymous reads.

```text
public | audit_logs | 1 | audit_admin_read [SELECT]
public | enquiries | 1 | enquiries_admin_read [SELECT]
public | entitlements | 2 | entitlements_admin_read [SELECT], entitlements_owner_read [SELECT]
public | gift_media | 1 | media_owner [ALL]
public | gift_versions | 2 | gift_versions_admin_read [SELECT], gift_versions_owner_read [SELECT]
public | gifts | 5 | gifts_admin_read [SELECT], gifts_owner_delete [DELETE], gifts_owner_insert [INSERT], gifts_owner_read [SELECT], gifts_owner_update [UPDATE]
public | notification_outbox | 1 | outbox_admin_read [SELECT]
public | order_items | 1 | order_items_owner_read [SELECT]
public | orders | 3 | orders_admin_read [SELECT], orders_owner_read [SELECT], orders_support_read [SELECT]
public | pack_members | 2 | pack_members_admin [ALL], pack_members_read [SELECT]
public | pack_workspace_gifts | 1 | workspace_gifts_owner [ALL]
public | pack_workspaces | 1 | workspaces_owner [ALL]
public | products | 2 | products_admin [ALL], products_read [SELECT]
public | profiles | 2 | profiles_admin_read [SELECT], profiles_self [ALL]
public | responses | 2 | responses_admin_read [SELECT], responses_owner_read [SELECT]
public | templates | 2 | templates_admin [ALL], templates_read [SELECT]
public | user_roles | 2 | roles_admin_read [SELECT], roles_read_self [SELECT]
storage | objects | 1 | gift_media_owner_rw [ALL]
```

### V4. Functions

File: `supabase/manual/verify/04_functions.sql`. 12 rows. Columns: name, security_definer, search_path_pinned, anon, authenticated, service_role (can execute). `search_path_pinned` must be `true` on every row; `anon` must be `false` on every row; only `has_role` is executable by `authenticated`.

```text
assert_pack_valid | false | true | false | false | false
assert_workspace_gift | true | true | false | false | false
audit_immutable | false | true | false | false | false
claim_due_notifications | true | true | false | false | true
create_entitlements_for_order | true | true | false | false | true
finish_notification | true | true | false | false | true
grant_test_entitlement | true | true | false | false | true
handle_new_user | true | true | false | false | false
has_role | true | true | false | true | true
publish_gift_with_entitlement | true | true | false | false | true
touch_updated_at | false | true | false | false | false
unpublish_gift | true | true | false | false | true
```

### V5. Triggers

File: `supabase/manual/verify/05_triggers.sql`. 7 rows: schema, table, trigger, events, timing.

```text
auth | users | on_auth_user_created | INSERT | AFTER
public | audit_logs | audit_no_update | DELETE,UPDATE | BEFORE
public | gifts | gifts_touch | UPDATE | BEFORE
public | orders | orders_touch | UPDATE | BEFORE
public | pack_members | pack_members_valid | DELETE,INSERT,UPDATE | AFTER
public | pack_workspace_gifts | workspace_gift_valid | INSERT,UPDATE | BEFORE
public | pack_workspaces | pack_workspaces_touch | UPDATE | BEFORE
```

### V6. Constraints

File: `supabase/manual/verify/06_constraints.sql`. 4 rows: type, kind, count (constraints in schema `public`).

```text
c | check | 36
f | foreign key | 33
p | primary key | 18
u | unique | 15
```

### V7. Indexes

File: `supabase/manual/verify/07_indexes.sql`. 18 rows: table, number of indexes, index names.

```text
audit_logs | 3 | audit_logs_actor_idx, audit_logs_entity_idx, audit_logs_pkey
enquiries | 5 | enquiries_created_idx, enquiries_ip_idx, enquiries_pkey, enquiries_product_idx, enquiries_request_key_key
entitlements | 7 | entitlements_gift_id_key, entitlements_order_idx, entitlements_order_item_id_slot_key, entitlements_owner_idx, entitlements_pack_idx, entitlements_pkey, entitlements_template_idx
gift_media | 4 | gift_media_gift_id_slot_id_key, gift_media_owner_idx, gift_media_pkey, gift_media_storage_path_key
gift_versions | 3 | gift_versions_gift_id_version_key, gift_versions_pkey, gift_versions_template_idx
gifts | 8 | gifts_client_draft_uidx, gifts_entitlement_id_key, gifts_owner_idx, gifts_pkey, gifts_published_version_idx, gifts_slug_key, gifts_status_idx, gifts_template_idx
notification_outbox | 3 | notification_outbox_enquiry_id_provider_key, notification_outbox_pkey, outbox_due_idx
order_items | 4 | order_items_order_id_product_id_key, order_items_order_idx, order_items_pkey, order_items_product_idx
orders | 7 | orders_gift_idx, orders_idempotency_key_key, orders_owner_idx, orders_pkey, orders_product_idx, orders_razorpay_order_id_key, orders_razorpay_payment_id_key
pack_members | 3 | pack_members_pack_id_template_id_key, pack_members_pkey, pack_members_template_idx
pack_workspace_gifts | 2 | pack_workspace_gifts_gift_id_key, pack_workspace_gifts_pkey
pack_workspaces | 3 | pack_workspaces_owner_idx, pack_workspaces_pack_idx, pack_workspaces_pkey
payment_events | 2 | payment_events_order_idx, payment_events_pkey
products | 2 | products_pkey, products_template_idx
profiles | 1 | profiles_pkey
responses | 2 | responses_gift_idx, responses_pkey
templates | 1 | templates_pkey
user_roles | 1 | user_roles_pkey
```

### V8. Table privileges of the three API roles

File: `supabase/manual/verify/08_role_privileges.sql`. **After 0006: 35 rows** (anon 3, authenticated 17, service_role 15; 0005 alone gave 36, with a `service_role | payment_events | SELECT` row that 0006 removes). Hosted Supabase grants new tables nothing; migrations 0005 and 0006 create exactly this set. `anon` holds SELECT on the three catalogue tables only; `authenticated` can write only gift_media, pack workspaces, delete own gifts, and (through admin-only policies) the catalogue; `service_role` has SELECT everywhere it needs it plus INSERT on responses, enquiries, notification_outbox and audit_logs, and **no** write on orders, order_items, entitlements, payment_events, gifts, gift_versions or user_roles.

```text
anon | pack_members | SELECT
anon | products | SELECT
anon | templates | SELECT
authenticated | audit_logs | SELECT
authenticated | enquiries | SELECT
authenticated | entitlements | SELECT
authenticated | gift_media | DELETE, INSERT, SELECT, UPDATE
authenticated | gift_versions | SELECT
authenticated | gifts | DELETE, SELECT
authenticated | notification_outbox | SELECT
authenticated | order_items | SELECT
authenticated | orders | SELECT
authenticated | pack_members | DELETE, INSERT, SELECT, UPDATE
authenticated | pack_workspace_gifts | DELETE, INSERT, SELECT, UPDATE
authenticated | pack_workspaces | DELETE, INSERT, SELECT, UPDATE
authenticated | products | DELETE, INSERT, SELECT, UPDATE
authenticated | profiles | SELECT
authenticated | responses | SELECT
authenticated | templates | DELETE, INSERT, SELECT, UPDATE
authenticated | user_roles | SELECT
service_role | audit_logs | INSERT, SELECT
service_role | enquiries | INSERT, SELECT
service_role | entitlements | SELECT
service_role | gift_media | SELECT
service_role | gift_versions | SELECT
service_role | gifts | SELECT
service_role | notification_outbox | INSERT, SELECT
service_role | order_items | SELECT
service_role | orders | SELECT
service_role | pack_members | SELECT
service_role | products | SELECT
service_role | profiles | SELECT
service_role | responses | INSERT, SELECT
service_role | templates | SELECT
service_role | user_roles | SELECT
```

### V9. Column privileges (customers)

File: `supabase/manual/verify/09_column_privileges_gifts.sql`. 3 rows. `slug`, `entitlement_id`, `published_at` and `published_version_id` are not writable by customers; on `profiles` only `display_name` is.

```text
gifts | INSERT | client_draft_id, content, expires_at, name, owner_id, status, template_id
gifts | UPDATE | content, expires_at, name, status
profiles | UPDATE | display_name
```

### V10. Storage bucket

File: `supabase/manual/verify/10_storage.sql`. Exactly one row: private, 5 MiB, three image types.

```text
gift-media | false | 5242880 | ['image/webp', 'image/jpeg', 'image/png']
```

### V11. Approved catalogue (paise)

File: `supabase/manual/verify/11_catalogue.sql`. 18 rows. Pack prices: 39900, 42900, 37900, 37900, 37900, 59900 (Rs 399, 429, 379, 379, 379, 599).

```text
gift | birthday-wonderland | 17900 | true
gift | little-birthday-surprise | 14900 | true
gift | little-memories | 19900 | true
gift | my-favourite-human | 17900 | true
gift | partners-in-crime | 14900 | true
gift | reasons-youre-special | 14900 | true
gift | royal-vows | 29900 | true
gift | sacred-beginnings | 34900 | true
gift | secret-celebration | 14900 | true
gift | sorry-my-favourite-person | 14900 | true
gift | under-the-stars | 19900 | true
gift | will-you-be-mine | 17900 | true
pack | bestie-diaries-pack | 37900 | true
pack | birthday-love-pack | 39900 | true
pack | forever-us-pack | 42900 | true
pack | from-my-heart-pack | 37900 | true
pack | ultimate-celebration-pack | 37900 | true
pack | wedding-story-pack | 59900 | true
```

### V13. Privilege diagnostic (same check as the hosted diagnostic)

File: `supabase/manual/verify/13_privilege_diagnostic.sql`. 18 rows; columns table, anon, authenticated, service_role. Letters are table-level privileges: S=select I=insert U=update D=delete, `-` = none. Before 0005 every cell is `-`. After 0005 **and 0006**:

```text
audit_logs | - | S | SI
enquiries | - | S | SI
entitlements | - | S | S
gift_media | - | SIUD | S
gift_versions | - | S | S
gifts | - | SD | S
notification_outbox | - | S | SI
order_items | - | S | S
orders | - | S | S
pack_members | S | SIUD | S
pack_workspace_gifts | - | SIUD | -
pack_workspaces | - | SIUD | -
payment_events | - | - | -
products | S | SIUD | S
profiles | - | S | S
responses | - | S | SI
templates | S | SIUD | S
user_roles | - | S | S
```

Column-level grants (gifts INSERT/UPDATE, profiles UPDATE) do not show as letters here; they are V9.

### V12. Extensions and migration history

File: `supabase/manual/verify/12_extensions_and_history.sql`. Expected: `pgcrypto` listed with schema `extensions` (or absent). If you used Route A, or repaired history in Route B, the second result lists `0001`-`0005`. Route B before `migration repair` shows an empty second result: that is expected.

### Supabase's own advisors (dashboard, read-only)

Dashboard -> **Advisors** (Security and Performance). After the five migrations I expect **no** security *errors*. Notes that may remain, all acceptable:
- *"Leaked password protection disabled"*: a plan-dependent Auth setting (section 4).
- *"Unused index"* (INFO): normal on an empty database; the indexes cover foreign keys and will be used once data exists.
- *"RLS enabled, no policy"* (INFO) on `payment_events`: **intended**. That table is written only by the server's secret key, which bypasses RLS.
- *"Multiple permissive policies"* (performance WARN) on a few tables where an owner policy and an admin policy both apply to SELECT: harmless at this scale.

If the advisor reports a **security error** or a table without RLS, stop and send me the text.

---

## 3b. Live isolation test (synthetic users, rolls itself back)

File: `supabase/manual/tests/live_isolation_test.sql`. Paste into the SQL Editor of the **Giftinatap** project and Run.

```powershell
Get-Content -Raw .\supabase\manual\tests\live_isolation_test.sql | Set-Clipboard
```

**How it behaves:** it creates synthetic customers A and B and an administrator, runs 81 checks, then *deliberately raises an error*
carrying the report. Raising the error makes Postgres roll back everything, so no user, gift, order or entitlement is left in your database.
**A red error banner reading `ISOLATION REPORT` is the correct outcome.** Read the text under it:

- `PASSED: 81  FAILED: 0` -> success (this is the result required after 0005; without 0005 on a restricted project the same script fails 17 checks with `permission denied`, which is how the missing grants show up).
- Any `FAIL  ...` line -> a real defect (the line says which check). Send me the whole text.
- Any *other* error (no `ISOLATION REPORT` heading) -> the test could not run on the live project (for example a column difference in `storage.objects`). Send me the exact message. Do not treat it as a pass.

It covers: A versus B (profiles, drafts, photo records, storage objects, pack workspaces, orders); privilege escalation (publishing,
slugs, entitlements, payments, roles, catalogue prices); administrator-only data; anonymous access; the owner's legitimate actions;
publish / snapshot / unpublish / re-publish and recipient resolution by slug; RSVP privacy; outbox duplicate protection, claiming, back-off and
idempotent delivery; the audit log being append-only.

Passing this proves the **database** rules. It does not test the website, which does not use the database yet (section 0).

---

## 4. Authentication (dashboard)

Menu names move between dashboard versions; look for the setting names in bold.

| Where (Authentication ->) | Setting | Value |
|---|---|---|
| Sign In / Providers -> Email | **Enable Email provider** | On |
| | **Confirm email** | **On** (customers must verify before signing in) |
| | **Allow new users to sign up** | On |
| | **Allow anonymous sign-ins** | **Off**. Anonymous users receive the `authenticated` database role, so every RLS policy written for customers would apply to them |
| | **Minimum password length** | **10** (the app's validator requires 10-128 characters; leave character-class rules off so the app's messages stay accurate) |
| | **Leaked-password protection** | On if your plan offers it |
| | **Secure email change** / **Secure password change** | On |
| | Other providers (Google, phone, ...) | Off for now |
| URL Configuration | **Site URL** | `https://giftinatap.vercel.app` (change to the custom domain when one exists) |
| URL Configuration | **Redirect URLs** | The exact list below and nothing else |
| Emails -> SMTP Settings | **Custom SMTP** | Required before real customers (see below) |
| Rate Limits | Sign-ups / sign-ins / emails | Keep defaults; revisit after SMTP |
| Sessions / JWT | **JWT expiry** | 3600 s (default) |
| | **Refresh-token rotation** with reuse detection | On (default) |

**Redirect URLs (allow-list).** The app's callback paths are its existing pages:

```text
https://giftinatap.vercel.app/account/verify-email
https://giftinatap.vercel.app/account/reset-password
https://giftinatap-*-aditya-s-projects-3023a27a.vercel.app/account/verify-email
https://giftinatap-*-aditya-s-projects-3023a27a.vercel.app/account/reset-password
http://localhost:3000/account/verify-email
http://localhost:3000/account/reset-password
```

Rules from Supabase's documentation: `*` matches any run of characters **except** `.` and `/`; `**` matches everything including separators
and should be avoided for production. The two preview lines work because Vercel preview host names look like
`<project>-<hash>-<team-slug>.vercel.app` (hyphen-separated, no dots in the variable part). If a preview URL on your account has a different shape,
the redirect is refused (Supabase falls back to the Site URL): copy the real host from Vercel and add its exact paths.
Add your custom-domain pair when you buy one. Anything not on this list is refused, which is what "no arbitrary redirects" means.

**Email delivery for production.** Supabase's built-in email service only sends to addresses on your organisation's *Team* list and is limited to
**2 messages per hour** (30 per hour once custom SMTP is enabled). It is for trying things yourself, not for customers. Before launch:
1. Choose an SMTP provider (Resend, Amazon SES, Postmark, Brevo, ...), verify your sending domain, and set **SPF, DKIM and DMARC**.
2. Dashboard -> Authentication -> **SMTP Settings**: host, port, user, password (typed into the dashboard only), and a From address on your domain.
3. Keep auth email separate from marketing email; consider enabling CAPTCHA on sign-up.
4. Edit the *Confirm signup* and *Reset password* templates so they use `{{ .ConfirmationURL }}` and GiftInATap wording; no tracking links.

**Test accounts.** When the auth adapter ships, test with a mailbox you control (for example a `+giftinatap-test` plus-address). Until then the live test above uses
rows inserted directly into `auth.users` and rolled back.

---

## 5. Storage

The bucket is **created by migration `0001`**. Do **not** create or edit it in the dashboard.

| Property | Value |
|---|---|
| Bucket id | `gift-media` (the only bucket; `storage/photo-store.ts` uses this name) |
| Public | **No (private)** |
| File size limit | 5,242,880 bytes (5 MiB), enforced by the bucket and again by `gift_media.bytes` |
| Allowed types | `image/webp`, `image/jpeg`, `image/png` |
| Object path | `<owner user id>/<gift id>/<slot id>.<ext>`, matched to the database row by a check constraint |
| Upload (INSERT) | Signed-in customer, own folder only (policy `gift_media_owner_rw`) |
| Read (SELECT) | Same policy: own folder only. Anonymous: no policy, so nothing |
| Update / delete | Same policy: own folder only |
| Recipient access | **Never direct.** The server uses the secret key to mint a short-lived signed URL (suggested 1 hour) for a photo belonging to a `published`, unexpired gift. The bucket is never made public |
| Cleanup | Removing or replacing a photo must delete the old object through the **Storage API** (a SQL `DELETE` on `storage.objects` is blocked by Supabase). The adapter will do this and clear the `gift_media` row in one operation |

Verify (read-only): V10 above, and Dashboard -> Storage shows one bucket, `gift-media`, marked *Private*.

The recipient photobooth stays privacy-conscious by design: a visitor's photo is processed in their browser and is only
saved if the creator-approved flow asks for it. Nothing is uploaded silently.


---

## 6. Vercel environment variables

Every name below was found by searching the application source (`process.env.*` and `src/lib/server/env.ts`); none is invented.
Set them in Vercel -> Project **giftinatap** -> Settings -> **Environment Variables**, or with the CLI (it prompts for the value so it never
appears in your command history):

```powershell
npx vercel link                                   # once, choose the giftinatap project
npx vercel env add SUPABASE_SERVICE_ROLE_KEY production   # repeat per variable and environment; paste the value at the prompt
npx vercel env ls
```

Redeploy after changing variables (Deployments -> ... -> Redeploy); `NEXT_PUBLIC_*` values are baked in at build time.

| Variable | Where the value comes from | Scope | Class | Needed |
|---|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | Your public address, e.g. `https://giftinatap.vercel.app` (no trailing slash) | **Production only** (leave unset in Preview so previews describe themselves correctly) | Public | Recommended |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase -> Project Settings -> **API Keys** / Connect dialog: *Project URL* (`https://<ref>.supabase.co`) | Production + Preview | Public | **Not yet** (set when the adapters ship) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Publishable key** `sb_publishable_...` (or the legacy `anon` JWT) from Settings -> API Keys | Production + Preview | Public by design (protected by RLS) | **Not yet** |
| `SUPABASE_URL` | Same Project URL | Production + Preview | Server-only | Optional (falls back to the public URL) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret key** `sb_secret_...` (or the legacy `service_role` JWT) from Settings -> API Keys | Production; Preview only if you restrict it to the branch `feature/giftinatap-v5-cinematic-public-launch` | **Server-only, mark Sensitive, never `NEXT_PUBLIC_`** | **Not yet** |
| `NEXT_PUBLIC_AUTH_ENABLED` | literal `true` | Production + Preview | Public | **Leave unset until the auth adapter ships** |
| `NEXT_PUBLIC_DATABASE_ENABLED` | literal `true` | same | Public | Leave unset until drafts/dashboard adapters ship |
| `NEXT_PUBLIC_STORAGE_ENABLED` | literal `true` | same | Public | Leave unset until the storage adapter ships |
| `NEXT_PUBLIC_PAYMENTS_ENABLED` | literal `true` | n/a | Public | **Leave unset: Razorpay is deferred** |
| `NEXT_PUBLIC_PUBLISHING_ENABLED` | literal `true` | n/a | Public | **Leave unset**: publishing also requires payments, so it stays off |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Razorpay dashboard | n/a | Key id public; the rest server-only | **Deferred** |
| `ADMIN_EMAILS` | Comma-separated owner/admin emails | Production | Server-only | Optional now; once real auth exists the `admin` database role is *also* required |
| `CRON_SECRET` | A random value of 32+ characters you generate (below) | Production | Server-only, Sensitive | **Required for the outbox worker** (section 7). The code rejects secrets shorter than 16 characters |
| `FORMSPREE_ENDPOINT` | Defaults to `https://formspree.io/f/xljnpgjg` | Production (+ Preview if you want previews to email you) | Server-only | Optional |
| `SUBMISSION_RATE_MAX` | Integer, default 5 enquiries per 10 minutes per visitor | Production | Server-only | Optional |
| `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_CONTACT_PHONE`, `NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_POLICY_SUPPORT_HOURS`, `NEXT_PUBLIC_POLICY_REFUND_TEXT`, `NEXT_PUBLIC_TAX_NOTE` | Only details **you** confirm; the site never invents them | Production | Public | Optional |
| `DEMO_FIXTURES` | **Must be unset** in Production and Preview. `true` enables fake demo gifts and the demo admin view | none | Server-only | **Never set** |
| `NODE_ENV`, `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | Provided by Vercel | automatic | n/a | Do not set |

**Generate `CRON_SECRET` (PowerShell, cryptographically random). Copy it straight into Vercel; do not paste it in chat or a file:**

```powershell
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b)
```

**Key compatibility.** Supabase now issues *publishable* (`sb_publishable_...`) and *secret* (`sb_secret_...`) keys alongside the older
`anon` and `service_role` JWTs, which keep working until you disable them. The application keeps the older variable *names*
(`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`); the value can be either key type. Two rules from Supabase: a secret key
must only ever be used server-side (Supabase rejects it from a browser), and publishable/secret keys travel in the `apikey` header, not as a
Bearer token. The client code that will use them is not written yet, so this compatibility is **documented, not yet tested against the live project**.
Never put either key in a commit, a log, a screenshot or a chat message.

**Check production vs preview separately:** after each deploy open `/api/capabilities`. It reports booleans and the *names* of missing variables, never values.

---

## 7. Administration, test entitlement and publishing checks

### 7.1 Create the first administrator

1. Dashboard -> Authentication -> **Users -> Add user -> Create new user**. Enter your own admin email and a strong password you choose yourself; tick **Auto Confirm User**. (Do not share the password with anyone, including me.)
2. In the SQL Editor (replace the email), grant the role:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'YOUR-ADMIN-EMAIL'
on conflict do nothing;

select u.email, r.role from public.user_roles r join auth.users u on u.id = r.user_id order by 1, 2;
-- expected: your email with 'customer' (added automatically at sign-up) and 'admin'
```

3. Add the same email to `ADMIN_EMAILS` in Vercel (Production).

Roles above `customer` can only be granted this way (SQL by the project owner). No screen and no customer request can grant them (the live test proves it).
**Status (V5.3):** the real admin check is built. `/admin` requires a signed-in account that holds the `admin` (or `support`) role and, if `ADMIN_EMAILS` is set, whose email is on that list. Everyone else sees a plain 404. It works only while `NEXT_PUBLIC_AUTH_ENABLED=true`. See `docs/v5.3-integration.md`.

### 7.2 Restricted test entitlement (no payment is simulated)

A real entitlement only exists after a real payment, which needs Razorpay (deferred). To test publishing without faking a payment,
`0004` adds `public.grant_test_entitlement(owner, template, actor, reason)`:

- callable only from the SQL Editor / service role; **customers and the website cannot call it**;
- requires a written reason (8+ characters), is capped at **3 per account**, and writes the append-only audit log;
- creates an order whose status is **`waived`**, amount 0, so it is never counted as revenue or confused with a payment.

Use a **synthetic test customer**, never a real one. In the SQL Editor:

```sql
-- 1) a synthetic customer (the sign-up trigger creates their profile and role). Keep the printed ids.
insert into auth.users (id, email) values (gen_random_uuid(), 'giat-test-' || to_char(now(), 'YYYYMMDDHH24MI') || '@example.invalid')
returning id as test_user_id;

-- 2) your admin id
select id as admin_id from auth.users where email = 'YOUR-ADMIN-EMAIL';

-- 3) a draft for the test user, and the entitlement (replace the three ids)
insert into public.gifts (owner_id, template_id, name, content)
values ('<TEST_USER_ID>', 'little-memories', 'Owner publishing test', '{"test":true}') returning id as gift_id;

select public.grant_test_entitlement('<TEST_USER_ID>', 'little-memories', '<ADMIN_ID>', 'owner-authorised publishing test') as entitlement_id;
```

### 7.3 Publish, verify, RSVP, unpublish (database level, available now)

```sql
-- publish: server-side function; slug is 32 random hex characters
select public.publish_gift_with_entitlement('<GIFT_ID>', '<ENTITLEMENT_ID>', replace(gen_random_uuid()::text, '-', '')) as snapshot_id;

-- expected: status published, slug set, published_at set, version 1, entitlement consumed, one audit row
select status, slug, published_at, published_version_id is not null as has_snapshot from public.gifts where id = '<GIFT_ID>';
select version from public.gift_versions where gift_id = '<GIFT_ID>';
select status, gift_id from public.entitlements where id = '<ENTITLEMENT_ID>';
select action, entity_id from public.audit_logs where entity_id in ('<GIFT_ID>', '<ENTITLEMENT_ID>') order by created_at;

-- RSVP (synthetic guest): visible to the owner only
insert into public.responses (gift_id, kind, payload) values ('<GIFT_ID>', 'rsvp', '{"name":"Synthetic Guest","attending":true,"guests":2}');

-- unpublish, then confirm the link no longer resolves
select public.unpublish_gift('<GIFT_ID>', '<ADMIN_ID>');
select status from public.gifts where id = '<GIFT_ID>';       -- expected: unpublished
```

**Recipient link and the "separate browser" check** need the application adapter (the `/g/<slug>` page reads from the repository, which is
"unconfigured" in production today). When it ships, the test is: publish as above, open `https://<site>/g/<slug>` in a private window while signed out
(it must show the gift with no editor controls, no account information and a `noindex` header), unpublish, reload (it must stop working).

### 7.4 Remove all test data

Run once, replacing the id. This is the exact sequence the local test (`tests/db/rls.test.mjs`) proves leaves nothing behind except the audit trail, which is append-only on purpose:

```sql
update public.gifts set entitlement_id = null, published_version_id = null where owner_id = '<TEST_USER_ID>';
delete from public.gift_versions where gift_id in (select id from public.gifts where owner_id = '<TEST_USER_ID>');
delete from public.responses where gift_id in (select id from public.gifts where owner_id = '<TEST_USER_ID>');
delete from public.entitlements where owner_id = '<TEST_USER_ID>';
delete from public.order_items where order_id in (select id from public.orders where owner_id = '<TEST_USER_ID>');
delete from public.orders where owner_id = '<TEST_USER_ID>';
delete from public.gifts where owner_id = '<TEST_USER_ID>';
delete from auth.users where id = '<TEST_USER_ID>';

select count(*) as leftovers from public.profiles where id = '<TEST_USER_ID>';   -- expected 0
```

**Publishing stays restricted:** the website's publishing, payment and database flags remain unset (section 6), the only way to create an entitlement
today is this audited, capped, service-role-only function, and nothing in this guide enables free publishing.

---

## 8. Notification outbox and Formspree

### 8.1 How the existing implementation works

- Enquiries are validated, rate-limited and delivered to Formspree by `/api/submissions`. **Nothing is stored in Supabase yet** (the repository is `formspree-only`).
- The outbox *worker* exists: `GET /api/cron/outbox` claims due rows (`claim_due_notifications`, safe against two workers), delivers each one, and records the result (`finish_notification`: back-off of 2, 4, 8, 16 and 32 minutes, abandoned after 6 attempts, a delivered row never reverts).
- It expects the header `Authorization: Bearer <CRON_SECRET>`. That is exactly what **Vercel Cron** sends when a project variable named `CRON_SECRET` exists, but it works from any scheduler.
- Until the database adapter ships it answers `503 {"code":"not_configured"}`. With a wrong or missing secret it answers `401`.
- There is **no `vercel.json`** and I deliberately did not add one: on Vercel's Hobby plan a cron job may run only once a day, which is far too slow for a 1-32 minute retry schedule.

**Recommendation:** use **Supabase Cron** (pg_cron + pg_net) to call the endpoint every minute. Do this *after* the adapter is deployed; before that it only produces harmless 503s.

### 8.2 Scheduling steps (the database adapter now exists; schedule it only after the Preview test in `docs/v5.3-integration.md` section 9)

1. Dashboard -> Integrations (or Database -> Extensions): enable **pg_cron**, **pg_net** and **Vault**.
2. Dashboard -> Vault: add two secrets using the **Vault screen**, not SQL (a SQL statement would leave the secret in your query history): `giat_site_url` = `https://giftinatap.vercel.app` and `giat_cron_secret` = the same value as the Vercel `CRON_SECRET`.
3. SQL Editor:

```sql
select cron.schedule('giftinatap-outbox', '* * * * *', $job$
  select net.http_get(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'giat_site_url') || '/api/cron/outbox',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'giat_cron_secret')),
    timeout_milliseconds := 20000);
$job$);
```

4. Verify: `select jobname, schedule, active from cron.job;` shows the job; a minute later `select status, start_time from cron.job_run_details order by start_time desc limit 5;` shows `succeeded`; `select status_code, created from net._http_response order by created desc limit 5;` shows `200` once the adapter exists (503 before). Stop it any time with `select cron.unschedule('giftinatap-outbox');`.
5. Point it at the **production** address. Preview deployments may sit behind Vercel's deployment protection and answer 401.

Manual check from PowerShell (the secret is read from a prompt, never typed in the command):

```powershell
$s = Read-Host "CRON_SECRET" -AsSecureString
$plain = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
try { Invoke-WebRequest -UseBasicParsing -Uri "https://giftinatap.vercel.app/api/cron/outbox" -Headers @{Authorization="Bearer $plain"} } catch { $_.Exception.Response.StatusCode.value__ }
# Expected with NEXT_PUBLIC_DATABASE_ENABLED=true: 200 and {"ok":true,"claimed":0,"sent":0,"failed":0}. Database flag off: 503 (not_configured). Without the header: 401.
```

(Production serves the route only after the pull request is merged, which needs your approval. Until then run the check against the Preview address, or leave the schedule off.)

### 8.3 Formspree delivery test (one labelled synthetic message)

Endpoint: `https://formspree.io/f/xljnpgjg`. My sandbox cannot reach formspree.io, so **I have not sent it**. Send it once yourself:

```powershell
$r = Invoke-WebRequest -UseBasicParsing -Method Post -Uri "https://formspree.io/f/xljnpgjg" `
  -Headers @{Accept="application/json"} `
  -Body @{ _subject="GIFTINATAP V5.1 — AUTHORISED FORM DELIVERY TEST"; name="Synthetic Test (not a customer)"; email="synthetic-test@example.invalid"; message="Authorised synthetic delivery test. No real customer data. Safe to delete." }
"HTTP $($r.StatusCode)"; $r.Content
```

Report **two separate facts**: (1) the HTTP status (`200` means Formspree *accepted* it); (2) whether the email with that exact subject actually arrived in the destination mailbox (check Spam) and whether it appears in the Formspree dashboard under the form's Submissions. Acceptance is not delivery. (`scripts/formspree-delivery-test.sh` does the same for bash.) Do not put gift messages, photographs, passwords or recipient content in any Formspree call; the application sends only enquiry fields.

---

## 9. Order of work and what to send back

1. Sections 1.1 and 2 (apply migrations) -> send me: Route used, `migration list` output (or confirmation), any error text.
2. Section 3 (V1-V12) -> send me any row that differs from the expected block. Then 3b -> send me the full `ISOLATION REPORT` text.
3. Section 4 and 6 (auth settings, Vercel variables) when ready; **keep every `*_ENABLED` flag unset.**
4. Section 7 (administrator, test entitlement, publish/unpublish at database level, cleanup).
5. Section 8.3 (Formspree test) and report the two results separately.
6. The application adapters (sign-in, drafts, storage, dashboard, packs, publishing, recipient route, RSVP, admin, outbox store) are now built. Continue with `docs/v5.3-integration.md`. Razorpay remains the only integration left.

**Never send me:** database passwords, the secret/`service_role` key, `CRON_SECRET`, or a customer's password. The project reference and the publishable key are safe to share.
