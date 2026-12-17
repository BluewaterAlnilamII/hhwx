# Single-song team builder · Parking requirements, draft v3

[中文版](score-control-requirements.zh-CN.md) · [Implementation and verification](score-control.md)

Work backward from the target. Prefer the exact route with the largest continuous AUTO finish in Pt. For equal coverage, prefer the larger zero-Boost ending, then more approach Pt from boosted plays on the best manual team, then fewer changes and plays.

The reference is **Park** mode in the [Bestdori Team Builder](https://bestdori.com/tool/teambuilder). It uses teams with matching skills and skill levels to plan zero-Boost routes for gaps up to 1,000 Pt, combining at most two setups. This draft retains the card requirement and adds larger gaps, per-play Boost choices, and Mission Live events.

## What the player wants to do

> I want to stop at an exact cumulative Pt total and start continuous Auto Live as early as possible. I want to control Boost use separately for the manual approach and the automatic finish.

A plan uses one server, event, song, difficulty, and accuracy setting. It uses the profile, eligible cards, and area items selected in the single-song team builder. Both inputs are cumulative event Pt. Equal totals mean the player has arrived. Once the current total exceeds the target, further play cannot bring it back down.

**Planning starts with target Pt minus current Pt.** The player provides a card pool. The planner must find the actual teams, items, song-score ranges, Boosts, and play counts that can fill that gap. Which per-play yields the roster supports, and whether a route exists at all, are unknown at the start.

## Eligible events and play conditions

| Event | Play conditions |
| --- | --- |
| Legacy Normal events and Live Goals | Use Free Live and convert song score to event Pt with the formula for the selected event and period. |
| Challenge Live events | Use Free Live, the part of the event where players earn Challenge Points. |
| Mission Live events | Use Free Live. For each main team, include the bonus from the support band that the game selects automatically for that team. |
| VS rooms | Settlement placement defaults to fourth and can be set to fifth. Use fourth for the confirmed two-player setup where the partner stays at zero or leaves at the start. Choose fifth when the player's method consistently settles in fifth. Each of the player's five members activates once, the leader activates again in the sixth window, and there is no Fever. |
| Medley Live | Play the first song of a Free Medley with the first team, then settle at intermission. Manual and AUTO are supported. |
| Team Live Festival (5v5) rooms | Play manually, prevent FEVER, and finish fifth on the losing team on every play. |
| Free Live in VS and Team Live Festival | Manual play requires five cards without event power bonuses. AUTO accepts all eligible cards. Calculate Pt from event scores and show the expected normal score and its range for both methods. |

For the first version, require **all five main-team cards to have the same skill ID and skill level**. With a given pattern of play, the same skill then occupies each window regardless of activation order. Actual judgments, combo, and skill conditions can still affect the score. Each route must give the inclusive song-score range that earns its stated Pt. A predicted score inside that range is insufficient to guarantee the player's result. See the [single-song scoring model](single-song-algorithm.md) for its assumptions and known differences from the game.

### Settling a medley after the first song

Place the chosen song first in a Free Medley. Clear it and use Quit Live on the intermission screen. The CN notice confirms that the cleared song earns event Pt and its Boosts are consumed on reaching intermission. To enter in the game, the player fields three five-member teams. Each card can appear on only one team. Different cards of the same character can occupy different teams. [Official CN Medley rules](https://l3-prod-all-web-bd.bilibiligame.net/static/webview/information/272event.html)

Use the single-song planner. Select five cards from the available roster for the first team and plan the route using the first song's medley score and event Pt. Team eligibility checks apply only to the first team. Event bonuses affect member power and therefore the first song's score. The formula below assumes optional CN Fever stamps are off in events that offer them.

The supplied formula agrees with a JP player's first-song parking record. Clearing one song earns `(30 + floor(first song score / 18,500)) × first song Boost multiplier`. Completion bonuses for one, two and three songs are 30, 65 and 100. Zero, one, two and three Boosts multiply by 1, 5, 10 and 15. The first song starts with zero combo. Integer route planning can be reused with the first song scored under medley team, combo and skill rules. The official JP FAQ confirms that Medley supports AUTO and shares its daily allowance with Free LIVE. The official notice does not give the divisor or base constants, and no new in-game settlement was captured in this review. [Player's parking record](https://ameblo.jp/rinerudgw/entry-12738170865.html) · [Official JP FAQ](https://bang-dream.bushimo.jp/faq/) · [Medley scoring model](medley-foundation.md)

## In-game Auto Live (additional requirements)

Free Live supports Auto Live during Mission, Live Goals, VS, Team Live Festival and the CP-earning part of Challenge. CP-spending Challenge Live, VS rooms and Festival rooms have no Auto Live switch. Stage Challenge is a separate mode with its own Auto Live option. Medley allows the player to choose Auto Live for individual songs. The single-song entry follows the scope in the table above. Completing a Live Goal for the first time can award additional event Pt. A plan covering play earnings alone should state this condition. [Official game FAQ](https://bang-dream.bushimo.jp/faq/) · [CN Challenge event rules](https://l3-prod-all-web-bd.bilibiligame.net/static/webview/information/281event.html) · [Live Goal rewards](https://www.taptap.cn/moment/156385471444814954) · [Stage Challenge update](https://www.bilibili.com/opus/1252226923103256600)

The player chooses whether the manual approach and AUTO finish may spend Boosts independently. The planner assigns Boosts within those permissions, labels each segment with its playing method and calculates that method’s song score and event Pt. The APK determines how each note is scored. The regional master data supplies the AUTO note factor (`masterCommonConfigMap` row 156, `auto_live_note_factor`), daily limit (row 155, `auto_live_play_count`) and reset-hour setting (row 32, `date_change_hour`).

| Region | APK checked | Master snapshot checked | AUTO note factor | Daily limit | Reset-hour setting |
| --- | --- | --- | ---: | ---: | ---: |
| CN | 10.1.3 | `2026080713000000` | 0.50 | 10 | 4 |
| JP | 10.1.1, 10.1.3 | `20260805110509` | 0.75 | 10 | 4 |
| EN | 9.4.0 (118) | `9.3.0.100` | 0.75 | 10 | 8 |
| TW | 9.4.0 (225) | `9.4.0.15` | 0.75 | 10 | 4 |

Free and Medley share the balance for the regional game day. The planner accepts the number of Auto Lives available for the route (0–100, default 10). The approach and finish share that balance. A single-song Auto Live costs one use and a manual play costs zero. If mixed play is allowed, calculate and verify any manual plays needed beyond the remaining budget. Replanning uses both actual cumulative Pt and the updated balance. [Official JP FAQ](https://bang-dream.bushimo.jp/faq/)

All four clients bypass the manual judgment multiplier for AUTO and use PERFECT for judgment-dependent skills. In `InGameOneFrameJudgementController.getComboCorrectionRate`, AUTO returns the regional factor at every combo count. For each ordinary scoring note in Free Live, `calcAddScore` multiplies its base score by that factor and truncates, then multiplies the integer by the active skill multiplier and truncates again. Both multiplications use single-precision floats. For example, in EN or TW a base score of 1,000 with no skill bonus contributes 750 at both 1 combo and 500 combo. Sum the note scores before applying the event Pt formula.

Free Live reports the regular and event-adjusted song scores separately. To test for a further server-side AUTO adjustment to event Pt, compare manual and AUTO settlements for the same event, team, Boost setting and event-adjusted score bin. Account separately for `missionRewardEventPoint` in a Live Goals result. The local package checks cover client scoring.

For Free Live during VS and Team Live Festival, determine manual eligibility from each card’s three event stat increments after applying profile settings. Only cards with three zero increments may enter the manual pool. Keep AUTO available even if there is no manual team. A team with a bonus may contribute only AUTO yields, including at the handoff and in boosted plays. Preserve both methods for a team without bonuses. Placement and win/loss conditions apply only to the rooms. See the [parking guide](score-control.md) for Free Live formulas and score ranges.

Acceptance cases should cover 0, 1, 10 and 100 remaining uses, a three-play route after eight uses, a single three-Boost Auto Live hitting the target, and regional and manual/AUTO yields for one team. A three-Boost Auto Live yields fifteen times its zero-Boost event Pt and costs one Auto Live use. Switching playing method on the same setup costs zero team changes, but the planner must use the new yield. A manual-only impossibility proof covers only the manual yields. Validate the implementation against in-game results for each supported region, recording the song score, change in cumulative event Pt, remaining uses, server and master-data version.

## Known properties for algorithm design

### Route design for in-game AUTO

For an eligible Free Live or the first song of a Free Medley, ask for the remaining Auto Lives in the selected profile's regional game day. Use 10 when the field is empty, accept integers from 0 to 100, and use manual play when set to zero. Each segment shows the playing method, repeat count and Boosts per play in its title, with event Pt per play and cumulative Pt alongside. The route summary shows the number of AUTO plays. The player updates the balance from the game. VS and Team Live Festival rooms use manual play. All parking routes assume FEVER stays inactive.

In Rust, calculate separate manual and AUTO zero-Boost yields for the same formation and items. Manual play uses the selected accuracy. AUTO scores each note with the profile region's factor and the active skill, then converts the event-adjusted song score to Pt. Two formations with the same manual yield can have different AUTO yields. Retain their configuration identities to recognize a switch to AUTO on the same team. Check rounding, skill windows and extra rewards against repeated plays and game results near event Pt boundaries.

Allow Boosts during the approach defaults on and controls manual play. Allow Boosts in the Auto Live finish defaults off and controls the final uninterrupted AUTO plays. Either permission can be enabled on its own. With both off every play uses zero Boosts.

Work backward from the target. Prefer the exact route with the largest continuous AUTO finish in Pt. For equal coverage, prefer the larger zero-Boost ending, then more approach Pt from boosted plays on the best manual team, then fewer changes and plays.

Certify the highest eligible zero-Boost event yield separately for manual and AUTO. Each method may spend Boosts only on a team earning its own maximum. The teams can differ. Every AUTO play uses one credit, including a three-Boost play.

### Zero-Boost event Pt as the per-play unit

Hold the roster, team, items, event, Live type, and actual song score fixed, as well as placement in VS rooms. Settle the integer event Pt with any applicable main-team and Mission Live support bonuses, then apply the Boost multiplier. The multipliers at 0, 1, 2, and 3 Boosts are **1, 5, 10, and 15**. The song-score range needed for a given base yield on that setup stays the same. A play that earns 163 Pt at zero Boosts gives 815, 1,630, or 2,445 Pt at 1, 2, or 3 Boosts respectively. [Official game FAQ](https://bang-dream.bushimo.jp/faq/) · [HHWX event Pt conversion](../../src/lib/bandori/team-builder/core/events.ts)

Let `S` contain all single-play zero-Boost yields attainable by eligible setups under the given play assumptions. At multiplier `m`, the single-play yields are exactly `{m × p | p ∈ S}`. This allows reuse of zero-Boost yields and the setups that attain them. If a proposed single-play gain is not divisible by its Boost multiplier, that play can be ruled out. If it is divisible, the quotient must still be an attainable zero-Boost yield.

With in-game Auto Live, keep separate zero-Boost yield sets for manual and AUTO play. AUTO repetitions are bounded by the remaining number of actual performances today. An unbounded sum over the union can yield an unplayable route and invalidate a minimum-change proof.

### What bounds can rule out

If an eligible setup exists, the fixed input has a definite minimum and maximum attainable zero-Boost yield. Given the complete yields, take their minimum and maximum and scale both by the multiplier for each Boost setting. Extrema observed on a subset of teams indicate what has been found so far. Establishing the true endpoints requires covering the remaining setups or proving that none can improve them. Event bonuses and Mission Live support can change with the main team, so the best song score need not give the most event Pt.

Any bounds that **hold for all eligible setups** can rule out a remainder even if no team attains either endpoint. For example, the first HHWX formula for legacy Normal events starts at 50 Pt with only nonnegative additions. This proves a lower bound of 50 Pt for a successful Free Live without searching the roster. An upper bound requires the full settlement formula. At zero event bonus and zero Boosts, a song score of 2,100,000 gives 206 Pt in the current HHWX formula, ruling out an upper bound of 200 Pt derived from the capped personal-score component alone. This example checks the HHWX model. [Event formulas](../../src/lib/bandori/team-builder/core/events.ts)

If every zero-Boost play yields between `L` and `U` Pt, a finish in `k` plays requires `k × L ≤ remaining Pt ≤ k × U`. For example, if all setups are proven to yield 163 to 174 Pt per play, 161 Pt is below even one play. A gap of 200 Pt also fails because one play earns at most 174 and two earn at least 326. Observing two teams in that range is insufficient for these exclusions. A remainder inside the bounds still needs a realizable combination of yields. The cost of obtaining sufficiently tight bounds, including whether exact endpoints are worthwhile, remains for algorithm design and measurement.

## Two phases of a route

**Approach.** Fill the part preceding the selected AUTO finish with manual plays. When approach Boosts are allowed, combine repeats on the best manual formation into three-, two- or one-Boost plays.

The continuous AUTO finish begins after the last manual play and ends at the target. When permitted, boosted AUTO plays precede zero-Boost AUTO. If the entire gap is attainable by AUTO, no manual approach is needed. Zero allowance and VS rooms use manual planning.

**Stop on the target.** The last play can be manual or AUTO, boosted or unboosted.

### Why the remainder matters

In this manual-only example the gap is **28,871 Pt**. Teams A and B earn 174 and 163 Pt at zero Boosts.

| Phase | Action | Pt gained | Gap after stage |
| --- | --- | ---: | ---: |
| Fast approach | Play team A ten times at 3 Boosts | 26,100 Pt | 2,771 Pt |
| Exact finish | Switch to B for 17 zero-Boost plays | 2,771 Pt | **0 Pt** |

At 2,771 Pt remaining, another 3-Boost play on A leaves 161 Pt, below both yields. Using 2 or 1 Boost leaves 1,031 or 1,901 Pt, and neither can be filled. Boost spending ends here. The remainder is exactly 17 × 163 Pt, requiring one change to B at the handoff.

## What counts as fewer team changes

When exact routes cover the same Pt with AUTO, the same Pt with zero-Boost AUTO, and the same Pt with boosted plays on the best manual team, prefer fewer team changes among the routes found, then fewer plays. The planner may return a playable route without trying every way to join manual and AUTO plays to prove the fewest possible changes.

Count changes by comparing the setups of consecutive plays, including at the handoff. Changing cards, leader, positions, or area items counts as one change even when several change at once. With the same setup, changing Boosts, changing the target score range, or switching from manual to AUTO counts as zero team changes.

Let `D` be the remaining Pt. If each finishing team uses one fixed zero-Boost yield, repeating one team gives `D = a × b`, and playing two teams in consecutive groups gives `D = a × b + c × d`. Here `a` and `c` are attainable Pt per play for the concrete setups. The positive integers `b` and `d` are their play counts. Add further terms for additional yields. The terms describe Pt earned in each group, while setup transitions determine the number of switches.

For a **326 Pt** gap, one candidate is a single play worth 326 Pt. Another is repeating a 163 Pt play twice with one setup. Both sums work arithmetically. To recommend the latter, find five eligible cards of distinct characters with matching skill IDs and levels, and available items. Use the team's event bonus and any applicable support points to derive the song-score range for 163 Pt. Check that the setup can score in that range on the specified chart at the selected accuracy. If the roster cannot produce 163 Pt, continue looking for other splits. Failure of that branch alone does not establish unreachability. If the same setup supports several playable ranges, their yields can also be combined.

For example, suppose the player has already entered the finish on team A with **1,900 Pt** to go. A earns 100 Pt at zero Boosts and B earns 200. Staying on A takes 19 plays and zero changes. Playing A once and then B nine times takes 10 plays and one change. Under the agreed priority, the former can be the default. Describe a route as using the fewest changes only once lower change counts have been ruled out. Proving the absolute fewest plays at the same change count is optional.

## What the player sees

- Show the stages the player actually needs to play. If a zero-Boost finish is needed, identify its first play. For each stage, show the five cards, leader, relevant positions and area items, Boosts per play, inclusive song-score range, Pt per play, repetitions, and cumulative stage-end Pt. The player can check the cumulative total after any play within a stage. The overview gives total plays, team changes, and Boosts spent.
- Starting Pt plus all per-play gains must equal the target for every recommended route. If actual Pt depart from the plan, keep the settings and replan from the actual cumulative total. If the player has already passed the target, explain that further play cannot lower their total.
- Show a verified route as soon as the search returns one, including when time runs out. Prefer fewer team changes among comparable routes. The minimum-change proof is for internal checks. Distinguish an ineligible card pool, no route found before timeout, and proven unreachability.

## Handoff and waiting time

1. **When does AUTO start?** At the earliest reachable handoff from which the player can finish continuously on AUTO. Each phase respects its own Boost permission.
2. **How long should the player wait?** The initial acceptance target is 30 seconds per page request, covering large gaps, difficult remainders and proven impossibility. Gaps can exceed 1,000 Pt and routes can use more than two setups. An unresolved search at the time limit displays that no route has been found yet. [Acceptance measurements](score-control.md)

## Remainders with no exact finish

An approach can leave a remainder that no zero-Boost route can fill even though another approach reaches the same target. A calculation should be able to set aside a hard remainder in time to consider other candidates, and avoid repeatedly spending time on the same unsuccessful work under identical conditions. How to establish unreachability, allocate search time, and decide whether to reuse intermediate results is left to algorithm design and measurement.

Skip handoffs excluded by valid per-play bounds. A remainder set aside because no suitable team has been found yet is still unresolved. Either case permits recommending another verified route and neither alone establishes that the player's original target is unreachable.

## Acceptance scenarios

- Use the 28,871 Pt example above to verify repeated plays on the strongest team and the handoff to a zero-Boost finish. Also cover the same approach team dropping to 2 Boosts when 3 overshoot, dropping to 1 when 2 also overshoot, and starting directly at zero Boosts.
- Cover an exact hit at each of 1, 2, and 3 Boosts. The route ends on that play and has zero finishing plays. At handoff, changing only area items counts as one switch, changing cards, leader, and items together also counts as one, and changing only Boosts counts as zero.
- Measure time to a feasible route for a target with several possible handoffs, including an unreachable or hard-to-decide remainder and another with a valid finish. Also measure waiting time on a genuinely unreachable target and check that timeout results report only conclusions supported by the available evidence.
- Verify all four Boost permission combinations on the same roster, gap and allowance. Use the 1,900 Pt example separately for minimum changes in a manual-only finish.
- Use the same 326 Pt gap with two different card pools. Verify the two-play route on a pool that can supply a 163 Pt setup. On a pool that cannot, exclude that route and continue considering other exact splits.
- Verify that the per-play score ranges give the stated event Pt, stage totals, and final target. Cover Mission Live support changes when switching main teams, and both a zero-scoring partner and an early departure in VS Live.
- After a shortfall the player can replan from the new total. Distinguish already at target, past target, no route found yet, and proven unreachable.
