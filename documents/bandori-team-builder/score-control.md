# Single-song team builder · Parking

[简体中文](score-control.zh-CN.md) · [Requirements and route examples](score-control-requirements.md)

To park at an exact event Pt total, select **Park** in a supported event. Enter your current and target totals and choose the Boost permissions for manual approach and AUTO finish. Each stage shows Pt per play, cumulative Pt at the end of the stage, band power and event Pt bonus, followed by the lineup, items, playing method, Boosts and required score range.

## Page and mode selection

Select the event and Live type before choosing a calculation mode. Story, Live Goals, Challenge and Mission events support parking in Free Live. VS and Team Live Festival support both their rooms and Free Live. Medley uses its first song. Multi Live and CP-spending Challenge Live use Maximize. Selecting **Park** there opens a notice explaining the Free Live requirement. Dismissing the notice returns to the current calculation settings. Returning to an eligible Live restores the mode selected in the current session.

| Team builder tab | Before the Park mode redesign | Current behavior |
| --- | --- | --- |
| Event | Maximize always used V3 while Park used the historical event rule | The tab shows one version. Both modes use it to convert song score into event Pt |
| Live | Park mode reduced the picker to one Live type | The event determines the available Live types and the selected Live determines the calculation modes |
| Song | Parking in Medley hid the other two slots and event presets | All three editable slots and event presets stay accessible. Park mode needs only the first chart |
| Cards | Park mode removed profile-excluded cards from the editor | Both modes display the full profile roster. Park applies both profile and calculator exclusions to the main team |
| Calculate and results | Park mode had separate prose-based panels and Boost controls | Shared mode selector, form rows, result cards and leader placement. Ordered stages show method, plays, Boosts, cumulative Pt and required score |

The result and final status belong to the most recent calculation. Both are hidden while any configuration on Event, Live, Song or Cards differs from that run. Restoring all four tabs' settings brings them back until a new calculation starts. Switching tabs, searching songs, browsing cards and dismissing unapplied edits preserve the result. When editing parameters on Calculate, such as current Pt, the result still shows the values from the last run until a new calculation starts. A failed preload for another mode leaves the previous result available when the four configuration tabs still match. Mission support uses the owned roster, including cards excluded from the main team.

Current and target Pt are required. Enter 0 explicitly when starting from zero. Pt, counts, power and time limits take nonnegative integers. The PERFECT rate accepts up to two decimal places. Empty optional fields use the displayed defaults of 100% PERFECT, 380,000 average teammate power, 30 seconds for single-song maximization, 300 seconds for medley maximization, and 10 remaining Auto Lives. An explicit zero Auto allowance selects manual play only. Clearing an Auto allowance removes the saved override for that profile and game day. An out-of-range number shows an error beside the field and blocks the next calculation.

Both modes stay on Calculate during a run. The four configuration tabs and calculation parameters are locked, and the same button becomes a neutral **Stop** button with a square icon. Maximize shows a preparation status, runs the timer against the search budget once the search starts, and then prepares results. Park starts its 30-second budget at the click. Completion, manual stop, timeout, and errors unlock configuration. The final elapsed time includes the entire run from the click.

Stopping shows **Stopped** and total elapsed time on one line. Maximize retains any candidate already shown with its value for the submitted target. A proven medley result shows **Completed** and total elapsed time first, followed by the times for finding the team and proving optimality.

All tabs belong to `/bandori/teambuilder`. The minimum leader skill boost and minimum band power settings apply only to single-song maximization. Park mode searches the available cards without those two thresholds and has a 30-second planning limit.

### Historical event Pt formulas

Use the event start on the profile's server. Times below are UTC+8. V1 applies before the first cutoff, V2 starts at the first cutoff and V3 starts at the second cutoff. An event that starts exactly at a cutoff uses the new version. A missing start time on that server defaults to V3, as in Bestdori.

| Server | V2 starts | V3 starts |
| --- | --- | --- |
| JP | 2018-08-10 14:00 | 2022-03-18 14:00 |
| EN | 2019-03-29 09:00 | 2023-01-18 09:00 |
| TW | 2018-11-23 15:00 | 2022-08-04 15:00 |
| CN | 2019-11-12 13:00 | 2022-12-07 13:00 |

The cutoffs and their inclusive boundaries were verified against Bestdori's team builder. Bestdori reads the event start for the selected server. HHWX uses the game profile's server for the calculation. [Bestdori team builder bundle](https://bestdori.com/js/ToolTeamBuilder.6367a448.js) · [Regional event start records](https://bestdori.com/api/events/all.5.json)

## Supported plays and scoring

For Free LIVE and the first song of a Free Medley, remaining Auto Lives default to 10. Enter the number of uses available for this route, from 0 to 100. Both phases share this allowance. Each Auto Live costs one use regardless of Boosts. Previews and replanning leave the input available to edit. A zero balance or a VS or Festival room limits the route to manual play. Follow the playing method shown on each segment. The [Auto Live requirements](score-control-requirements.md#in-game-auto-live-additional-requirements) cover regional scoring and the daily allowance.

**Free Live during VS and Team Live Festival** supports manual and AUTO play. The Live tab defaults to the corresponding room. These two events share a saved Live choice independent of other events. Free Live has no placement, win/loss or FEVER condition. Member bonuses increase power. Convert the event score to Pt once and multiply by 1, 5, 10 or 15 for zero through three Boosts. The calculator uses the following Free Live formulas across event dates.

| Free Live event | Zero-Boost Pt | Evidence |
| --- | --- | --- |
| VS | `100 + floor(event score / 9,750)` | Two CN results gave 136 Pt at 358,158 and 256 Pt at 1,525,763 |
| Team Live Festival (5v5) | `80 + floor(event score / 14,000)` | Two CN results gave 80 + 120 = 200 Pt at 1,681,724 on *Brand new Pastel Road!* and 80 + 32 = 112 Pt at 452,390 on *Talk to My Tone* |

Maximize ranks teams and displays scores in event score units. Park calculates Pt from event scores and displays the normal score for both the expectation and the required range.

**Manual play** uses the selected PERFECT rate. Before grouping cards by skill, the planner restricts the manual pool to cards with three zero event stat increments (`eventParameter`). Master rank settings can affect eligibility. With five eligible cards, each note has the same normal and event score. The entire Pt bin is available and contains the predicted score.

In CN 10.1.3, `ReflectOneFrameData` calls `calcAddScore` separately for each score. Each note truncates after combo multiplication and again after skill multiplication. In a [synthetic regression](../../tests/bandori-score-control.test.mjs), swapping PERFECT and GREAT at combo 20 and 21 leaves both normal scores at 420,351 while the event scores are 536,248 and 536,250. They earn 154 and 155 VS Pt.

**AUTO** keeps all otherwise eligible cards. The model scores the same chart, formation, items, skill windows and server factor twice to obtain normal score N and event score E. The [display calculation](../../crates/bandori-medley-search/src/score_control_normal.rs) shifts the inclusive event score bin `[L, U]` by the fixed difference `D = E − N`. The normal score range is `[max(0, L − D), U − D]`. It always contains N because E is in the event bin. This shows the margins to the two Pt boundaries for this AUTO setup only. It does not predict other setups or filter candidate teams. The separate question of server-side AUTO adjustments requires in-game AUTO results.

Story, LIVE Goals, Challenge and Mission events use Free LIVE. Challenge covers the plays that earn CP. Mission support is selected again for each main team. VS room placement defaults to fourth and can be set to fifth for every play in the route. The two older formulas add 37 or 30 placement Pt respectively, and the newer formula adds 123 or 100, before Boosts. Use fourth when a partner in a two-player room stays at zero or disconnects at the start. Each of the player's five skills activates once, the leader activates again, and FEVER is disabled. The regional event start date selects the historical Pt formula.

In a Team Live Festival (5v5) room, each play assumes a team loss and fifth place within your team. Your own five members supply the skills, and event bonuses increase team power. All parking routes assume FEVER stays inactive, so prevent FEVER in the Festival room. The modern zero-Boost yield is 150 plus the personal song score divided by 6,500 and rounded down. The older rule adds 60 to the Festival-specific tiered score contribution. The Boost multiplier applies to the entire sum.

To park in Medley, place the selected chart first in a Free Medley. Clear it, then choose **Quit Live** at intermission. Each play uses the first team's five cards and the first chart. Manual scoring starts at zero combo and uses the Medley combo and skill rules. Event bonuses increase member power. A play earns `(30 + floor(first song score / 18,500)) × Boost multiplier`. Zero, one, two and three Boosts multiply by 1, 5, 10 and 15. For example, a score of 175,410 earns 39 Pt at zero Boosts or 585 Pt at three Boosts. Disable any optional CN Fever stamp bonuses. [Settlement rules and evidence](score-control-requirements.md#settling-a-medley-after-the-first-song)

The input uses the single-song calculator's owned and temporary cards, exclusions, area configurations, chart, accuracy and team constraints. A team needs five distinct characters with the same master skill ID and skill level. Skill effects use the team's band and attribute conditions. Manual scores use the selected accuracy and depend on actual judgments and combo breaks. First-time Live Goal rewards are additional to the route.

AUTO scores each note using the profile server’s factor of 0.50 for CN or 0.75 for JP, EN and TW, independent of combo. Judgment-dependent skills use PERFECT. Multiply by the regional factor and truncate, then multiply by the skill rate in effect at judgment and truncate again. The client judges the notes due in an update before it starts a queued skill. A skill tap and an ordinary tap at the same chart position therefore both use the rate in effect before the trigger.

An ordinary hold ending alongside a skill tap has a different threshold. AUTO judges the tap when playback reaches its position and releases the hold once playback passes its end. The live reads elapsed frame time from Unity’s Update and uses it to advance the chart. One play update can judge notes in several substeps before it processes skills. If the tap and release are both judged within that update, both use the previous rate. The release can receive the new skill only if the update ends exactly on their shared position and a later play update judges the release. On *Yes! BanG_Dream!* EXPERT, notes 83–84 pair a skill tap with an ordinary tap at chart beat 89. Notes 216–217 pair a hold release in lane 2 with a skill tap in lane 6 at chart beat 178, counting lanes from the left. The judgment order was checked in the CN and JP 10.1.3 and EN and TW 9.4.0 clients. Whether this release and skill tap fall in separate updates has yet to be measured in a live play. The calculator currently excludes all notes at the skill start time. A difference on a hold release changes the route's yield only if the song score crosses an event Pt threshold.

Once the data is ready in Park mode, the Suggested checklist appears above Calculate. Any chart notice appears above the checklist. You can calculate without checking any boxes. The checklist disappears when the Park calculation starts.

For automatic profiles, the checklist shows the last sync time of the profile data used for this calculation so you can compare it with the game. For manual profiles, it lists area item levels first, then character stat bonuses. Both profile types include a reminder to check owned card parameter normalization, with details only for enabled settings. If you added temporary cards, the checklist also reminds you to check those cards and their parameters.

In modes that support Auto Live, the notice uses the theme’s warning color (orange) to recommend Auto Live when a skill-trigger note coincides with another scoring note. VS and Team FES rooms require manual play, so any such chord shows the red notice that the chart is unsuitable for parking. A skill note paired with an ordinary hold release (without a flick or direction) also shows the red notice in every event. Charts without simultaneous skill notes show no notice. Either notice allows route planning to proceed. Medley checks only the first song.

The Song tab reserves space below the difficulty selector for the current chart's assessment, regardless of the calculation target. It uses the same notices and colors. A checked chart without simultaneous skill notes shows a green check and “This chart is suitable for parking”. The space stays empty while the check is pending or if the chart cannot be read. In Medley the Song tab assesses the slot being edited, while Park uses the first slot.

## How the Rust search works

1. The Web Worker builds the existing single-song input and passes the roster and chart to Rust/WASM once. Search derives a conservative Pt floor per eligible skill group using five distinct characters, event bonuses and guaranteed remaining mission support. A gap below this floor can be rejected immediately.
2. To select the approach team, search all eligible skill groups and allowed area configurations. Score actual teams and use upper bounds on the remaining distinct characters' power, event bonuses, skill effects and mission support to discard branches that cannot beat the best witnessed yield. The maximum includes the full roster even when the best team would overshoot the requested gap. The closing search can then exclude yields that exceed the remainder.
3. Certify the highest eligible zero-Boost event yield separately for manual and AUTO. Each method may spend Boosts only on a team earning its own maximum. The teams can differ. Every AUTO play uses one credit, including a three-Boost play.
4. Work backward from the target. Prefer the exact route with the largest continuous AUTO finish in Pt. For equal coverage, prefer the larger zero-Boost ending, then more approach Pt from boosted plays on the best manual team, then fewer changes and plays.

The page gives each request 30 seconds. At the time limit, it can return a checked route or an unresolved search. Impossibility requires a proven bound or coverage of all yields that could contribute to the gap. Boosted plays require a verified maximum yield.

With an AUTO allowance, each formation retains its pair of actual manual and AUTO yields. The planner groups attainable AUTO sums by the number of performances and checks the remaining Pt against manual yields. If the sampled route needs manual play, it looks up the yields that could finish in one AUTO play or repeated AUTO plays on one team. For multi-team tails, a safe upper bound for one AUTO play narrows the range of additional yields to search, including pairs where neither team was sampled.

AUTO applies the equipped item percentages to each card in single precision, accumulates each stat in the displayed five-slot order, then combines the three stats. Rounding can move a team across a Pt boundary even when only two non-leaders swap positions. When the bounds for a lineup span two Pt bins, the search checks those positions and returns the order that earned the displayed result. This order was checked in the CN 10.1.3, JP 10.1.1, EN 9.1.0 and TW 9.4.0 clients. A comparison against actual settlements on all four servers remains outstanding.

For a manual-only zero-Boost finish starting without an active team, the planner also checks whether a known one-change route could use a single team throughout. A fixed setup has one model yield, so its yield must divide the gap. For example, with a 521 Pt gap and a per-play lower bound above 1 Pt, the only possible zero-change route earns 521 Pt in one play. The planner can use a team it finds immediately. It can certify one change as minimal only after ruling out every alternative. This extra search shares the request deadline and preserves the route already found.

## Reproducing the checks

Run from the repository root.

```sh
npm run test:team-builder
cargo test --workspace --locked
npm run accept:score-control:real
```

The first two checks exercise scoring, reachability, score windows, change-count proofs and stop handling against public examples and independent enumeration. The last command requires the local, Git-ignored anonymized fixture pack. To include an arbitrary-target sweep and retain individual timings, use the command below with an existing output directory.

```sh
npm run accept:score-control:real -- temp/score-control-fixtures/2026-11-27 temp/score-control-report.json --sweep
```

The pinned pack contains ten CN profiles with 298 to 1,946 cards. The runner passes the full roster and only the handoff team, card filter or target required by the case. It independently re-scores the returned teams with the original single-song entry and checks windows, mission support, boost multipliers, cumulative Pt and actual changes. Additional inputs cover seeded draws of teams and gear, difficult small gaps, a gap approaching ten billion Pt, and cancellation. The report identifies the pack and WASM by digest and includes the runtime and timings from local profile normalization through the returned result. This timing excludes network downloads and rendering.

The browser check exercises the Park mode button, starting and cancelling a search, planning again after editing current Pt, and displaying the route. [Browser check](../../tests/bandori-team-builder-constraints.browser.mjs)

### Free Live with the manual card restriction on 2026-12-16

WASM `c3ca5536` from local changes on `f73f3a15` used P10 from CN pack `bd3174a8` (1,946 cards), VS event 326 and song 595 EXPERT at 100% PERFECT. Both Boost permissions were enabled. The pack has no Festival event, so the Festival simulation kept these cards and bonuses and changed only the Pt base and divisor. Each row covers 20 targets from 0 Pt with a 5.2 s search limit per run.

| Settlement | AUTO allowance | Targets reached | Manual segments | AUTO segments | AUTO segments with power bonuses |
| --- | ---: | ---: | ---: | ---: | ---: |
| VS | 0 | 20/20 | 31 | 0 | 0 |
| VS | 10 | 20/20 | 0 | 35 | 21 |
| Festival simulation | 0 | 20/20 | 35 | 0 | 0 |
| Festival simulation | 10 | 20/20 | 0 | 38 | 29 |

The targets were 293, 310, 321, 349, 377, 400, 456, 500, 732, 987, 1,001, 1,080, 1,234, 1,705, 2,000, 2,500, 3,000, 4,444, 5,000 and 10,000 Pt. All 139 segments matched the per-play and cumulative Pt checks and had a range containing the expected normal score. Every manual card had zero event increments. The fixed-team single-song solver reproduced all 66 manual scores. The independent per-note reference reproduced both scores for all 73 AUTO segments. The [small-roster tests](../../tests/bandori-score-control.test.mjs) also exercise mixed routes, shared formations and separate boosted peaks.

### Earlier VS and Team Live Festival Free Live check on 2026-12-16

Before the manual card restriction, local changes on `f73f3a15` produced WASM `d6d1c9ae`. The offline check used P10 (1,946 cards) from anonymized CN pack `bd3174a8`, song 595 EXPERT, 100% PERFECT, a target of 10,000 Pt from zero and both Boost permissions enabled. VS used event 326. The pack lacks a Festival event, so the Festival simulation changed only the base and divisor, holding the chart and card bonuses fixed.

| Settlement | AUTO allowance | Plays | AUTO plays | Boosts | Changes |
| --- | ---: | ---: | ---: | ---: | ---: |
| VS | 0 | 4 | 0 | 4 | 1 |
| VS | 10 | 7 | 7 | 7 | 1 |
| Festival simulation | 0 | 7 | 0 | 5 | 1 |
| Festival simulation | 10 | 10 | 10 | 9 | 1 |

All 13 segments matched fixed-team single-song scoring for manual plays and the per-note reference for AUTO, with and without event bonuses. Per-play and cumulative Pt matched throughout, and every normal expectation fell in its displayed range. This offline check does not verify server settlements.

### Comparing 10 and 100 AUTO uses on 2026-11-29

The paired runs used anonymized profile pack `bd3174a8`, WASM `91b398dd`, CN Story event 1, song 1 EXPERT, 100% PERFECT and a starting balance of 0 Pt. Times are the median of three local WASM calls on the same input per allowance, excluding profile preparation. The first three examples use the full roster and allow Boosts for the approach.

| Profile | Target Pt | Boosted AUTO | 10 uses | 100 uses | Result with 100 uses |
| --- | ---: | --- | ---: | ---: | --- |
| P10 | 7,722 | Off | 388 ms | 84 ms | 39 AUTO plays |
| P10 | 1,000,123 | Off | 394 ms | 410 ms | 100 AUTO plays |
| P01 | 130,117 | On | 20 ms | 1,075 ms | 99 AUTO plays |
| P06, fixed team A and its area items, zero Boosts | 1,000,001 | Off | 13 ms | 10 ms | Proven unreachable: manual and AUTO yields are both even (200 and 118 Pt) |

### Team Live Festival on 2026-11-28

With CN event 324, song 595 EXPERT, 100% PERFECT, pack bd3174a8 and P10’s 1,946 cards, the planner covered a 10,000 Pt gap in six manual plays. One two-Boost play yielded 6,890 Pt, four zero-Boost plays yielded 689 Pt each, and the final zero-Boost play yielded 354 Pt. The local run including input preparation took 412 ms. The existing Festival settlement table independently verified every leg against a loss and fifth place. A separate 149 Pt gap was proven unreachable in 221 ms.

### First-song Medley on 2026-11-28

The runs used CN Medley event 323, song 595 EXPERT, 100% PERFECT, ten AUTO credits and the full roster, starting at 10,000 Pt. The anonymized pack digest was `bd3174a8` and the WASM digest was `23b62ae0`. Each time is one local measurement including input preparation and WASM search. Every segment was checked against the first-song settlement formula, and a separate per-note reference verified each AUTO score.

| Profile | Gap | Approach Boosts | AUTO finish Boosts | Result | Time |
| --- | ---: | --- | --- | --- | ---: |
| P01 (298 cards) | 29 | On | Off | Proven unreachable, below the 30 Pt base | 28 ms |
| P01 | 1,000 | On | Off | 6 manual plays, then 10 zero-Boost AUTO plays | 50 ms |
| P10 (1,946 cards) | 10,000 | Off | Off | 40 manual plays, then 10 zero-Boost AUTO plays | 257 ms |
| P10 | 10,000 | Off | On | 9 AUTO plays throughout | 1,662 ms |
| P10 | 10,000 | On | Off | 8 manual plays, then 10 zero-Boost AUTO plays | 390 ms |
| P10 | 10,000 | On | On | 9 AUTO plays throughout | 2,369 ms |

Both all-AUTO routes earned 1,710 Pt five times at three Boosts, 1,140 Pt once at two Boosts, then 114, 114 and 82 Pt at zero Boosts. Public regressions also cover a five-card profile, regional AUTO scores for all four servers, and planning in the browser when only the first chart is available.

### Continuous AUTO finishes and independent Boost permissions on 2026-11-28

CN profile P10 starts at 10,000 Pt and targets 17,722 Pt with ten AUTO plays left. The event is Story event 1, the chart is song 1 EXPERT, and manual accuracy is 100% PERFECT. All four settings cover the same 7,722 Pt gap exactly.

| Approach Boosts | AUTO finish Boosts | Manual plays before AUTO | Continuous AUTO finish | Total plays | Team changes |
| --- | --- | --- | --- | ---: | ---: |
| Off | Off | 7 zero-Boost plays at 516 Pt | 10 zero-Boost plays at 411 Pt | 17 | 1 |
| On | Off | 1 one-Boost play for 3,100 Pt and 2 zero-Boost plays at 256 Pt | 10 zero-Boost plays at 411 Pt | 13 | 2 |
| Off | On | None | 1 two-Boost play for 4,110 Pt, then 8 zero-Boost plays at 411 Pt and 1 at 324 Pt | 10 | 1 |
| On | On | None | Same as the previous row | 10 | 1 |

Profile pack `bd3174a8` and WASM `01ae8fc6` produced 250 routes, 55 proofs of unreachability, three ineligible rosters and one intentional cancellation across 309 requests on ten profiles. The 308 normal requests took a median of 36 ms, a 95th percentile of 344 ms and a maximum of 1.951 s from local normalization to result. Each route was checked for stage yields, Boosts and AUTO credits. Independent forward enumeration covered five small rosters, four switch combinations, three allowances and 140 gaps, checking 8,400 cases for reachability, continuous AUTO Pt, zero-Boost AUTO ending Pt and boosted manual Pt on the highest-yield team. The browser exercised all four settings through the actual Worker and WASM.

### In-game AUTO verification on 2026-11-28

The fixed profile pack `bd3174a8` and WASM `48d74bf8` produced 246 exact model routes, 55 unreachable targets, three ineligible rosters and one intentional cancellation in 305 requests. The 304 normal requests took a median of 27 ms, a 95th percentile of 216 ms and a maximum of 0.907 s from local normalization to output. The 70 requests with an AUTO allowance used nine CN profiles. The tenth profile's designated event was VS. All returned AUTO segments were checked with a separate note-by-note reference and verified against the single shared quota. Two fixed lineups near Pt boundaries on P03 and P06 reproduced 675,832 song score for 265 Pt and 570,400 for 128 Pt, respectively.

With two uses on P01, event 1, song 1 EXPERT, a 315 Pt finish used two zero-Boost AUTO plays worth 159 and 156 Pt with one team change. A 295 Pt finish used 136 and 159. Public regressions cover a pair whose teams were both missing from the initial sample, a three-Boost direct AUTO hit, and switching from manual to AUTO on one team. In Chrome, the same six-card fixture on the CN and JP profile paths produced modeled AUTO song scores of 53,220 and 79,836, worth 55 and 57 Pt per play.

### Verified highest-yield approach on 2026-11-28

With the same ten CN profiles (pack `bd3174a8`) and WASM `aa16dd17`, 235 runs produced 186 exact routes, 45 proofs that the target was unreachable, three proofs that no team met the requirements and one manual cancellation. For the 234 normal requests, local input preparation and WASM search took a median of 38 ms, a 95th percentile of 301 ms and a maximum of 1.040 s. Acceptance independently re-scored every segment and checked that all boosted plays used the same team at the certified maximum yield.

For story event 1, song 1 on EXPERT and 100% PERFECT, the original single-song optimizer separately solved every eligible skill group to optimality on two rosters. P01 had 298 cards in the roster and 13 eligible groups, with a maximum zero-Boost gain of 189 Pt. P10 had 1,946 cards, 75 eligible groups and 108 available area configurations, with a maximum gain of 620 Pt. Both matched the parking planner.

For P10 going from 10,000 to 82,480 Pt on the same normalized input (`c0ad2943`), the previous version spent 27 Boosts, including a three-Boost play for 2,640 Pt. The new route uses seven three-Boost plays at 9,300 Pt and one two-Boost play at 6,200 Pt, reaching 81,300. One zero-Boost play on the same team adds 620 Pt. Two more zero-Boost plays at 280 Pt on the second team reach the target. The route takes 11 plays, 23 Boosts and one change. From clicking to seeing the route in desktop Chrome on the development server took 664 ms on first use and 433 ms with the Worker already loaded. The fixture profile and master data were ready before clicking, and the browser's WASM digest matched the tested artifact.

### Historical acceptance on 2026-11-27 (previous approach policy)

The Windows x64 run used an Intel Core i7-9750H, Node 26.12.1, fixture pack `bd3174a8` and WASM `e2851dad`. Of 234 normal requests, 186 returned exact routes, 45 proved the requested gap impossible, and three proved the roster could not form a team under the selected conditions. A separate request exercised manual cancellation. The isolated run had a median of 24 ms, a 95th percentile of 65 ms and a maximum of 723 ms. A second run alongside the production build and tests peaked at 3.747 seconds and returned identical route segments and proof statuses.

The slowest case had 1,946 cards and an 83 Pt gap that allowed only one play. Bounds for skill groups and event bonuses ruled out whole groups of teams, and scoring the remaining candidates proved no team could earn exactly 83 Pt. A mission case had a gap of 220 Pt. Its main team and mandatory support contributions established a lower bound of 224 Pt per play, proving the target impossible in 22 ms.

Twelve small-gap cases originally recommended one change. Targeted searches found a one-play, zero-change 521 Pt route for five different profiles and proved one change necessary in the other seven cases. Three profiles could close a 525,689 Pt gap without changing teams by playing 1,009 times at 521 Pt with zero Boosts. Of 186 feasible routes, 185 proved their finish used the fewest possible changes for its handoff. The remaining case returned a compact exact route for a gap of 9,007,199,254,740,881 Pt near the integer input limit.

In desktop Chrome, the same WASM returned a nine-play route with one team change from 10,000 to 82,480 Pt. The profile and master data came from fixed local APIs and were ready before clicking. The first click took 1.188 seconds to show the route, including WASM loading, and a second click using the same Worker took 0.677 seconds. The 83 Pt impossibility proof took 2.982 seconds from clicking to display. The browser regression also held the first WASM download open to verify manual cancellation, the 30-second stop, and a subsequent fresh search.
