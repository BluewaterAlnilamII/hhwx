# Bandori Medley Testing and Verification

Chinese version: [medley-testing.zh-CN.md](medley-testing.zh-CN.md)

## 1. What the tests establish

The medley calculator has three separate correctness questions:

1. **Input and scoring:** does an HHWX profile plus current master/chart data become the intended card parameters, skills, notes and exact team score?
2. **Search completeness:** does the optimized search return the same optimum as exhaustive enumeration, and can every pruning decision be justified by a safe upper bound?
3. **Browser delivery:** does the Web Worker run the current WebAssembly artifact and preserve progress, timeout, incomplete-result and hydration behavior?

No single benchmark answers all three. A high score does not prove scoring correctness because an overcounting bug can also raise a result. Matching a historical score does not prove optimality because the historical search may itself have been incomplete. Finishing quickly does not prove that a bound was safe.

## 2. Portable repository checks

These checks use only tracked files and are available to every contributor after installing the repository dependencies and Rust toolchain. Select checks for the affected correctness boundaries; this list is not an instruction to run every check for every edit. Test/reference-only Rust edits do not automatically trigger WASM checks, and prose-only edits need documentation review.

### Lean proof checks

With Lean and Lake available, run the following from the repository root. The medley package uses the neighboring single-song package by relative path. Both pin Lean 4.19.0.

```sh
cd proofs/bandori-medley
lake build
cd ../bandori-single
lake build
```

The first build checks [global optimality](medley-search.md#86-machine-checked-global-optimum) and the [kernel examples](../../proofs/bandori-medley/Medley/Checks.lean). The second checks the full single-song theorem when shared definitions change. The [medley workflow](../../.github/workflows/bandori-medley-proofs.yml) builds the medley package on pull requests and pushes to `main` affecting either proof package. Both builds treat warnings as errors. Review the theorem statement and the assumptions supplied by the implementation whenever the scoring or pruning rules change. Use the independent Rust and WASM checks below to test that correspondence.

### TypeScript source normalization

```bash
npm run test:medley-foundation:source
```

The focused Node test suite covers profile decoding, character bonuses, card parameters, area items, event parameters, skill normalization, chart conversion, fixed-team evaluation, search-input construction and the frontend-facing source contract. Its fixtures are deliberately small so a failed rule can be isolated without running a large search.

Chart cases assert both valid note/timing output and fail-closed behavior: malformed recognized notes, Long/Slide endpoints or BPM entries must report their original field path. A damaged ordinary note with six intact triggers is rejected by both source entry points. Hidden middle nodes, property-presence triggers and numeric strings retain their documented behavior.

### Single-song rules in the shared package

`npm run test:team-builder` executes the committed single-song WASM binding against independent weighted-order/formation and note-by-note enumeration. Its public fixtures cover:

- All 15 page-legal event/live combinations, both API targets and formula versions 0/1/2 (90 cases), including room and Free Live for both VS and Festival. Raw bonus data is checked through parameter, point-rate and support-power normalization before exhaustive team/formation comparison; the retained TypeScript Pt functions serve as the independent reference for Rust event formulas.
- Cooperative expected and peak formations, reachable maximum, emitted order, tied probability and room score, enumerating all 120 room orders for each of the five encore actors; identical skills also require a probability of 120/120.
- Every Live Boost, challenge CP, placement and festival win/lose display option, with an independent formula reference and threshold-adjacent scores.
- A complete five-card mission support team, alternate cards of the same character, exclusions, a feasible power constraint and a case where preserving support power changes the winning main team.
- Regional fallback, independent external skill conditions, simultaneous notes, inclusive skill ends, stop/error paths and infeasibility.

The JavaScript note oracle uses no area items; `single.rs` tests cover multiple area configurations and compare complete search and every partial upper bound with exhaustive completions. These small fixtures do not establish full-profile performance or current-client randomization across all regions. See [Single-Song Team Builder](single-song-algorithm.md) for the separate model/version contract.

### Rust formatting, linting and tests

```bash
npm run format:medley-foundation
npm run lint:medley-foundation
npm run test:medley-foundation
npm run check:medley-foundation:wasm
```

`test:medley-foundation` runs the locked Rust workspace tests. The important evidence includes:

- fixed-input JSON validation;
- production scores agree with the independent 96-order weighted replay,
- tiny exact searches compared with an independent exhaustive reference calculation;
- individual and joint upper bounds checked against every legal tiny completion;
- forward/backward conditional values checked against exhaustive residual assignment;
- physical-card conflicts, character uniqueness, required characters and stable ties;
- exact local-join parity across scan and indexed implementations;
- strict cuts that retain equality;
- zero search-storage budget returning `incomplete`, stop-control reason preservation, strict input validation and hydration score-disagreement handling.

The portable evidence is organized as follows:

| Claim under test | Test source | Concrete check |
| --- | --- | --- |
| Profile, parameter, skill, chart and source-request normalization | [`tests/bandori-medley-*.test.mjs`](../../tests) | Exercises the public TypeScript builders from HHWX-shaped source data through normalized fixed-team and search requests. |
| Versioned Rust input contract | [`json_contract.rs`](../../crates/bandori-medley-model/tests/json_contract.rs) | Accepts the committed valid fixture and rejects an unknown JSON field with `DECODE_FAILED`. |
| Committed JavaScript/WASM binding | [`bandori-medley-wasm.test.mjs`](../../tests/bandori-medley-wasm.test.mjs) | Checks the public fixture's score and deterministic teams, hydration and callbacks; preserves early-stop reasons and best-so-far status, proves a small infeasible case and rejects an unknown scoring-rule version. |
| Optimized scoring equals the direct weighted calculation | [`exact_score.rs`](../../crates/bandori-medley-search/src/exact_score.rs) | `production_song_scores_match_reference_bits`, `score_range_matches_every_reachable_reference_order` and the queue/probability case compare both implementations. |
| Search matches complete enumeration on the retained finite spaces | [`tiny_exact_search.rs`](../../crates/bandori-medley-search/tests/tiny_exact_search.rs) | `tiny_search_matches_the_independent_exhaustive_reference_across_memory_budgets` covers the symmetric five-character case. `tiny_search_matches_the_reference_when_characters_and_cards_can_be_unused` covers six eligible characters, an unused eligible card, different omitted characters by team, and an excluded high-value card. Both compare the exact score and deterministic tie representative. |
| Bounds and deductions remain safe | [`fast_upper.rs`](../../crates/bandori-medley-search/src/fast_upper.rs), [`joint_upper.rs`](../../crates/bandori-medley-search/src/joint_upper.rs), [`search.rs`](../../crates/bandori-medley-search/src/search.rs) | Exhaustive tiny completions cover individual bounds, forward/backward joint bounds and occupancy modes; focused cases cover projected singleton closure and indexed/scan join parity. |
| Failure paths preserve distinct outcomes | [`control.rs`](../../crates/bandori-medley-search/src/control.rs), [`validation.rs`](../../crates/bandori-medley-search/src/validation.rs), [`hydration.rs`](../../crates/bandori-medley-search/src/hydration.rs), [`tiny_exact_search.rs`](../../crates/bandori-medley-search/tests/tiny_exact_search.rs) | A zero storage budget returns `incomplete`; control preserves `TimedOut`; invalid requests and hydration score disagreements return errors rather than a false `exact`. |

### WebAssembly artifact

Run the committed package directly in Node, using only the public source fixture:

```bash
npm run test:medley-foundation:binding
```

The mixed-duration fixture enumerates all 120 placements per returned team and replays all 1,024 paths per placement. It checks both formations, their expectations, the selected minimum, the reachable maximum and both path counts. It also replays the displayed activation order with the peak formation’s center leader as the encore. The native bound tests also cover dense queues, growth saturation at 100 notes and the interval fallback for large start sets.

CI runs this command after source normalization tests. It initializes the tracked `.wasm` through the tracked generated JavaScript binding, constructs the request through `buildMedleySearchInput`, and checks exact scores and canonical teams at two storage budgets, hydrated score ranges and orders, strict incumbent callbacks, search-finished notification, timeout/cancellation, zero budget, best-so-far hydration, no legal assignment and `UNSUPPORTED_RULES`. The expected public-fixture scores are also retained independently in the direct Rust reference scorer. This is a binding regression check, not an exhaustive proof or a byte-for-byte source/artifact identity check.

When shipped Rust behavior or its build inputs change, regenerate the committed package:

```bash
npm run build:medley-foundation:wasm
```

The command requires a `wasm-bindgen-cli` version matching the workspace's locked `wasm-bindgen` crate. Verify affected TypeScript contracts and the generated browser binding. Reuse passed Rust checks when the Rust source, dependencies, configuration, and toolchain are unchanged; generation alone does not require repeating them. The ordinary Next.js build consumes `src/lib/bandori/medley-wasm/pkg/` but does not regenerate or execute it, so testing only native Rust code can leave the browser on an older solver.

For a release-oriented application check, also run:

```bash
npm run typecheck
npm run lint
npm run build
```

The Node binding test does not run the real Web Worker, its progress throttling, or the page. Before release, manually start the application, run a retained medley case through the Team Builder page, and confirm that search progress, terminal status and hydrated results appear. Record this as a manual check rather than claiming it was covered by the binding test, `cargo check` or `next build`.

## 3. What a scoring test should compare

The fixed-team path separates score verification from search. A useful scoring case records:

- the source profile and its gameplay server;
- the exact card, character, skill, area-item, event, song and chart records used;
- the three ordered song IDs and difficulties;
- PERFECT rate;
- selected cards, leader positions and area-item IDs;
- calculated card, area-item and event parameters;
- normalized notes and skill triggers;
- per-song and medley scores;
- scoring schema and rules versions.

The direct reference implementation evaluates all 96 reachable orders with queue timing and path weights note by note. Production scoring uses the algebraic reduction documented in [Medley Rules and Scoring](medley-foundation.md). Their agreement checks the optimized score path without assuming that two copies of the same optimization are correct.

For cross-version performance runs use `node --import tsx scripts/compare-bandori-medley-search.mjs --all-profiles --performance`. Add `--case 1703-event-260` to isolate one case. This mode reports completion without treating historical scores under a different rule version as thresholds. Retain the source hashes and compare all inputs apart from the rule identifier.

The two Rust scorers intentionally share one normalized note input, so their agreement cannot independently detect a TypeScript chart-normalization error. Cover that boundary with a retained raw-chart fixture whose expected scoring notes, triggers and anchored times are asserted directly; scorer parity then checks the calculation performed on that normalized input.

## 4. What an exact-search test should compare

On a tiny roster, an independent exhaustive calculation is the clearest reference: enumerate every legal area configuration, every legal five-character team from the non-excluded physical cards, every conflict-free assignment of three such teams, and all 120 placements per team including the leader. Then compare its complete optimum and tie representative with optimized search. The reference code must not call the optimized search's candidate generator, upper bounds, deductions, or local joins.

The retained five-character case makes every card necessary and stresses cross-team competition. The six-character case additionally forces the reference and optimized search to leave one eligible card unused, omit different characters from different teams, and ignore an excluded card whose deliberately high value would otherwise win. Running both cases under different memory budgets checks distinct search shapes without treating either finite fixture as proof by itself for every possible roster.

Bound-specific tests make failures easier to diagnose. For a partial state, enumerate every legal completion and verify:

```text
reported upper bound >= maximum exact completion score
```

The check must include equality cases because the production search prunes only when an upper bound is strictly below the incumbent. Conditional destination and occupancy bounds require the same comparison after applying the stated condition.

Changing memory limits, cache capacity, branch order or heuristic proposals must not change an `exact` score or its deterministic tie representative. Those settings may change runtime, diagnostics and whether a time-limited run finishes.

## 5. Optional real-profile regression

HHWX maintainers may also use an ignored archive under `temp/medley-regression-fixtures/`. It contains private profiles, cached master/chart records, historical reports, normalized inputs and run outputs. These files may contain account data and must not be committed or published.

For a single-song change, run representative medley cases when a specific regression risk remains. Reserve the full 80-case medley comparison for changes to medley or its shared logic or delivery path, evidence of a medley regression, or an explicit request. Use identical inputs and search budgets to compare the best result, stable ties, exact or incomplete status and hydration of retained teams. Measure medley runtime when the change presents a performance risk.

The small opt-in acceptance entry is:

```powershell
$env:HHWX_MEDLEY_ACCEPTANCE_ROOT='<private fixture package>'
npm run accept:medley-search:real
```

Without `HHWX_MEDLEY_ACCEPTANCE_ROOT`, the script reports that the private check was skipped. A skipped private check is not a failure of the portable test suite, but it is also not evidence that the real-profile case ran.

The larger local comparison runner reads `temp/medley-regression-fixtures/manifest.json`:

```bash
node --import tsx scripts/compare-bandori-medley-search.mjs --case 119-no-event
node --import tsx scripts/compare-bandori-medley-search.mjs --remaining
node --import tsx scripts/compare-bandori-medley-search.mjs --completed-profiles
node --import tsx scripts/compare-bandori-medley-search.mjs --high-pressure
node --import tsx scripts/compare-bandori-medley-search.mjs --all-profiles
```

These commands are maintainer tools, not portable project checks. Diagnostic overrides are accepted only with `--diagnose`; they measure alternative thresholds and do not change production defaults.

## 6. Historical comparison rules

A historical score may be compared only when the archived profile and all recorded request settings agree: song IDs and order, difficulties, PERFECT rate and event settings. A profile label is not a payload version, and a directory name such as `main` or `dev` is not proof of the commit that produced a report.

Many older reports did not preserve their source commit or hashes of the master and chart data used. Such a score is a regression target under the explicitly recorded snapshot assumption; it does not prove that the old and new runs used byte-identical input. Reports must distinguish:

- **proved:** supported by retained payloads, settings, hashes and current output;
- **assumed:** required because older provenance is incomplete;
- **unrecoverable:** cannot be reconstructed from retained evidence.

For a same-input regression target, the current search passes the score check when it finds a score no lower than the retained reference. It passes the exactness check only when it returns `exact`. Those are separate statements: reaching a reference score during an incomplete run does not prove the global optimum.

## 7. Run artifacts

Private runs write `run.json`, `summary.json` and per-scene inputs, outputs and results below `temp/medley-regression-fixtures/runs/<timestamp>/`. A useful run record includes:

- source commit and dirty diff;
- runtime and search limits;
- profile payload and normalized-input hashes;
- hashes of every master/chart file actually used;
- full result and terminal status;
- elapsed time, time to best score and hydration time;
- sampled process working set when collection is enabled;
- budget-accounted peak search storage.

Run-specific tables and interpretations belong beside those ignored artifacts. Stable public documentation records the method and meaning of the fields, not the latest machine-specific measurements.
