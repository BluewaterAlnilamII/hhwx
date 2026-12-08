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

- Before choosing an implementation, describe in one sentence what the user is trying to do, which difficulty the change removes, and how they can tell it worked. Use that same scenario to set the scope, judge design choices, and verify the result. Extend a shared behavior to another flow when its users need the same outcome. A shared name, appearance, or component is a reason to inspect a caller and does not by itself justify changing it.
- Start an audit with the requested behavior and its governing contract. When reviewing a diff, first ask what part of the requested outcome or its prerequisites depends on each change. Compare the original and changed behavior in the user's scenario before attributing a regression to the change. For each finding, explain the expected outcome, its basis, and the concrete consequence of the deviation.
- Prioritize findings by their impact on actual use. Check that a proposed fix preserves ordinary workflows before recommending it. Omit hypothetical improvements that depend on inventing a product requirement. An audit can conclude that the checked behavior is sound.
- When the user illustrates a broader problem with an example, return to the original question. Investigate other aspects that could independently change the answer, including those with different causes. Honor explicit limits on scope.
- Read the contract for the affected behavior and trace its callers. For a new capability, look for an existing flow with the same responsibility and comparable inputs and outputs. Reuse the applicable flow and shared code. Ground any difference in a requirement or a constraint.
- Distinguish the user's requirements from your proposed approach. If a local improvement passes its own check while the user's task still fails, revisit the approach before adding exceptions. Explain any resulting change to the expected experience.
- Scale planning to the task: small, clear fixes need no separate plan document. For substantial changes, keep scope, reference paths, intended behavior differences, open decisions, and acceptance evidence in the existing task plan or discussion. Update it when requirements change, remove superseded tasks, and preserve those decisions when handing off or resuming work.

## Implementation

- After understanding the flow, reuse suitable existing code, standard-library/platform features, and installed packages before adding code. Fix the common cause; add abstractions or files only for clear responsibilities or meaningful reuse. Minimize changes to behavior, configuration, dependencies, persistent state, and maintenance obligations as well as the diff.
- Preserve the established Next.js App Router architecture. Keep shared domain, fetching/cache, and compatibility policies at their owning boundaries. Small local helpers may stay local; a pure function does not automatically need a new module. Keep expensive browser computation off the main thread.
- Follow the language's idioms and nearby naming conventions. Project-owned TypeScript domain/API fields use camelCase; SQL identifiers and database rows use snake_case. Map at the service boundary, preserving registered wire contracts. Do not rename unrelated legacy code to enforce style.
- Choose mature components or dependencies when they materially improve correctness, accessibility, performance, or maintenance. Explain a new runtime dependency or replacement before adding it if that decision is not already authorized. Use npm to update the manifest and lockfile together, keep tooling in devDependencies, and avoid unrelated dependency churn.
- Implement each shared decision once at the boundary that owns it. Keep genuine differences with the code responsible for them. When a fix starts to require exceptions across callers, revisit which callers belong together and who owns the decision before adding another branch. Add options, validation, retries, or fallbacks only for a concrete requirement or failure mode. Reuse established guarantees while preserving trust-boundary validation, authorization, data integrity, recovery, and accessibility. Avoid speculative configuration, broad formatting, structural migrations, and commentary that merely restates code.

## Communication

- **Start with what the reader needs to know.** Answer the user's question in terms of their original goal. Connect each material change or finding to that answer and the evidence for it. Give each paragraph one main idea and keep the background, causal links, conditions, and examples the reader needs.
- **Use familiar words and concrete actions.** Say who does what, why, and what follows. Explain necessary terms through the task at hand. Place evidence and uncertainty beside the claim they qualify. Use code, paths, lists, and tables where they help the reader follow the explanation.
- **Explain a process in the order it happens.** Give its purpose, name who acts at each stage, and explain how the result reaches the next stage. When paths diverge, state what determines the path and how the outcome changes.
- **Keep follow-up explanations focused.** Build on what the user already knows. Clarify the disputed wording or apply the requested correction. Revisit the whole explanation when the user asks or the correction changes the overall conclusion.
- **Check the point the user challenges.** Show what supports the answer. If it was wrong, correct the specific claim and any conclusions that depended on it. Treat a question as a request to check your reasoning. Attribute a decision to the user only when they actually made it.

## Verification and Handoff

- Before handing off, reread the request and its clarifications. Check whether the result answers the user's question or lets them complete their task. Match the scope of each conclusion to the evidence, and finish any missing work within scope. Explain how any remaining gap limits the answer.
- Verify the outcome from the user's starting state, through their action, to the result they can observe. An internal check supports only the part of that sequence it exercises. For alignment work, compare results with the reference under comparable conditions. Resolve unexpected differences and check affected callers, including the relevant authorization, compatibility, primary and fallback paths. Keep useful test assertions.
- Run typecheck for TypeScript behavior or shared-type changes, and applicable lint/build checks when build inputs or application integration are affected. Prose/rule-only changes need diff, link, path/import, and bilingual review, not application tests or builds. Required CI checks still apply.
- Reuse existing tests. Add a focused runnable regression check when meaningful changed behavior is otherwise unprotected; ordinary prose, naming, or CSS edits do not automatically need new tests. Prefer observable behavior over assertions tied to incidental source text or class strings.
- Run checks after a coherent batch of edits and reuse successful local or CI evidence when the relevant code, dependencies, configuration, and environment are equivalent. Once necessary checks pass, stop; rerun or broaden only for new changes, failures, or an unresolved risk. Performance claims need measurements suited to the claim, not an automatic full benchmark campaign.
- Report unavailable verification and use the strongest safe available check. Static inspection, builds, and manual UI checks prove only what they actually exercise.
- Lead with the outcome and any choice you made that materially affects the user or a caller. Explain the consequence, what you verified, and any remaining uncertainty. Include rollout steps when relevant.
- At handoff after a commit, push, or merge, give the checkout path, branch, working tree status (including untracked files), and commits ahead of or behind a freshly verified `origin/main`. If only a cached ref is available, say so. Distinguish a verified push from a merged PR and check the main checkout after merging. For each extra worktree used by the task, report its path, measured size, and whether any unmerged work, local files, or ongoing use prevent cleanup. If already removed, report that outcome.

## Topic Rules and Maintenance

Before inspecting or editing implementation, Codex and Claude Code load the rules matching the task's responsibilities or file paths, including existing files outside the globs. Claude Code also uses `paths` for automatic loading. Reuse unchanged rule contents while available in context; reread after changes or loss from context. On scope expansion, load newly relevant rules and correct path gaps without enumerating every caller.

| Task scope | Rule |
| --- | --- |
| HTTP handlers and shared request/response contracts | [api-routes.md](.claude/rules/api-routes.md) |
| React pages, components, and styles | [frontend-components.md](.claude/rules/frontend-components.md) |
| Hooks and shared client state | [react-hooks.md](.claude/rules/react-hooks.md) |
| Server services, privileged access, private storage | [server-services.md](.claude/rules/server-services.md) |
| Localized messages, UI copy, locale configuration | [localization.md](.claude/rules/localization.md) |
| Supabase products, including schema, clients, Auth, Realtime, Storage, and privileged scripts | [supabase.md](.claude/rules/supabase.md) |
| Medley normalization, scoring, search, Worker/WASM delivery | [medley.md](.claude/rules/medley.md) |

Keep durable Agent instructions here and path-specific constraints in topic rules. Contracts belong to their owning repository; distinguish accepted contracts, current implementation, and proposals rather than turning an investigation into policy. Consult relevant CONTRIBUTING/setup procedures as needed, without requiring whole-document loading. Delete obsolete, duplicate, or inferable guidance; keep `.claude/CLAUDE.md` as a short import, not a duplicate rulebook.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
