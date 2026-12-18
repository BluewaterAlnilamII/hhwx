# Bandori Medley Exact Search

Chinese version: [medley-search.zh-CN.md](medley-search.zh-CN.md)

Medley and [single-song](single-song-algorithm.md) share the solo shuffle and skill queue. Medley has its own combo progression, per-song settlement and cross-team constraints.

## Abstract

This document specifies the exact search, states the invariants on which pruning depends, and proves why a completed run cannot omit a better legal medley. Read [the scoring and product contract](medley-foundation.md) first; it defines the cards, songs, area configurations, score function and terminal result states used here.

The search considers every legal shared area-item configuration and every legal assignment of fifteen physical cards to three fixed song slots. Its practical core is a branch-and-bound search with two safe score relaxations: an individual-team bound and a joint three-team allocation bound that additionally models competition for physical cards. The engine keeps the smaller valid whole-range bound. Small residual products are closed by exact enumeration. Heuristics affect only traversal order and the quality of the incumbent. They never remove a candidate.

The input and exact scoring contract is defined by [the foundation document](medley-foundation.md). Every finite pruning value must be an upper bound on that scorer. A mismatch between a claimed bound and exact scoring is an error: the optimization must fail open or be corrected rather than changing score semantics to fit it.

The corresponding implementation is intentionally split by responsibility: `exact_score.rs` and `candidate.rs` settle complete teams; `fast_upper.rs` and `upper_bound.rs` construct single-team numeric bounds; `joint_upper.rs` solves the relaxed three-team allocation; `search.rs` owns the exhaustive partition, reversible state, local joins, and terminal status. These files are under `crates/bandori-medley-search/src/`.

## How the search works

The search is branch and bound. When a legal medley exists and the run reaches its warm start, it scores one as the **incumbent**, then divides the remaining legal assignments into smaller ranges. If complete feasibility enumeration finds no assignment, the run can instead prove that no legal medley exists. For each searchable range the engine calculates an optimistic score that is guaranteed not to be lower than the best real completion in that range.

If the incumbent is 9,100,000 and a range has a proved upper bound of 9,099,999, that whole range can be discarded. If the bound is 9,100,000, the range remains searchable because an equal score might contain the deterministic tie winner. An unknown or numerically unsafe bound also remains searchable.

A single-team bound asks how strong one unfinished team could become while temporarily ignoring some competition from the other teams. The joint bound additionally allocates the remaining character groups across all three teams at once, so one physical card cannot optimistically supply several teams. Because the two relaxations differ in other ways, neither is assumed to be numerically tighter in every node; the engine combines them with inherited whole-range bounds by taking the minimum. When only a small residual combination remains, the engine stops estimating and enumerates that block exactly. Heuristics choose which branch to visit first and can improve the incumbent earlier, but they never delete a candidate.

The rest of this document defines the represented search space, derives both bounds, describes exact residual enumeration, and then combines those facts into the final correctness proof.

The control flow below omits caches and traversal hints. Every phase honors controlled stops; only exhaustion can certify the result.

```text
validate input; prove feasibility or return exact(best = null)
prepare songs and configuration bounds; score legal warm-start proposals
for each configuration not strictly below the incumbent:
  push its root range
  while a range remains:
    if stopped: return incomplete(reason, bestSoFar)
    restore its domain; settle complete teams and refresh safe bounds
    if infeasible or upper < incumbent: continue
    if exact local enumeration closes the range: continue
    if forced-singleton closure changes the range: restart its analysis
    calculate/update joint bounds and apply proved conditional deductions
    if deductions change the range: restart its analysis
    push every feasible ownership child, or the complete prefix partition
return exact(best)
```

The binding then hydrates retained candidates and rejects delivery if scores disagree.

## Implementation map

The table links each part of the argument to the code that carries it out.

| Responsibility | Main implementation | How it realizes the design |
| --- | --- | --- |
| Normalized search request | [`search-source.ts`](../../src/lib/bandori/medley-foundation/search-source.ts) `buildMedleySearchInput`; [`validation.rs`](../../crates/bandori-medley-search/src/validation.rs) | TypeScript constructs the finite roster, songs and area configurations; Rust validates the versioned request before search. |
| Exact complete-candidate score | [`exact_score.rs`](../../crates/bandori-medley-search/src/exact_score.rs) `PreparedSong::score_range` and [`SingleWindows::medley_formations`](../../crates/bandori-medley-search/src/single_score.rs); [`candidate.rs`](../../crates/bandori-medley-search/src/candidate.rs) `evaluate_candidate` | Reuses prepared song work, evaluates every leader for a complete five-card set, and produces the only scores allowed into results. |
| Reversible state and forced closure | [`search.rs`](../../crates/bandori-medley-search/src/search.rs) `SearchDomain`, `TeamFamily`, `SearchNode`, `effective_owners`, `required_teams`, `materialize_forced_owners`, `joint_step` | Represents the remaining destinations, restores them after each DFS child, and materializes choices that every remaining completion must share. |
| Individual-team upper bound | [`fast_upper.rs`](../../crates/bandori-medley-search/src/fast_upper.rs) `FastScoreModel` and `FastUpperBoundEngine::team_upper`; [`upper_bound.rs`](../../crates/bandori-medley-search/src/upper_bound.rs) | Builds the product relaxation, maintains reversible ranked support and applies the upward rounding envelope. |
| Joint three-team upper bound | [`joint_upper.rs`](../../crates/bandori-medley-search/src/joint_upper.rs) `JointLayoutCache::calculate`; [`search.rs`](../../crates/bandori-medley-search/src/search.rs) `family_bound` and `joint_step` | Runs the character-local matching and count-state dynamic program, then uses its whole-range and conditional bounds for safe pruning and deductions. |
| Exact residual closure and full traversal | [`search.rs`](../../crates/bandori-medley-search/src/search.rs) `generate_rows`, `finish_block`, `join_block`, `join_indexed_block`, `expand`, `visit` | Enumerates small residual products exactly; otherwise partitions every feasible card destination with an explicit DFS stack. |
| Result ordering and browser output | [`search.rs`](../../crates/bandori-medley-search/src/search.rs) `record_solution` and `solution_is_better`; [`output.rs`](../../crates/bandori-medley-search/src/output.rs); [`hydration.rs`](../../crates/bandori-medley-search/src/hydration.rs) `hydrate_medley_search_solutions`; [`lib.rs`](../../crates/bandori-medley-wasm/src/lib.rs) `run_medley_search_json` | Applies the deterministic complete-medley comparator, preserves `exact`/`incomplete` status, recomputes detailed retained results, and exposes the versioned operation to the Web Worker. |

## 1. Problem definition

Let `C` be the normalized set of non-excluded physical card instances, partitioned into character groups. Let `Q` be the finite list of legal owned area-item configurations constructed by the source adapter. For song slot `s in {0,1,2}`, a team consists of five physical cards and one of those cards as leader.

A legal medley `(q, T0, T1, T2)` satisfies all of the following:

1. `q` is in `Q` and is shared by all three teams.
2. Each `Ts` contains exactly five cards with five distinct character IDs.
3. No physical card instance occurs in two teams.
4. Each song remains in its input slot; repeated songs are allowed and slots are never reordered.

For the exact integer-valued binary64 score `score(q, Ts, s)` defined by `hhwx-medley-bestdori-v6` and its fixed operation order, the objective is

```text
S(q, T0, T1, T2) = (score(q, T0, 0) + score(q, T1, 1))
                    + score(q, T2, 2).
```

The result is the legal medley with maximum `S`. For one five-card set and song, equal best song scores retain the smallest leader instance ID. Complete medleys with equal total scores then use a stable lexicographic identity: selected area-item IDs first, followed by the three resulting canonical member arrays. The diagnostic list retains at most ten distinct solutions encountered during the search; it is not a proof of the global top ten.

## 2. Exact leaf scoring

Bounds never become result scores. Every complete candidate that may enter the result is evaluated by the exact scorer described in the foundation contract.

For fixed cards, calculate power in source order with the leader moved to the center. A placement affects only the current song. Replacing any placement with its optimum therefore preserves all shared constraints. Per power group, fixed windows use 32 masks to fill the four ordinary seats and leave the leader last. With a variable encore the matrix depends on the leader. With earlier queue conflicts the scorer evaluates all 120 placements by mapping 96 reachable orders to precomputed sequence totals.

Each song is settled independently:

```text
M[p,c] = sum(i=1..5, W[i,p] * extra[i,c]) + W[5,p] * encore[leader,c]
score = floor((1024 * base + max_placement sum(p, M[p,placement[p]])) / 1024)
```

For fixed first-five windows, W counts shuffle paths. The encore term uses c as the fifth actor, including the possibility that c is the leader. Each column of W sums to 1,024. Within a leader maximize the signed integer numerator and resolve ties by seating order. The fixed-capacity cache stores sorted identities, per-song permutation ranks and scores. A missing slot is recomputed on demand.

## 3. Search state and invariants

Cards are stored under dense instance IDs and character groups are ordered deterministically. A search node contains three `TeamFamily` values and one reversible shared domain.

A team family records:

- physical cards already selected for that song;
- character groups required for that song but not yet tied to a physical card;
- the next ordinary character-group index; and
- an exact song score once all five physical cards are fixed.

Ordinary characters are selected in strictly increasing group order. Required groups are resolved before the ordinary prefix advances and therefore do not advance it themselves. When a new requirement is inferred, `can_include` has already rejected every not-yet-required group before that team's `next_group`, and the effective owner masks omit that team destination; while any requirement remains, fallback branching resolves one before advancing the prefix. By induction, every unresolved required group is unique within its team, is not already selected there, and is at or after `next_group`. Consequently an individual-team bound may omit reservations and maximize over the ordinary suffix; that suffix is a superset of every real completion. This representation gives one ordinary order for each unordered team without eliminating another team's use of a different physical card of the same character.

For every currently available physical card, the domain stores four possible destinations: song 0, song 1, song 2, and unused. Every restriction is intersected with the existing mask and recorded on an undo trail. `counts[g][s]` equals the number of available physical cards in character group `g` whose stored mask still contains song `s`. A selected card is removed from availability; a card assigned to `unused` is also removed. Restoring a DFS checkpoint restores availability, masks, and counts together. Completion counts multiply the alternatives for distinct required groups and use a combination dynamic program for the ordinary suffix; saturated counts can only keep a node out of an exact local block, not delete a completion.

The following invariants are required before constructing a joint bound:

1. A selected physical card appears in exactly one team and is not residual input.
2. A team has at most five selected-plus-required character slots.
3. Selected and required characters are unique within a team, and every unresolved required group is at or after its ordinary prefix.
4. If a physical card cannot be unused and has only one feasible team destination, it is materialized into that team; any reservation for its character is simultaneously fulfilled.
5. Consequently, no unresolved required character duplicates a residual physical card that the joint model already regards as fixed.

The fourth invariant must be established from the *effective* destination masks, not only the stored masks. Team capacity, character uniqueness, and prefix position can remove a destination without modifying the stored card mask. The implementation therefore writes every effective non-unused singleton back to the trailed domain, materializes it, and restarts node analysis until no such singleton remains. A conflict during this closure proves that the node has no legal completion.

This closure is set-preserving. Every completion of the node must send a non-unused singleton to its sole remaining team. Materializing all singletons merely records those forced choices. Earlier materializations can only remove destinations from later cards; they cannot create a completion that was absent or remove a completion that chose a different destination.

For example, card `i` of character `g` may have stored destinations `{song0, song1}` with no `unused`. If song 0 already contains another card of `g`, its effective mask is only `{song1}`. If song 1 reserves `g`, closure selects `i` there and removes that reservation together: selected-plus-required capacity stays constant. It then restarts analysis before constructing the joint model. Counting both `i` and the old reservation would represent the same character twice and could falsely declare a feasible range impossible.

## 4. Individual-team upper bound

### 4.1 Ideal product

For a fixed song and a reachable whole-team skill context, let:

- `P` be an upward-rounded sum of the five card parameters under the current area configuration;
- `K` is the base coefficient, four seat prices, five ordinary contributions and one leader increment.

Intuitively, `P` measures team power and `K` measures how much score this song and skill arrangement can extract per unit of power. Maximizing them independently is safe but can combine the power of one team with the skills of another. The weighted sum below keeps more of that relationship while remaining additive over card choices.

For each skill duration, take the maximum upward sum over possible starts of each window. The queue recurrence allows every roster duration at every step, including repetitions. If the state budget is exceeded, use the whole interval from the trigger through the latest possible end. Clamp negative bonuses to zero. Weight these five window bounds by the actual seat marginals to obtain A[c,p]. Add the sixth bound to the center value to get H[c].

For a growth skill, restart the covered-note count at every possible start. Bound each note using its actual index and PERFECT rate, capped at 100 notes. Cache the result by duration and initial boost. If the previous start count times the number of durations exceeds 4,096, or the previous window already used an interval, use the covering interval whenever queuing is still possible. It contains the actual window and can only increase the index of each covered note, so it also bounds the monotone growth multiplier.

Choose common nonnegative ordinary-seat prices λ using the differences from the least valuable ordinary seat for a 7 s, 120% boost. Set r[c] = max(0, max_p(A[c,p] − λ[p])) over ordinary positions and l[c] = max(0, H[c] − r[c]). Every ordinary assignment is covered by r[c] + λ[p], and the leader by r[c] + l[c]. Each ordinary seat is used once, so adding all four prices once to the base covers every formation without expanding the joint DP. The proof holds for any common nonnegative prices. All upper differences round upward.

The scorer-to-product rounding derivation is in [Section 9.1](#91-from-scorer-to-product). It establishes `reference_ceiling(ceil(P*K))` as a settled-song upper. Here assume `P >= 0`, `K >= 0` and `t > 0`.

For every `t > 0`, arithmetic-geometric mean gives

```text
4 * P * K <= (t * P + K / t)^2.
```

For fixed `t`, the expression inside the square is additive over cards once ordinary and leader roles are separated. A small dynamic program therefore maximizes it while enforcing five distinct characters, fixed members, and exactly one leader. It is evaluated for three positive scales near the parameter/coefficient balance point. Each scale is independently safe, so the minimum of their completed upper bounds remains safe.

Skill context is not guessed. The bound enumerates every still-reachable mixed, same-band, same-attribute, and same-band-and-attribute context and takes the maximum. A context may relax compatibility per remaining card, which can make the value unattainably high but never too low. Once all five cards are fixed, the implementation uses their actual context and a direct upward `P*K` calculation.

### 4.2 Reversible ranked support

Each area configuration prepares complete ranked lists by character, context, song, scale, and ordinary/leader role. Lists contain the entire eligible roster; their heads merely skip cards removed from global availability and an undo log restores changed heads during DFS. Per-team owner masks and required reservations are intentionally omitted here, so the maximization is over a superset. Thus ranking avoids repeated roster scans but is not a candidate cap. A team proposed by a maximizing bound is used only as a search hint and is scored exactly before it can become an incumbent.

If construction, range checking, or directed arithmetic cannot prove a finite upper, the individual bound is positive infinity. Unknown means “cannot prune,” not “infeasible.”

## 5. Joint three-team upper bound

The individual bounds ignore competition for physical cards. The joint relaxation assigns all remaining character groups to the three teams simultaneously.

### 5.1 Linearizing the remaining product

The joint bound uses the same nonnegative relaxed upper model as the individual bound. For each card, its parameter atom is an upper value and its ordinary/leader coefficient is the largest compatible contribution over every still-reachable whole-team context. Different cards may therefore receive maxima from mutually incompatible contexts; this only enlarges the represented space. Every real completion maps to the same cards and roles in this model with a `P*K` value no smaller than its unrounded ideal mean; settlement and medley-level rounding are covered below.

For one model team, separate fixed and residual terms. `P0` and `K0` are the upward-represented parameter and coefficient terms already fixed at the node. `Pr` and `Kr` are the model terms assigned by the residual allocation; `Kr` includes exactly one leader contribution, whether the leader is already fixed or remains residual:

```text
P = P0 + Pr
K = K0 + Kr
P*K = P0*K0 + P0*Kr + K0*Pr + Pr*Kr.
```

This is an algebraic decomposition of the relaxed model, not a claim that the four symbols are exact scorer values. The first term is constant and the next two are linear in residual card choices. Only `Pr*Kr` is nonlinear. For any chosen `t > 0`, define

```text
A = t*Pr + Kr/t.
```

Then `Pr*Kr <= A^2/4`. Suppose directed calculations establish `L <= A <= M` for every completion in a relaxed legal residual space. Convexity of `x^2` places the graph below the chord joining `(L,L^2)` and `(M,M^2)`:

```text
A^2 <= (L + M)*A - L*M,
Pr*Kr <= ((L + M)/4)*A - L*M/4.
```

The right side is linear in the residual ordinary/leader card weights. For each model card, the upper endpoint atom is `add_up(mul_up(t,p), div_up(c,t))`; the lower atom uses the corresponding three downward operations. `M` is the upward-added maximum support over distinct characters and exactly one leader. `Lchoice` is the downward-added minimum support over the same relaxed choices, and `L = max(Lchoice, mul_down(t,minResidualParameter))`. Both operands of this maximum are no greater than every allowed model `A`, so `L` remains a lower endpoint. Omitting required-character conditions enlarges the common endpoint domain: its maximum cannot decrease and its minimum cannot increase. Hence `M` remains an upper endpoint and `Lchoice` a lower endpoint, while the prefix invariant above ensures every real completion remains in the domain.

The slope `s = (L+M)/4` is rounded upward. The offset `o = L*M/4`, which is subtracted only after the maximizing allocation has been found, is rounded downward. Each card receives `add_up(linearUpper, mul_up(s,upperEndpointAtom))`; the three offsets are combined downward before `sub_up` subtracts them from the upward allocation maximum. All resulting weights therefore dominate the intended model expression. Three `t` values are tried, and the completed single-team upper—not merely `M`—selects the tightest safe envelope. The special cases of zero residual parameter/coefficient and one remaining card use direct linear or complete-product bounds.

Settled scores enter the constant directly. Integer floor division cannot increase the ideal nonnegative upper. Conversion to binary64 and two ordered medley additions are covered by multiplying the final joint upper by `R(3)` after constants and offsets.

### 5.2 Character-local choices

For each character group and each team, the character has three roles: absent, ordinary member, or leader. Across three teams there are `3^3 = 27` role patterns. For each pattern, a local exact matching chooses distinct physical cards for the occupied roles, respects destination masks, and contains every physical card that cannot be unused.

Only four ranked reachable cards per team/role are needed inside this local matching. Consider one occupied role using a candidate ranked below its first four. The other two teams can consume at most two of those four physical cards, and a conditional query can make at most one additional card unavailable to this role. At least one of the first four therefore remains usable and has weight no smaller than the lower candidate, so replacing the lower candidate cannot reduce the local maximum. Every card that cannot be unused is inserted when absent from the four and the full required set is checked. This is a local exchange argument, not a global roster truncation.

Conditional queries take two paths. For a card in this local candidate union, matching explicitly fixes it to the requested team or excludes it from all roles for `unused` (or reuses the unconditional winner if it already satisfies that condition). For a card outside the union, the implementation uses the cheaper `nonlocal_bases` relaxation described below; it does not rerun exact forced-card matching for every roster card.

### 5.3 Count-state dynamic program

The joint program scans character groups. Its state stores, independently for each team, the number of consumed *optional* residual positions and whether a leader has been supplied. A required character reserves its position before the program starts; consuming that character does not also consume an optional position. The Cartesian state count is at most `10^3 = 1,000` and usually shrinks as teams fill.

For character `g`, state transition `x -> y` exists for every locally feasible role pattern whose occupancy and leader effects match the three count axes. If `w(g,r)` is the upward-rounded local weight for pattern `r`, the forward recurrence is

```text
F[g+1,y] = max(add_up(F[g,x], w(g,r)))
             over every valid transition (x,r) -> y.
```

The terminal state requires every optional position to be consumed and every team to have exactly one leader. Hence the terminal maximum covers every residual three-team allocation admitted by the relaxation while enforcing physical-card non-reuse within every character group and character uniqueness within every team. Adding constants, subtracting downward offsets, and applying the final upward rounding envelope yields the whole-medley upper.

Backward tables compute the corresponding best suffix. Joining a local choice between a forward prefix and backward suffix gives, without rerunning the whole program:

- an upper for assigning each physical card to each of its four destinations; and
- an upper for each character's eight residual three-team occupancy masks; fixed members and full-team destinations have already left the residual domain.

Equivalently, let `B[g,x]` be the best suffix from state `x` before group `g` to the terminal state. Initialize `F[0,start] = B[G,goal] = 0` and unreachable states to negative infinity, where `G` is the number of groups:

```text
B[g,x] = max(add_up(w(g,r), B[g+1,y])) over transitions (x,r) -> y
outside[g,r] = max(add_up(F[g,x], B[g+1,y])) over those transitions
```

For a concrete count axis, suppose a team still needs two optional members and its leader. A prefix supplying one ordinary member, a local pattern supplying the leader, and a suffix supplying no member satisfy that axis: two members, exactly one leader. A local ordinary member would leave the leader missing; another suffix member would exceed capacity. All three axes must pass this check. If compatible prefix/suffix weights are 100 and 200 and the local matching weight is 40, their upward sum covers 340. This is still a linear model weight; constants, offsets and the final envelope convert it into a score upper.

For a card `i` outside the local union, let `O[p] = outside[g,p]` for each remaining competitive pattern, `W[p]` be its unconditional local matching upper, and `p - s` mean the same pattern with team `s` absent. For ordinary/leader role `r`:

```text
base[s,r] = max(add_up(O[p], W[p - s])) over patterns with role_s(p) = r
upper(i -> s) = min(wholeUpper,
  score_upper(max_r(add_up(base[s,r], cardWeight[i,s,r])), constant, offset))
upper(i -> unused) = wholeUpper
```

This is safe because removing `i` from any competitive conditioned assignment leaves a feasible matching for the other occupied roles. The absent-team matching relaxes that team's reservation, so its maximum covers the remainder; adding `i`'s role weight covers the original assignment. An outside card is never forced, since every forced card was inserted into the local union. Using the whole upper for `unused` is likewise safe but potentially loose. Thus these values need only dominate conditioned completions; they need not equal exact conditioned maxima. Patterns removed earlier were already proved strictly below the incumbent.

A destination or occupancy mode is removed only when its conditional upper is strictly below the exact incumbent, or when no conditional completion exists. If all competitive occupancy modes include a team, that character becomes required there; if none include a team, that destination is removed. All deductions in one pass are consequences of the same parent relaxation and may be applied together. Equality always remains searchable.

An incremental joint update is allowed only when fixed members and fixed scores are unchanged, required masks are identical, and every owner mask only shrinks. Changed character choices are rebuilt, and a forward prefix or backward suffix is reused only where its boundary table is element-for-element identical. A boundary table records the best value for every count state at that cut; element-wise equality therefore makes the reused prefix or suffix indistinguishable from a fresh calculation for every later transition. Otherwise the implementation attempts a fresh model. If a new proof bound is unavailable or does not fit the configured search budget, an already valid ancestor whole/destination bound may still constrain its smaller descendant space, but occupancy deductions are consumed only while the incremental-update predicate holds; otherwise the optimization is skipped. Reuse changes work, not the represented completion set.

## 6. Exact closure of small residual products

When the sum of the three family row counts is at most the local limit—at most 256 and reduced further when the remaining memory budget requires it—the search materializes every team completion in the three families. A larger block may also close directly when total rows are at most 1,024, the product of the two smaller row sets is at most 65,536, and its temporary storage fits the budget. These thresholds select an exact method; they never discard rows.

Every row carries a proof-safe song upper until its exact score is needed. Scoring is staged: a join can settle its outer row, then a compatible pair, before finding a third compatible row; completed teams in persistent search state can already be settled before the join. Later cuts reuse those exact scores with the remaining uppers. Only a complete legal triple can enter the result. The direct join scans all eligible triples. The indexed join instead builds temporary bitsets mapping physical cards and required cards to rows of the largest table, then enumerates all pairs from the other two tables and every compatible indexed row. Both joins:

1. reject repeated physical cards across teams;
2. require every card whose `unused` destination has been removed;
3. use strict upper cuts, retaining equal-score candidates; and
4. compute the final total as `(song0 + song1) + song2`.

Sorting and bitsets alter enumeration order only. After the block completes, rows, indexes, and bitsets are released.

## 7. Complete traversal

The search proceeds as follows:

1. Validate that at least one legal fifteen-card assignment exists.
2. Build chart-local score data and safe root bounds for every area configuration.
3. Score a bounded set of deterministic proposals and one-sweep card swaps/replacements to obtain an early incumbent. A failed proposal proves nothing.
4. Visit every area configuration in descending estimated quality, unless its root upper is strictly below the incumbent.
5. At each DFS node, repeatedly apply inherited bounds, refresh changed individual bounds, and settle completed teams. If the node is not first closed by an exact local block, enforce projected singleton closure before calculating or updating the joint bound and applying proved conditional deductions.
6. Close a sufficiently small residual product exactly. Otherwise branch on one contested physical card into every feasible destination, including `unused`; if no joint choice is available, use the complete increasing-character prefix partition.
7. Restore the reversible domain and continue until every child and every configuration is exhausted or safely pruned.

The explicit stack avoids call-stack depth proportional to the roster. Branch order favors maximizing proposals and large conditional gaps, but all feasible children remain present. Completion probes run periodically and can improve the incumbent; they cannot certify or remove a branch.

A heuristic proposal may leave the current DFS range after a swap or replacement. It is usable as a global incumbent only if it remains legal in the original input domain and is scored exactly; an incumbent does not have to belong to the range it helps prune. Proposals may reassign complete teams among song slots, but the three songs themselves and their carried combo offsets stay in input order, and each assignment is rescored for those slots.

## 8. Why an `exact` result is globally optimal

### 8.1 Complete candidates use the exact scorer

Every reported solution is produced by enumeration that maintains the team and physical-card constraints, then evaluated by the canonical scorer. Legality of the area configuration is a validated input premise supplied by the source adapter. Bounds and heuristic estimates cannot enter the result directly.

### 8.2 Unpruned enumeration covers every legal medley

The source adapter lists every legal `q` in `Q`. Within one configuration, increasing character prefixes enumerate every unordered five-character team once. Ownership splits partition a card's remaining completions by its three team destinations and `unused`. Required-character resolution enumerates every eligible physical card of that character. Local closure enumerates every row and every conflict-free triple. The exact scorer evaluates every leader for each reached five-card set and retains its best deterministic representative. Therefore, with pruning disabled, every legal triple of card sets—and the best score obtainable from every leader choice for that triple—is represented.

### 8.3 Every pruning score is a safe upper bound

The scorer-to-product bridge in Sections 4 and 9.1 makes `reference_ceiling(ceil(P*K))` an individual settled-song upper, and AM-GM safely bounds its `P*K` input. The joint bound retains the relaxed model's constant and linear algebraic terms through directed upper representations and replaces only `Pr*Kr` by a valid interval-secant upper; its final `R(3)` factor covers settlement and medley addition. It then maximizes over a relaxation containing every legal residual allocation. A forward/backward conditional maximizes the corresponding conditioned relaxation; a local pattern is recorded as unavailable only if no conditioned completion exists or its safe upper is strictly below an exact feasible cutoff. Upward operations enlarge positive terms and downward operations reduce subtracted offsets. If a finite proof value cannot be established, the individual bound becomes infinity or the joint optimization is disabled. Thus no bound is below the best exact completion it represents.

### 8.4 Structural deductions preserve competitive completions

An owner or occupancy option is removed only if infeasible or strictly unable to tie the incumbent under a safe conditional upper. Required-character consensus records a property shared by every competitive occupancy mode. Projected singleton closure records the only destination present in every completion. None of these operations removes a completion that could equal or beat the incumbent.

### 8.5 Combining the four guarantees

These four facts form one chain. Every legal medley is either reached by exact enumeration or lies in a range removed only after proving that it cannot tie the exact feasible incumbent at the time of the cut. Incumbent scores never decrease and equality is never removed, so a discarded range can contain neither a higher final score nor the preferred representative of an equal score.

`search_medley` returns `exact` only when `run_search` returns normally: either complete feasibility search has proved that no legal assignment exists, or every configuration and DFS range has been exhausted or safely removed. Every controlled early exit returns `incomplete`. Therefore, `exact` with `best` contains the global maximum and its specified tie representative; `exact` with `best = null` proves that no legal medley exists; `incomplete` makes neither claim.

### 8.6 Machine-checked global optimum

[The Lean package](../../proofs/bandori-medley/Medley.lean) models the normalized v6 problem. For any traversal with the local evidence below, [`medley_exact`](../../proofs/bandori-medley/Medley/Optimality.lean) proves that a completed result is legal, attains its reported score and dominates **every legal assignment and every triple of legal placements** under direct note-by-note scoring. Ties between canonical results use the area vector and the three displayed teams. `medley_exact_none` proves both directions of the empty-result rule. `exhaustive_agreement` proves equality of all ranked fields with a flat exhaustive scan, including the empty case. `completion_exists` constructs a finite traversal for every input using either join and no bounds.

| Part | What Lean checks |
| --- | --- |
| [Settlement](../../proofs/bandori-medley/Medley/Settlement.lean) and [formation](../../proofs/bandori-medley/Medley/Formation.lean) | The 96 weighted orders agree with replaying 1,024 paths note by note. For a fixed leader, a matrix representing the reachable draws returns the same formation as ordered evaluation, including numerator ties. Each leader's maximum is floored before comparing leaders. [The range proof](../../proofs/bandori-medley/Medley/Range.lean) bounds the absolute numerator by less than 2⁷⁷ given u32 note counts and base scores and signed increments of magnitude at most 2³² − 1. |
| [Domain](../../proofs/bandori-medley/Medley/Domain.lean) and [ranking](../../proofs/bandori-medley/Medley/Ranking.lean) | One card per character per team, three disjoint sets of five instances and one shared configuration. The two joins accept exactly the legal triples in a block. Maximizing each song preserves the ordered sum. The area vector is compared separately from the fixed-width member arrays. |
| [Individual envelopes](../../proofs/bandori-medley/Medley/Bounds.lean) and [joint allocation](../../proofs/bandori-medley/Medley/Joint.lean) | Growth ordinals, seat marginals and prices, the product and chord inequalities, four-candidate exchange, forward and backward count tables, and joining a conditioned transition between them. An unreachable cell excludes every path through that cell. |
| [Evidence](../../proofs/bandori-medley/Medley/Certificates.lean), [branches](../../proofs/bandori-medley/Medley/Branches.lean) and [stack](../../proofs/bandori-medley/Medley/Stack.lean) | Each reached probe must be legal. Each pruning hint must have evidence for its own block or the exact alternative being removed. An unknown bound and a score tie both survive. A forced instance replaces its group reservation without consuming another slot. Each legal assignment stays pending or has already been matched or beaten by a feasible incumbent. A stop or unfinished stack cannot return a proof of exhaustion. |

**Correspondence with Rust.** The model starts with normalized character groups and unique instance IDs, legal equipment configurations, and the slot-specific chart, skill and power functions. It assumes monotone finite score conversion and addition in the specified order. Individual hints require local song ceilings. Joint hints require each represented completion to map to a permitted path with a conservative weight-to-score conversion. The lemmas use exact units and directed rounding inequalities. The model uses immutable subdomains, logical row membership and lists of transitions. Lean does not compile or inspect Rust's mutable trail, bitsets, floating-point helpers, generated tables or WASM. [Independent executable checks](medley-testing.md) exercise these correspondence obligations. A completed model traversal and a successful fixture comparison provide different evidence.

## 9. Numeric and failure safety

### 9.1 From scorer to product

The bridge from the integer scorer to this product is explicit. Let `R(n) = 2^52 / (2^52 - n)`, evaluated upward; for nonnegative binary64 additions this is a conservative `n`-operation rounding factor. For `m` selected area items, the parameter model starts from the scorer's already-rounded card/event sums and area products, then multiplies by `R(12 + 16m)` to cover the remaining addition tree. The fixed 12 operations are five additions into card power, five into event power, and two final additions. Each area item adds at most fifteen card-component products into its item subtotal and then adds that subtotal once, giving another 16 operations. Thus its additive `P` is not smaller than the scorer's deck parameter.

For a note, `R(3)` covers the scorer's ordered base products `(parameter * chartCoefficient) * combo * judgment`. Let their exact floored `u32` result be `B`, let `fl` denote the implemented binary64 operation order, and let `muMax >= mu` cover every materialized skill multiplier reachable by that card and window. The implementation takes `delta = nextUp(fl(nextUp(muMax) - 1))`. The first upward step covers rounding in `B*mu`; the second covers the subtraction from one, giving

```text
floor(fl(B * mu)) - B <= B * delta.
```

Zero bounds negative bonuses from above. The weighted seat bound in Section 4 yields N ≤ 1024 × ceil(P × K). Integer floor division followed by monotone binary64 conversion gives the settled bound implemented by `reference_ceiling`.

### 9.2 Exact accumulator range

Write U = 2³² − 1 and Q = U². The base score and the absolute value of any one window increment are at most Q because each sums at most U terms bounded by U.

```text
1024 × (Q + 6 × Q) < 2^77
```

This covers partial assignments and all weighted order sums in signed i128. Individual note scores outside u32 still cause a failure.

### 9.3 Directed cuts and failures

Proof arithmetic uses explicit upward/downward binary64 helpers. Positive upper terms, slopes, and rounding envelopes are directed upward; lower endpoints and subtracted offsets are directed downward. If proof-bound construction cannot produce a safe finite value, that optimization is disabled or treated as unknown instead of pruning. Controlled allocation, count, and index failures return `incomplete`. Signed-`i128` exact-score accumulations rely on statically proved bounds from the validated `u32` inputs rather than per-add checked arithmetic. An exact row exceeding its claimed local upper produces `scorer_disagreement` rather than continuing with a false proof.

Every score cut is strict against an exact feasible cutoff: normally the global incumbent, and inside a local join possibly the best candidate already scored for that fixed pair. Equality remains because the deterministic tie representative may improve. An unavailable finite proof bound becomes infinity or disables that optimization, so exhaustive search may still finish `exact`. During search, detectable exact-scoring/input arithmetic failures, controlled allocation failures, timeout, cancellation, counter overflow, and internal inconsistency fail closed as `incomplete`, optionally with diagnostic `bestSoFar` and discovered solutions. Hydration runs after search; a hydration score disagreement rejects the WebAssembly call instead of returning either terminal search status, so an inconsistent `exact` result is not delivered. If the process, worker, or browser is terminated outright, no final outcome can be promised, but it cannot be reported as `exact`. There is no score-gap success state.

Stop checks occur between nodes, candidates, and character-table work, not inside every scalar scoring operation, so a deadline is cooperative rather than hard real time.

## 10. Resource model

The configured search-storage budget covers local rows and indexes, score-cache capacity, shared count layouts, joint snapshots retained by live DFS ancestors, and conservative workspace reservations. `peakSearchStorageBytes` is a budget-accounting peak, not process RSS. The input, source model, exact scorer temporaries, single-team ranked lists, and some traversal data are outside that counter; native benchmark runs separately sample process working set.

Joint snapshots are retained only while a descendant can reuse them and are released with the final reference. Shared count layouts are charged once. Local rows and bitsets live only for one closure block. The score cache has fixed capacity. Exhaustive correctness does not depend on any cache entry surviving.

The worst-case search remains exponential. The implementation deliberately does not claim a polynomial bound or a fixed practical runtime for arbitrary rosters.

## 11. Verification obligations

Every change to enumeration, bounds, or deductions must pass the narrowest applicable checks and the complete Rust suite. In particular, the retained suite covers:

- tiny exhaustive search against an independent exhaustive reference under different memory budgets and configurations, including a six-character case where one eligible card remains unused and different teams omit different characters;
- individual and joint upper coverage over every legal tiny completion and leader;
- forward/backward whole, destination, and occupancy-mode values against exhaustive assignment;
- required characters, physical-card conflicts, fixed teams, negative extras, and deterministic ties;
- scan/indexed-join parity with more than one bitset word and deliberately different upper/exact ordering;
- projected effective-owner singleton materialization and reservation fulfilment;
- agreement with the independent weighted order scorer,
- stop-control reason preservation, search-budget exhaustion as `incomplete`, strict input validation, hydration score disagreement, and the complete projected-singleton `joint_step -> Restart` order.

After Rust search code changes, rebuild the committed browser artifact with `npm run build:medley-foundation:wasm`; the ordinary Next.js build does not regenerate or execute it. Run `npm run test:medley-foundation:binding` to execute the committed JavaScript/WASM package with the public fixture. This Node check covers the binding and its callbacks, not the actual Worker or page; release verification must also exercise a retained case through the Team Builder page and record that manual result.

Runnable commands, browser-artifact requirements and the separate provenance rules for optional private real-profile comparisons are documented in [Medley Testing and Verification](medley-testing.md). Historical score comparisons supplement the portable proof tests; they do not replace exhaustive tiny cases or upper-bound coverage.

## 12. Scope and non-goals

This design proves top-1 under the scoring and product rules in the foundation document. It does not prove a global top ten, model native judgment histories, use life state, choose song order, or optimize event points. It uses no score quantization, approximate candidate removal, external storage or server-side search. Any optimization that removes work must identify the represented completion set and the inequality or exact partition that preserves it before a performance result can count as safe.
