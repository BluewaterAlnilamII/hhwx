# Bandori medley exact search

`bandori-medley-search` validates a normalized roster, scores complete teams, exhaustively searches legal three-team assignments and hydrates the retained result candidates. It depends on `bandori-medley-model`; `bandori-medley-reference` remains a development-only scorer used for independent checks.

## Input and output

The normalized input contains owned physical cards, hard-exclusion flags, card and event parameters, four resolved whole-team skill contexts, owned area-item rows, every legal shared area configuration and exactly three ordered normalized songs. Teams, leaders and the winning area configuration are outputs rather than caller selections. Member index two is the leader.

Area-item IDs preserve their supplied calculation order. Power uses ascending instance IDs with the leader moved to index two. Results retain the optimal placement for the weighted shuffle. Validation does not silently sort or repair malformed input. The Rust schema accepts one unique empty selected-item configuration; the source adapter generates a wholly empty configuration only when all three categories lack usable owned items. A category with no usable owned item contributes no selection; each other category still contributes one.

The terminal result is either:

- `exact`, after every legal range has been evaluated or safely pruned; or
- `incomplete`, with a controlled reason and any available diagnostic best-so-far solutions.

The discovered list contains at most ten complete solutions encountered during search and is not a proved global top ten. `hydrate_medley_search_solutions` replays each selected formation and compares all legal formations of the same five cards after search stops. It reports the selected minimum and mean, the reachable maximum, its lineup and activation order, and both formations’ probabilities of reaching it.

## Scoring and search

Production scoring schedules queued activations and optimizes the five seats. Each weighted song expectation is floored before comparison and addition. The independent reference checks the scores and the returned placements.

Search combines single-team upper bounds, a joint three-team allocation bound, forward/backward conditional tables, reversible card destinations and exact enumeration of small residual blocks. Numeric uncertainty or insufficient optimization memory disables the affected pruning work rather than removing a candidate. Tiny searches are checked against an independent exhaustive reference calculation.

The configured storage budget covers local rows and indexes, score-cache capacity, joint workspace reservations and live conditional tables. Input/model data, ranked single-team indexes, traversal state and chart-sized scorer scratch are accounted separately. Exhaustive correctness does not depend on any cache entry surviving.

The browser binding in `bandori-medley-wasm` runs search, reports strict incumbent improvements and hydrates the retained solutions. The Team Builder Web Worker owns the deadline, progress throttling and mapping to frontend display objects.

See [Bandori Medley Exact Search](../../documents/bandori-team-builder/medley-search.md) for the full proof and [Bandori Medley Testing and Verification](../../documents/bandori-team-builder/medley-testing.md) for runnable checks and private-regression boundaries.

## Single-song mode

`single.rs`, `single_score.rs`, `single_upper.rs` and `single_event.rs` add one-team search to the same package. They share roster validation, canonical leader-parameter arithmetic and `exact_score.rs`; weighted formation expectations, the 0.75-second queued activation model, single combo/Fever and event objectives are mode-specific. The medley v4 three-song model remains unchanged. See [Single-Song Team Builder](../../documents/bandori-team-builder/single-song-algorithm.md) for contracts, the alignment audit and proof boundaries.
