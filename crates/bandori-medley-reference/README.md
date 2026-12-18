# Bandori medley reference scorer

`bandori-medley-reference` is the deliberately direct scorer used to check the optimized production scorer. It accepts the fixed-team model from `bandori-medley-model`; it does not generate teams or prune candidates.

For each song, the reference enumerates the 1,024 shuffle paths, groups them into 96 reachable orders and replays the six queued skills note by note. It returns per-order scores and weights, combo offsets and binary64 traces.

PERFECT rate enters the deterministic judgment and skill multipliers before the two note-score floors. Each song uses an integer weighted numerator and floor division by 1,024 before conversion and addition.

The reference contains no roster enumeration, ranking, upper bounds, memory budget, timeout or partial-result behavior. The full formula and compatibility boundary is documented in [Bandori Medley Team Builder: Rules and Scoring](../../documents/bandori-team-builder/medley-foundation.md).
