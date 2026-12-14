# hhwx Agent Project Rules

This is the shared rule entry point for `hhwx`. Codex reads it directly; Claude Code imports it through `.claude/CLAUDE.md`. Load topic rules from the map below only when relevant.

## Scope and Authorization

- Follow the user's request and established authorization while preserving security, privacy, license, and data-integrity boundaries. Discussion, review, or planning requests authorize investigation and requested reports, not implementation. Interpret approval in context; once implementation is authorized, finish that scope without repeated confirmation.
- Explain material trade-offs before a decision that remains with the user. Clarify unresolved choices that materially change scope, product behavior, data contracts, or ongoing cost; continue independent investigation meanwhile. Resolve routine implementation details using established conventions. Seek authorization for destructive or external operations only when it is not already provided.
- Production writes, broad live synchronization, large uploads, and remote configuration/history changes require explicit operational scope and a verified target. Credentials or a dry run do not provide authorization. Read-only checks may use configured access within the task; keep private data and secrets out of output.

## Project Invariants

- `hhwx` owns the public Web app, public APIs, canonical Supabase schema/migrations, and public documentation. `../hhwx-bandori-backend` and `../hhwx-ournotes-backend` own their games' backend acquisition, normalization, artifacts, and jobs; `../hhwx-assets-builder` owns asset extraction, indexes, and publication. Before investigating another repository's implementation, planning changes to it, or running its commands, read its Agent entry point and relevant local rules/contracts. Apply each repository's rules to its own responsibilities; modify only repositories in scope and identify any rollout order.
- Preserve data sources, their owners, and access layers unless the task changes that contract. Public URLs, API shapes, persisted identifiers, environment variables, and external protocols require a compatibility or migration plan for breaking changes.
- Game-data pages load the required public APIs in the browser and derive their views locally, reusing the client request cache. Do not add server-page reads, transformations, or initial-data fallbacks for the same game data. Route validation and generic metadata remain server responsibilities; public API handlers retain private storage access and privileged processing.
- Keep secrets, private deployment details, signing capabilities, and RLS-bypass access server-only. Browser Supabase access uses the configured publishable key and normal user sessions. Apply this boundary by responsibility, even before a new file is listed in a topic rule.
- Server readers of HHWX-owned catalogs, manifests, indexes, and aggregate metadata use private object storage. Public CDN URLs serve browsers and external clients; they are not a server-side fallback for failed private reads.
- Content changes to `public/res/**` or other explicitly immutable resources require new URLs and updated consumers. Other `public/**` files are not automatically immutable.
- Communicate in the user's language. Public documentation and code comments default to English; localized copy and operational material use their intended language. Update affected command, configuration, deployment, and contract documentation and review established English/`.zh-CN.md` pairs together. Update `documents/layout.md` and its translation only when directory responsibilities change.

## Professional Skills

- Follow relevant installed skills for their applicable workflows and quality requirements, including Supabase for its products and build-web-apps for frontend design, browser verification, React performance, and Shadcn composition. Load only the relevant workflows and references. Skills do not expand the requested scope or authorize extra features, artifacts, or operations.
- Evaluate existing code against that guidance instead of rejecting better approaches solely to preserve current practice. Resolve factual or version conflicts using official documentation and installed tools; preserve security and compatibility contracts, and explain material adaptations.
- For pages extending an established product pattern, inherit that pattern and design only the necessary differences. Use concept/design workflows for genuinely new visual directions or requested redesigns, and focused browser verification for affected UI behavior. A new route or component alone does not require a redesign.
- If a skill is unavailable, use official documentation and project constraints, reporting material limitations. Keep skill manuals, machine-specific paths, and plugin versions out of these rules.

## Investigation and Decisions

- Start with what the user needs to understand, decide, or do. Identify the obstacle and what success would look like in actual use. When given an example of a wider problem, check other factors that could independently change the answer. Respect explicit limits.
- Establish the expected outcome from the request and governing contract. Trace the implementation through its callers to see what happens today. For a new capability, find a flow with comparable responsibilities, inputs, and outputs. Reuse what applies and justify differences. Inspect shared callers, changing only those in scope that need the same outcome.
- In a review, connect each change to the requested outcome or a prerequisite. Establish the expected behavior and its basis before ranking findings by their impact on actual use. Compare before and after under equivalent conditions to establish a regression. Check proposed fixes against ordinary workflows. A review may find no defects.
- For claims about original intent, approval or the cause of a change, check the relevant decisions and revisions. Distinguish what was intended, implemented and verified. Reconsider the premise when challenged or when a local check passes but the user's task still fails.
- For substantial tasks, keep scope, references, intended differences, open decisions and acceptance evidence current in the existing plan or discussion. Carry unresolved work through follow-ups and handoffs. Small fixes need no separate plan.

## Implementation

- After understanding the flow, reuse suitable existing code, standard-library/platform features, and installed packages before adding code. Fix the common cause; add abstractions or files only for clear responsibilities or meaningful reuse. Minimize changes to behavior, configuration, dependencies, persistent state, and maintenance obligations as well as the diff.
- Preserve the established Next.js App Router architecture. Keep shared domain, fetching/cache, and compatibility policies at their owning boundaries. Small local helpers may stay local; a pure function does not automatically need a new module. Keep expensive browser computation off the main thread.
- Follow the language's idioms and nearby naming conventions. Project-owned TypeScript domain/API fields use camelCase; SQL identifiers and database rows use snake_case. Map at the service boundary, preserving registered wire contracts. Do not rename unrelated legacy code to enforce style.
- Choose mature components or dependencies when they materially improve correctness, accessibility, performance, or maintenance. Explain a new runtime dependency or replacement before adding it if that decision is not already authorized. Use npm to update the manifest and lockfile together, keep tooling in devDependencies, and avoid unrelated dependency churn.
- Before adding behavior or operational complexity, identify the requirement or supported path that existing handling misses. For compatibility, check which data and recovery paths still matter. Apply validation, retries and fallbacks where the guarantee belongs. Reuse existing guarantees and revisit shared decisions when callers need repeated exceptions. Preserve authorization, trust-boundary checks, data integrity, recovery and accessibility.

## Communication

- Answer the user's actual question first. Explain the cause, consequence and evidence in familiar terms, keeping uncertainties beside the claims they qualify. For a process, show who acts, in what order and what determines the outcome.
- Answer follow-ups in context and continue outstanding work unless the user changes or pauses it. Distinguish the user's decisions from your proposals. Flag material changes to the expected outcome as soon as they emerge. Correct mistakes and affected conclusions explicitly.

## Verification and Handoff

- Verify the user's path from starting state to observable result, including affected callers, authorization, compatibility and relevant primary, fallback and failure paths. Compare alignment work with its reference under equivalent conditions. Investigate unexpected differences, including changes introduced outside the intended behavior.
- Select checks from [Contributing](CONTRIBUTING.md#verification). Run `npm run typecheck` for TypeScript behavior or shared types and applicable lint/build checks for build inputs or application integration. For prose or rules alone, check the diff, links, paths, imports and bilingual pairs. Required CI still applies.
- Keep useful assertions. Add a focused runnable regression check for important unprotected behavior. Prefer observable results over source text or class names. Measure performance claims against comparable inputs.
- Check coherent batches and reuse equivalent local or CI evidence. Isolate failures with the smallest useful reproduction. Broaden or repeat checks only for relevant changes, failures or unresolved risks. If a check is unavailable, use the strongest safe alternative and explain what remains unverified.
- Before handoff, compare the actual diff and outcomes with the request and later decisions. Finish missing work in scope. Report results, material choices and their effects, evidence, limitations and any rollout order, including important outcomes previously mentioned only in progress updates.
- In a shared or changing checkout, recheck the branch, relevant changes and target revision before staging, switching branches or releasing. Preserve unrelated work and verify which changes the release includes.
- At handoff after a commit, push, or merge, give the checkout path, branch, working tree status (including untracked files), and commits ahead of or behind a freshly verified `origin/main`. If only a cached ref is available, say so. Distinguish a verified push from a merged PR and check the main checkout after merging. For each extra worktree used by the task, report its path, measured size, and whether any unmerged work, local files, or ongoing use prevent cleanup. If already removed, report that outcome.

## Topic Rules and Maintenance

Before inspecting or editing implementation, use the table to load the rules for the responsibilities involved, including work outside the listed paths. Claude Code also uses `paths` for automatic loading. Reuse unchanged rules in context and load newly relevant ones as scope changes. Report routing gaps and fix them when rule maintenance is in scope.

| Task scope | Rule |
| --- | --- |
| HTTP handlers and shared request/response contracts | [api-routes.md](.claude/rules/api-routes.md) |
| React pages, components, and styles | [frontend-components.md](.claude/rules/frontend-components.md) |
| Hooks and shared client state | [react-hooks.md](.claude/rules/react-hooks.md) |
| Server services, privileged access, private storage | [server-services.md](.claude/rules/server-services.md) |
| Localized messages, UI copy, user-facing errors and locale configuration in any module | [localization.md](.claude/rules/localization.md) |
| Supabase products, including schema, clients, Auth, Realtime, Storage, and privileged scripts | [supabase.md](.claude/rules/supabase.md) |
| Single-song and medley normalization, scoring, search, Lean proofs and Worker/WASM delivery | [medley.md](.claude/rules/medley.md) |

Keep durable guidance here and focused constraints in topic rules. Maintain contracts in their owning repository. When responsibilities change, reconcile the affected contract, operating instructions and rollout status with the producer, consumers and dated verification records. Preserve historical reports as dated evidence. Remove duplicate or obsolete guidance and keep `.claude/CLAUDE.md` as a short import.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
