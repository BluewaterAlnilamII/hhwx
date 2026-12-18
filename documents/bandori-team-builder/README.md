# Bandori Team Builder

Chinese version: [README.zh-CN.md](README.zh-CN.md)

HHWX provides two team builders for Bandori:

- the **single-song team builder** selects one five-card team for one song and can optimize score or supported event-point targets;
- the **medley team builder** selects three five-card teams for three ordered songs, with one shared area-item configuration, and proves the best total average score when the search finishes successfully.

Both calculators start from an HHWX game profile and Bandori master/chart data. They share the medley normalization, parameter and exact-window foundations and ship in one Rust/WASM package. Both use weighted skill orders and queued activations. Medley settles each song separately and maximizes the sum over three disjoint teams. [Global optimality proof](medley-search.md#86-machine-checked-global-optimum)

The exact-search guarantee is conditional: `exact` proves the optimum within the validated normalized input and the documented scoring rules; `incomplete` reports only the best solution found so far, if any. It does not independently certify the upstream data or unmodeled game mechanics.

## Reading order

For the single-song calculator, read [Single-Song Team Builder Algorithm](single-song-algorithm.md).

In **Park** mode, the single-song team builder finds a route to an exact cumulative event Pt total. Read the [parking guide](score-control.md) for the controls, search rules and acceptance checks, and the [requirements draft](score-control-requirements.md) for the original trade-offs and examples.

For the medley calculator, read:

1. [Medley Rules and Scoring](medley-foundation.md) for user-visible behavior, inputs, parameter calculation, chart normalization and exact scoring;
2. [Medley Exact Search](medley-search.md) for the search space, upper bounds, pruning proof, failure semantics and resource model;
3. [Medley Testing and Verification](medley-testing.md) for repository checks and the optional private real-profile regression suite.

The Rust crate READMEs provide shorter implementation-level entry points:

- [`bandori-medley-model`](../../crates/bandori-medley-model/README.md) defines the normalized fixed-team scoring contract;
- [`bandori-medley-reference`](../../crates/bandori-medley-reference/README.md) is the deliberately direct reference scorer;
- [`bandori-medley-search`](../../crates/bandori-medley-search/README.md) owns exact roster search and result hydration.

## Core terms

- **Master card ID** identifies a card definition in Bandori master data.
- **Physical card instance** is one usable card in the normalized roster. The same physical instance cannot appear in two medley teams.
- **Character uniqueness** means that the five cards in one team must belong to five different characters. Different cards of one character may still be used in different medley teams.
- **Leader** is one member selected to activate again at the sixth skill trigger. In normalized medley output, the leader is member index two.
- **Area configuration** is one legal, owned combination of band, attribute and parameter area items. One selected configuration applies to all three medley teams.
- **Exact result** means every legal alternative was either evaluated or eliminated by a proved-safe bound. It is a statement about search completeness, not merely a high score.
- **Incomplete result** means a controlled search-time stop such as timeout, cancellation, search-storage pressure or internal arithmetic/invariant failure ended the proof. A best-so-far team may still be displayed, but it is not certified optimal. Input or hydration failures are request errors instead.
- **Retained candidates** in a completed single-song search are the global top N distinct five-card rosters for the selected objective (N = 1–50), or all qualifying rosters if fewer exist. Medley search retains up to ten encountered solutions for display and maximum-score hydration and proves first place.

## Medley data flow

```text
HHWX profile + Bandori masters + three charts + event settings
    -> TypeScript validation and normalization
    -> versioned Rust search input
    -> exact Rust search compiled to WebAssembly
    -> hydration of retained complete solutions
    -> Web Worker progress and final result
    -> Team Builder page
```

The frontend supplies the selected profile, temporary-card and card-preference settings, three songs in fixed order, event settings, PERFECT rate and a time limit. The Worker obtains the required master and chart records. The frontend does not supply teams, leaders or the winning area configuration; those are search results. The Web Worker keeps the expensive search off the browser's main thread and controls timeout and progress publication.

## Browser preferences

The selected profile is remembered locally per signed-in HHWX account, using its source and ID. Reloading the available profiles preserves a valid current selection, then tries the saved selection, then the first cloud or local profile. An unavailable profile is never restored solely from storage.

Live type and chart difficulty remember explicit user choices. Activity restrictions and missing chart difficulties only change the effective input; they do not overwrite those preferences. Medley retains a separate preferred difficulty for each song slot. The UI, chart preloading and search requests use the same effective values.

Co-op skill-condition switches default to enabled; existing explicit on/off choices are preserved. Search targets, result counts, time limits, result-page Live Boost/CP/rank/outcome selections and temporary cards are not persisted. These frontend preference rules do not change scoring or search algorithms.

Park mode stores both Boost permissions and the VS settlement rank with the existing Live preferences. They apply across profiles in the same browser. The defaults allow Boosts for the manual approach, disable them for the Auto finish and assume fourth place in VS. An event without Auto Live or a zero allowance restricts the current search and preserves the saved choice. Reloading starts in Maximize with current Pt at zero, an empty target and no saved route.

The remaining Auto Live count is scoped to the signed-in HHWX account, profile source and ID, and server. Within the same game day it restores the last valid entry (0–100). Planning a route does not spend the allowance. The count returns to 10 on the next game day, even if the page stays open. CN and TW reset at 04:00 UTC+8, JP at 04:00 UTC+9 and EN at 08:00 UTC. [Regional settings](score-control-requirements.md) · [Official EN FAQ](https://bang-dream-gbp-en.bushiroad.com/faq/)

Run `node --test tests/bandori-team-builder-preferences.test.mjs` for focused preference and loading-race checks.

## Source map

- [`src/lib/bandori/team-builder/`](../../src/lib/bandori/team-builder) implements the single-song calculator.
- [`src/lib/bandori/medley-foundation/`](../../src/lib/bandori/medley-foundation) converts HHWX profile and master data into the normalized medley contracts.
- [`crates/bandori-medley-model/`](../../crates/bandori-medley-model) validates fixed-team scoring inputs.
- [`crates/bandori-medley-reference/`](../../crates/bandori-medley-reference) provides the direct 120-order reference calculation used for scoring checks.
- [`crates/bandori-medley-search/`](../../crates/bandori-medley-search) implements production scoring, exact search, diagnostics and result hydration.
- [`crates/bandori-medley-wasm/`](../../crates/bandori-medley-wasm) exposes search and hydration to the browser.
- [`team-search-worker.ts`](../../src/app/%5Blocale%5D/bandori/teambuilder/team-search-worker.ts) loads the WebAssembly package and maps results into the frontend contract.

## Verification quick start

The checks below use only files tracked by this repository:

```bash
npm run test:medley-foundation:source
npm run test:medley-foundation:binding
npm run test:medley-foundation
npm run check:medley-foundation:wasm
```

Run `npm run build:medley-foundation:wasm` after changing Rust code that ships to the browser. This requires a `wasm-bindgen-cli` version matching the locked Rust crate. The normal Next.js build consumes the committed WebAssembly artifact but does not regenerate or execute it; browser runtime verification remains a separate release check.

Private profiles, historical score reports and run-specific benchmark output remain under ignored `temp/` paths. They supplement the portable checks but are not required to understand the product contract or review the correctness proof.

The local parking regression pack is in `temp/score-control-fixtures/2026-11-27/` in the main checkout. It contains ten anonymized CN profiles, pinned master data and charts, and ten scenarios in `scenarios.json`. From the repository root, run `node --import tsx temp/score-control-fixtures/2026-11-27/verify.mjs` to replay the reference teams and check their Pt totals offline. The pack's README explains how to use the same inputs to test the route planner.
