# Supabase Setup

中文说明见 [supabase-setup.zh-CN.md](supabase-setup.zh-CN.md).

This document describes HHWX's Supabase schema workflow. New schema changes should use Supabase CLI migrations as the source of truth. The older standalone SQL files remain as legacy references and compatibility scripts during the transition.

## Files

- `supabase/schema/auth_schema.sql`: profiles, comments, basic account roles, and auth user bootstrap trigger.
- `supabase/schema/auth_legacy_patch.sql`: compatibility patch for older auth/profile deployments.
- `supabase/schema/bandori_calendar_schema.sql`: Bandori character, event, CN schedule, event bonus, and calendar editor-role tables.
- `supabase/schema/bandori_tracker_data_schema.sql`: tracker ranking data table and indexes.
- `supabase/schema/bandori_tracker_latest_schema.sql`: authenticated latest snapshots, service-role merge RPC, and private cutoff Broadcast read policy.
- `supabase/schema/bandori_tracker_topdata_latest_schema.sql`: authenticated event TOP10 latest snapshots, service-role merge RPC, and anchored Private Broadcast read policy.
- `supabase/config.toml`: Supabase CLI local project configuration.
- `supabase/migrations/*_baseline_schema.sql`: current migration baseline for new empty HHWX Supabase projects.
- `supabase/migrations/20260602*_*.sql`, `supabase/migrations/202606030*_*.sql`, and `supabase/migrations/20260610030939_*.sql`: historical production migration records from the pre-baseline MCP/manual transition. These files are intentionally no-op locally because the baseline migration builds the empty-project schema.
- `documents/account-status-schema.sql`: application-side email verification state.
- `documents/account-status-backfill-auth-confirmed.sql`: retired unsafe historical backfill; do not run it.
- `documents/account-auth-flow.md`: account registration, email verification, resend, and account-management behavior.
- `supabase/migrations/20260630053053_comment_reactions.sql`: comment reaction migration that backfills historical `comment_likes` rows into a reaction key on deployments that still have that table.
- `supabase/migrations/20260630055412_retarget_legacy_comment_reaction_kokoro_yay.sql`: retargets migrated legacy likes to the default `KokoroYay` reaction.
- `supabase/migrations/20260630071740_remove_legacy_comment_likes.sql`: removes the legacy `comment_likes` table and `comments.like_count` compatibility counter after reaction backfill verification.
- `supabase/migrations/20260701131822_remove_legacy_like_notifications.sql`: removes legacy `comment_like` notification rows and constrains `comment_notifications` to reply and reaction notifications.
- `supabase/migrations/20260728185041_scope_bandori_event_comments_by_server.sql`: rewrites legacy numeric Bandori event comment and notification targets to the canonical `<server-code>:<event-id>` form, treating all pre-migration discussions as CN.
- `supabase/migrations/20260812043505_add_bandori_card_comment_targets.sql`: allows the generic comment and notification tables to store `bandori_card` targets without changing their read-only browser grants or RLS policies. Ordinary cards use one cross-server `<card-id>` target; registered EN/CN numeric-ID collisions use `<server-code>:<card-id>`.
- `supabase/migrations/20260812053202_expand_comment_content_length.sql`: raises the shared Bandori comment, reply, and edit limit from 500 to 1,000 Unicode characters without changing the legacy Othello guestbook limit, grants, or RLS policies.
- `supabase/migrations/20260815211415_add_profile_display_degree.sql`: stores the selected public Degree, restricts writes to a service-role RPC, and restores JP Degree 100 when the final owning CN binding is removed or transferred.
- `supabase/migrations/20260801185414_accept_manual_profile_server.sql`: makes the service-role manual-profile RPC persist the profile payload's explicit Bandori server.
- `scripts/backfill-user-game-profile-servers.mjs`: audits or repairs manual-profile summary servers from their checksummed compressed payloads.
- `scripts/update-supabase-auth-email-templates.ps1`: previews or updates remote Auth email templates; see the operational scope below.
- `documents/profile-public-uid-schema.sql`: public numeric profile UID support.
- `documents/game-profile-schema.sql`: persisted user game profiles.
- `documents/game-account-binding-schema.sql`: game-account binding challenges and bindings.
- `supabase/maintenance/bandori_tracker_maintenance.sql`: manual observation and maintenance queries only. Do not treat this as a migration.

## Regional game bindings and public observations

The regional binding migration gives outstanding challenges, bindings and old homepage visibility/order entries a CN region. The key for each game account is now (server, game_uid). Take Web traffic offline and let in-flight writes finish before stopping the old Web server. Apply the migrations, deploy the private profile backend, then start the updated Web server and check readiness before reopening traffic. Unbinding requires an explicit server. Homepage edits use `PATCH /api/account/homepage/settings`; users with a page open across the deployment can refresh before retrying a failed write. After accepting regional data, rollback requires a region-aware Web version. The public observation table and merge RPC are service-only; no visitor profile is seeded from private inventory. [SQL](../supabase/migrations/20261127060443_regional_game_bindings_and_public_players.sql)

Apply [the profile sync optimization migration](../supabase/migrations/20261127075659_optimize_player_profile_sync.sql) before deploying the Web build that calls `merge_game_uid_binding_titles`. Older Web builds can still use their existing title RPCs. The public player table skips a row update when the merged observation matches the stored record.

## Profile card variants

Apply [the variant migration](../supabase/migrations/20261212134014_ournotes_profile_card_variants.sql) before enabling OurNotes avatar writes. The existing `profiles.avatar_card_train_type` field, avatar API and chat fields (`avatarCardTrainType`), comment avatars and homepage covers (`trainType`) retain Bandori's `normal` and `after_training` values. The additional `ournotes_member` and `ournotes_support` values identify separate OurNotes card ID spaces and require a null card server. No existing rows need conversion. Check for ambiguous legacy Bandori IDs 10001–10010 with a missing server before migration. The constraint rejects them.

Publish the card index with square images first. Update readers and writers together after migration. Older clients may interpret OurNotes IDs as Bandori cards, so refresh open sessions and retain compatible readers after the first write. The server checks the card master and signed object index on writes. No new client grants are required.

## Local profile development

The 2026-11-17 profile environment uses the separate local project `hhwx-profile-dev` in `temp/profile-dev/supabase`. Its config, migrations and email templates are copies of the repository sources. The older `hhwx` volume was retained: its schema and recorded migrations disagree, so it was not reset or repaired. The new database replayed all 47 repository migrations through `20261116105541_profile_homepage.sql`.

When upgrading a local workdir copied from CLI v2, rename `[inbucket]` to `[local_smtp]` in its `supabase/config.toml`. Under `[auth.email]` and `[auth.sms]`, rename `enable_signup` to `enabled` with the same values. Keep the workdir’s project ID and ports so the CLI reuses the existing containers and database volume.

Start Docker Desktop, then run from the repository root:

```powershell
npx --no-install supabase start --workdir temp/profile-dev -x realtime,storage-api,imgproxy,edge-runtime,logflare,vector,supavisor
npm run dev -- --hostname localhost
```

Open `http://localhost:3000/auth?next=%2Fuser%2F10001`. The local test credentials are in ignored `temp/profile-dev/test-account.json`; they do not authenticate against the hosted project. The account has a 24-character display name and two synthetic CN bindings, one with a ten-Chinese-character game name and one without a saved game profile. Studio is at `http://localhost:54323`, and captured email is at `http://localhost:54324`.

Ignored `.env.development.local` overrides both Supabase URLs and the publishable/secret keys for development, leaving `.env.local` intact. Local values came from `supabase status --workdir temp/profile-dev -o json` and are never committed. This override also routes application email to Mailpit and disables hosted email delivery, chat publication and private game synchronization. Existing catalog reads and CDN images retain their normal sources. Local Auth CAPTCHA and application Turnstile are disabled: Docker's request to the external verification service failed. Normal authentication, verified-account checks and database permissions remain active. This environment is for profile development, not complete CAPTCHA/email-change integration verification.

CN event estimates come from this environment's calendar tables. On 2026-11-19, the local profile database was populated with the 20 published CN schedules and their associated event records. This is a snapshot. Compare `/api/bandori/calendar/cn/schedules` on localhost and the public site when checking newer estimates.

The database persists in its Docker volume. Stop it with `npx --no-install supabase stop --project-id hhwx-profile-dev`, without `--no-backup`. Do not reset it to restart development. For a new repository migration, copy the canonical SQL files into `temp/profile-dev/supabase/migrations`, then run `npx --no-install supabase migration up --workdir temp/profile-dev`. Re-run `supabase/tests/profile_homepage.sql` against this local workdir when changing homepage data permissions. Keep credentials and generated fixtures out of Git. To return development to the previous connection, move `.env.development.local` aside and restart Next; no hosted configuration was changed.

## Migration Workflow

Apply `20261118121214_bandori_favorites.sql` after the profile homepage migration and before the favorites app release. Each user has one row per content identity. These rows include private favorites and are the source for statistics. A database sequence orders additions. Only the server role can read rows or call `read_bandori_favorites`, which applies the owner’s module order and visibility. The per-item API accepts writes only. Run `supabase/tests/bandori_favorites.sql` locally. Keep the additive table on app rollback to preserve collections.

Apply `20261118181306_favorite_card_layout.sql` before releasing the favorite card editor. It retains addition order, supports a separate personal card order, and defaults the home preview to six. A verified owner saves order and preview count together via `PATCH /api/bandori/favorites`. A changed set of favorites returns 409 and the client reloads the collection.

Next apply `20261118183905_grow_favorite_card_preview.sql`. A preview limit of six follows the end. The migration converts older settings that already show every card. Adding a card only inserts the favorite. Layout saves and card removals restore the automatic state when the divider reaches the end.

Apply `20261120022240_favorite_song_order.sql` before deploying the playlist editing controls. Existing songs keep their collection order until the owner reorders them.

Apply `20261121115452_streamline_profile_favorites.sql`, then `20261121120352_compact_favorite_song_move.sql`, before deploying the updated app. The first migration merges the two custom order columns and rebuilds the favorite primary key. It takes a table lock during conversion. Keep both migrations on an application rollback. The previous grouped read and full-list reorder API remain available.

Apply `20261121124240_simplify_favorite_layout_saves.sql` together with the matching web release. It removes the card layout version and replaces the service-only reorder functions. Refresh an editor opened before this upgrade. The new web handler also accepts the previous song request forms. Rolling the web app back to versioned card saves requires its matching database schema.

| Table | Fields and constraints | Access and lifecycle |
| --- | --- | --- |
| `profile_homepages` | `user_id uuid` primary key and FK to `profiles.id` with cascading delete. `preferences jsonb` is a non-null object, default `{}`. `card_preview_count smallint` defaults to 6, range 1–6. | One optional settings row per account. Preferences hold signature, cover and focus, ordered modules and bindings, and privacy choices. A missing row uses defaults. A limit of 6 shows up to six cards as the collection grows. |
| `bandori_favorites` | Primary key `(user_id uuid, kind text, target text)` is the only index. `user_id` references `profiles.id` with cascading delete. `position bigint generated always as identity` records insertion order. `display_order bigint` is an optional positive override for cards and songs. `normal_art boolean not null default false` selects the pre-training art on cards. | One row per user and content identity. Songs and ordinary cards use the numeric ID as text, colliding regional cards use `en:id` or `cn:id`, and events use `jp/en/tw/cn:id`. A removed and re-added item receives a new insertion position. |

The editor sends target IDs in display order. Membership stays one row per favorite so that adding a single item, selecting its card art, and counting a target across users all use the same record. A short reorder can update just the items that changed position.

Both tables enable RLS and expose their data to the server role only. Offline statistics group the membership rows by `(kind, target)` across all profile visibility settings. The website does not read those totals. The authenticated `GET /api/bandori/favorites?view=keys` returns an unordered array of identity keys. Reading the owner's full collection refreshes the star cache, including additions and removals confirmed during that read. Card and song editors submit an array of target IDs in their final order. Saves for the same account and collection run in database order. Both succeed if only their order differs. A change in membership returns 409 and the editor reloads. Reordering cards with the default divider needs no settings row.

The public profile release adds `20261116105541_profile_homepage.sql`. Apply it before the new app: `profile_homepages` stores signature, cover focus, ordered modules/accounts and privacy preferences. RLS is enabled and browser roles have no table/RPC grants; the verified web API uses the service-only, invoker `update_profile_homepage` RPC for atomic partial-field merges. Public reads project the account/title hierarchy without returning private preferences. The Advisor's `rls_enabled_no_policy` informational finding is intentional for this service-only table. Run `supabase/tests/profile_homepage.sql` for client-role denials, independent owners, partial merges and deletion cleanup. Old app versions remain compatible; keep the additive table when rolling back the app so saved preferences are retained.

The chat room release adds `20261024162353_chat_rooms_and_bounded_retention.sql` after the four earlier chat migrations. Apply migrations before the matching app: old rows and omitted room arguments keep `main`; service-only RPC signatures and the visible-history index become room-aware. The migration also fixes bounded retention cleanup. Keep the new schema when rolling the app back. See [chat integration](realtime-message-board.md#room-scope-and-bounded-resources-2026-10-25) for scope and [validation](realtime-message-board-validation.md) for local upgrade, permission and query-plan evidence.

The comment UID release includes `20260908145451_add_comment_reaction_public_uid.sql`. Apply it before deploying the app so reaction previews and full participant lists both show public UIDs. It only adds `profiles.public_uid` to the existing reaction-summary JSON; service-role-only execution, ordering, limits, and RLS stay unchanged. The previous app ignores this extra field, and the new app tolerates an older RPC by omitting preview UIDs. Rolling back the app does not require reverting the migration.

Use the project-local Supabase CLI. It is installed as a development dependency, so global installation is not required. Check the relevant command's `--help` and current [Supabase migration guidance](https://supabase.com/docs/guides/deployment/database-migrations) before relying on version-sensitive behavior.

```powershell
npm exec -- supabase --version
npm exec -- supabase migration new --help
```

For new schema work:

1. Either create a migration with `npm exec -- supabase migration new <name>` and write the SQL there, or experiment through a SQL connection explicitly targeting the local Supabase stack. Capture a successful local experiment with the CLI, for example `npm exec -- supabase db pull <name>`. Keep the final change in `supabase/migrations/`; do not invent timestamped filenames or leave uncaptured local drift.
2. Review the generated SQL for constraints, indexes, grants, RLS, function `search_path`, service-role boundaries, and rollout/data-migration requirements. A generated diff is not a complete security review; check whether required objects or data changes need explicit SQL.
3. On a disposable local stack, replay with `npm exec -- supabase db reset` and verify affected SQL behavior. For changed RLS, grants, or privileged SQL, reuse or extend retained SQL tests for allowed and denied access under the intended roles and ownership/session states, not only the database owner or service role. Temporary queries help iteration but do not preserve regression coverage. Use query-plan evidence when changing performance-sensitive SQL. Docker is required for the local stack; report checks that could not run.
4. Run the applicable [Supabase Advisors](https://supabase.com/docs/guides/observability/advisors), for example `npm exec -- supabase db advisors --type all`. Assess security/performance findings in the changed scope; they complement role-based tests and do not require unrelated historical cleanup.
5. For an authorized linked-project review, verify the project target and inspect `npm exec -- supabase db push --dry-run --remote`. Apply with `npm exec -- supabase db push --remote` only within explicitly authorized remote-write scope and the required rollout order.

CLI v3 targets the local stack by default for `db pull`, `db push` and `db reset`. A pull from a hosted database can update its migration history. `db reset` destroys local database contents, so capture intended changes and preserve needed local data first. Local SQL experiments, dry runs, and available credentials do not authorize remote SQL execution, history repair, configuration changes, or production writes. Reuse explicit operational authorization already given for the target and action.

The current baseline migration is for new empty projects. Do not run it directly against the existing production HHWX project. For the linked production project, keep the historical no-op records for already-applied remote versions and mark the baseline version as applied only after verifying that the live schema already matches it. Run `npm exec -- supabase db push --dry-run --remote` before any production push.

`20260728185041_scope_bandori_event_comments_by_server.sql` is a coordinated application and data release. Deploy the server-aware comment API first so concurrent writes already use canonical targets, then push the migration immediately. Existing legacy discussions can be temporarily absent between those two steps, but the migration preserves every comment and notification row.

The card-comment target constraint change is migration-first. Push `20260812043505_add_bandori_card_comment_targets.sql` before deploying the application that can write `bandori_card` rows. The previous application remains compatible with the expanded constraints. Rollback to the event-only constraints is safe only after confirming that both `comments` and `comment_notifications` contain no `bandori_card` rows.

The shared comment length change is also migration-first. Push `20260812053202_expand_comment_content_length.sql` before deploying the application that accepts 1,000-character comments. The previous application remains compatible because it still submits at most 500 characters. Restoring the old constraint requires first confirming that `comments` contains no non-null content longer than 500 characters.

The profile display Degree change is migration-first. Push `20260815211415_add_profile_display_degree.sql` before deploying the account-center selector because the new profile read and save routes require the columns and service-role RPC. Older application builds ignore the new defaulted columns. The migration also replaces bind-transfer and unbind RPCs so a selected Degree falls back atomically when its final owning binding disappears.

CN Degree effects are also migration-first. Push `20260816024443_add_game_binding_degree_effects.sql`
before deploying effect-aware sync or Web readers. It adds the private monotonic
`owned_degree_effect_ids` binding column and the service-role-only
`merge_game_uid_binding_degree_effects` RPC. Public profile selection and rendering
remain a separate application and schema release.

Public Degree effect selection is a subsequent migration-first release. Push
`20260816092425_add_profile_display_degree_effect.sql` before deploying the
effect-aware selector and renderer. It adds nullable `display_degree_effect_id`,
keeps the three-argument `set_profile_display_degree` contract for older builds,
and adds the four-argument contract used to select an owned effect variant. Bind
transfer and unbind preserve the standard Degree when it remains owned and clear
only an invalid effect; they restore JP Degree 100 when the base Degree is also lost.

The manual-profile server fix is backward-compatible only in the migration-first direction. Push `20260801185414_accept_manual_profile_server.sql`, deploy the application immediately afterward, and then audit historical rows:

```powershell
node --import tsx scripts/backfill-user-game-profile-servers.mjs
```

The audit is read-only and reports only aggregate transitions. If it reports no unreadable or invalid payloads, apply the repair and verify that a second dry run reports zero mismatches:

```powershell
node --import tsx scripts/backfill-user-game-profile-servers.mjs --apply
node --import tsx scripts/backfill-user-game-profile-servers.mjs
```

The repair only considers manual profiles, treats the checksummed payload's `bestdoriProfile.server` as authoritative, and conditionally updates rows whose original `server` and `payload_sha256` are unchanged. It refuses to apply if any manual payload cannot be validated.

## Privileged Scripts

The profile backfill above defaults to a read-only audit; its `--apply` requires remote-write authorization. The email-template script behaves differently: use `scripts/update-supabase-auth-email-templates.ps1 -DryRun` for a local preview. It requires the project ref but no Management API token and exits before network calls. Without `-DryRun`, it can read a backup and PATCH the project's Auth configuration; `-WhatIf` alone does not skip the backup read. Verify the target and authorized operation, retain the backup, and keep tokens and private output out of commits and logs.

## Legacy Manual Order

The following order is a compatibility reference for older manual deployments, not an alternative to migrations for new schema work. Use it only within an explicitly scoped legacy setup or repair:

1. `supabase/schema/auth_schema.sql`
2. `supabase/schema/auth_legacy_patch.sql` if you are upgrading an older deployment
3. `supabase/schema/bandori_calendar_schema.sql`
4. `supabase/schema/bandori_tracker_data_schema.sql`
5. `supabase/schema/bandori_tracker_latest_schema.sql`
6. `supabase/schema/bandori_tracker_topdata_latest_schema.sql`
7. `documents/account-status-schema.sql`
8. `documents/profile-public-uid-schema.sql`
9. `documents/game-account-binding-schema.sql`
10. `documents/game-profile-schema.sql`

Do not run `documents/account-status-backfill-auth-confirmed.sql`: historical Auth auto-confirmation does not prove email ownership. Follow the canonical migration and [account flow rollout](account-auth-flow.md).

If an existing project still has the historical `comment_likes` table, apply the CLI migrations from `supabase/migrations/20260630053053_comment_reactions.sql` through `supabase/migrations/20260701131822_remove_legacy_like_notifications.sql` in order. The final supported state is `comment_reactions` plus reply and reaction `comment_notifications`; the standalone like-notification bridge is no longer supported.

## Review Notes

- Keep RLS enabled on every table in an exposed schema. Review grants and row policies separately: object access does not establish row ownership. `TO authenticated` also includes anonymous sign-ins; do not authorize from mutable `user_metadata`, and account for stale JWT claims when changing Auth rules. See [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).
- Use `supabase/migrations/` for new schema changes. Treat the older standalone SQL files as compatibility references unless a migration explicitly reuses them.
- Keep explicit least-privilege `GRANT`/`REVOKE` statements next to policies for Data API objects rather than depending on project creation dates or default exposure settings.
- For user-owned UPDATE policies, explicitly state `USING` and `WITH CHECK` and supply the required SELECT policy. PostgreSQL reuses `USING` when `WITH CHECK` is omitted; explicit predicates make the intended old/new ownership clear. See [CREATE POLICY](https://www.postgresql.org/docs/current/sql-createpolicy.html).
- For comment interaction tables, keep direct Data API writes disabled unless the browser really needs them. Route profile edits, comment writes, reactions, notifications, and reports through the Next.js API so validation and side effects stay server-side.
- Treat `security definer` functions as privileged code: verify argument checks, ownership checks, grants, and `search_path` behavior before production use.
- Grant direct table or function access only where the application requires it.
- Keep service-role operations server-side. Browser code uses the configured publishable key and authenticated user sessions, without a legacy anon-key fallback.
- `bandori_tracker_latest` is authenticated read-only and is not a Postgres Changes source. The tracker writes it through the service-role-only `upsert_bandori_tracker_latest` RPC, then publishes to a matching Private Broadcast topic. Do not grant browser `INSERT` on `realtime.messages`.
- Event TOP10 high-frequency snapshots use `bandori_tracker_topdata_latest_snapshots` and the service-role-only `upsert_bandori_tracker_topdata_latest` RPC. Registered non-anonymous users may SELECT the latest row and receive the anchored `bandori:topdata:cn:events:{eventId}` Private Broadcast topic. The table is not a Postgres Changes source; browsers cannot mutate it, execute the RPC, or insert Broadcast messages.
- Clients order and deduplicate live data by `(topic, revision)`. `sampleId` identifies the newest observation time, but an older partial patch may fill a missing ranking line while preserving that top-level `sampleId` and incrementing `revision`.
- The event tracker subscribes before the exact snapshot query, buffers Broadcast messages during that query, and retries a transient snapshot failure with bounded backoff. Private minute points stay in session memory and are hidden when live access is not active.
- Enable the Email provider and Confirm email (`mailer_autoconfirm: false`) together with the native OTP application/migration cutover. See [account flow settings and rollout](account-auth-flow.md); do not mix the old custom-verification app with the new schema.
- Docker is needed only for local Supabase stack commands such as `db reset`, `db diff`, or `start`. Creating migration files and generating remote types can use the project-local CLI without Docker.

## Environment

The web app needs:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY`
- `RESEND_API_KEY` (server-only, for the new-address message in sequential email changes; keep native Auth SMTP configured separately)

Local email-change tests may set `AUTH_EMAIL_TEST_INBOX_URL` to the isolated Mailpit URL; never set it in production. Apply the dispatch-quota migration with the matching application. See the [account flow settings and rollout](account-auth-flow.md).

Before deploying tracker-live migrations, run `npm run test:supabase` against the local Supabase stack (or an isolated Supabase branch). `supabase/tests/bandori_tracker_latest.sql` covers cutoff latest, while `supabase/tests/bandori_tracker_topdata_latest.sql` covers the TOP10 table, RPC, RLS, concurrency, payload limits, and anchored Broadcast policy.

Bandori tracker live delivery is a fixed Private Broadcast contract. The browser subscribes only after the restored session has completed authenticated bootstrap; there is no environment-variable transport switch.

`SUPABASE_SECRET_KEY` is required only on the server and must never use a `NEXT_PUBLIC_` prefix.

The optional [realtime message board](realtime-message-board.md) uses private `chat_private` tables and service-only public RPCs. Its migration creates two private tables and a `pg_cron` retention job, without an outbox, consumer login or real moderator assignment. After a mutation commits, the website invokes Centrifugo's private HTTP publish API; Centrifugo needs no database connection. Validate `supabase/tests/realtime_message_board.sql`, multi-connection concurrency and post-commit publication on an isolated stack before enabling the feature; the browser uses the existing account session and cannot access the private tables or RPCs directly.

The chat follow-up `20261023205032_chat_sending_and_query_cleanup.sql` preserves existing messages/mutes, replaces the three-second timestamp with a per-account 20/60-second counter, removes chat email-status reads and batches author/state reads. Disable chat during the migration/app cutover; it removes the viewer emailVerified field. Browser table/RPC grants remain revoked.

Chat image migration `20261024065425_chat_images.sql` adds image metadata and upload counters to the existing message/state tables, with no new table or cron. Also run `supabase/tests/chat_images.sql` for shared quotas, upload limits, deduplication, mute, deletion, rollback and grants. Public R2 configuration is documented in the chat integration guide.


Apply chat activity migration `20261026072628_chat_activity_and_snapshot.sql` before the new app. It only adds `read_chat_activity` and `read_chat_snapshot`, service-role-only invoker RPCs with a fixed empty search path, reusing the room/cursor index. It adds no tables or read-state writes. Run `supabase/tests/chat_activity.sql` for empty rooms, own-message exclusion, deletion, retention, room isolation and actual anon/authenticated rejection. Then update [Centrifugo configuration and the app](realtime-message-board.md); rollback can retain these additive RPCs.
