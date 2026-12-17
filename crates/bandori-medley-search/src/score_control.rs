//! Connect scored, executable teams to the integer event-Pt route search.
use std::cell::{Cell, RefCell};
use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::score_control_route::{
    AutoRouteCandidate, AutoRouteLeg, AutoRouteSearch, RouteCandidate, RouteLeg, RouteSearch,
    compare_approach, plan_auto_route, plan_route, plan_route_with_approach,
};
use crate::score_control_teams::{
    ControlLive, ScoreControlTeamV1, TeamGeneration, auto_parameters, auto_upper_bound,
    generate_auto_bin, generate_auto_range, generate_mode_peak, generate_teams_for,
    minimum_points_for,
};
use crate::{
    SearchError, SearchErrorCode, SearchIncompleteReasonV1, SearchStopReason, SingleEventRuleV1,
    SingleSearchInputV1, SingleTargetV1,
};

const JS_SAFE_INTEGER: u64 = (1 << 53) - 1;
const BOOST: [u64; 4] = [1, 5, 10, 15];

#[path = "score_control_normal.rs"]
mod normal;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum ProfileServer {
    Jp,
    En,
    Tw,
    Cn,
}

impl ProfileServer {
    fn auto_factor(self) -> f32 {
        match self {
            Self::Cn => 0.5,
            Self::Jp | Self::En | Self::Tw => 0.75,
        }
    }
}

#[derive(Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
enum PlayMode {
    Manual,
    Auto,
}

#[derive(Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct EntryTeam {
    configuration_index: usize,
    member_instance_ids: [u32; 5],
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ScoreControlInput {
    single: SingleSearchInputV1,
    current_pt: u64,
    target_pt: u64,
    finish_only: bool,
    #[serde(default)]
    allow_auto_finish_boost: bool,
    #[serde(default)]
    medley_first_song: bool,
    versus_formula: Option<u8>,
    festival_formula: Option<u8>,
    versus_placement: Option<u8>,
    entry_team: Option<EntryTeam>,
    server: Option<ProfileServer>,
    #[serde(default)]
    auto_remaining: u8,
}

impl ScoreControlInput {
    fn live(&self) -> ControlLive {
        if self.medley_first_song {
            ControlLive::MedleyFirstSong
        } else if let Some(formula) = self.festival_formula {
            ControlLive::FestivalLossFifth { formula }
        } else if let Some(formula) = self.versus_formula {
            ControlLive::Versus {
                formula,
                placement: self.versus_placement.unwrap_or(4),
            }
        } else {
            ControlLive::Free
        }
    }
}

pub fn decode_score_control_input(json: &str) -> Result<ScoreControlInput, SearchError> {
    let input: ScoreControlInput =
        serde_json::from_str(json).map_err(|e| SearchError::decode_failed(e.to_string()))?;
    input.single.validate()?;
    if let Some(placement) = input.versus_placement
        && (input.versus_formula.is_none() || !matches!(placement, 4 | 5))
    {
        return Err(SearchError::new(
            SearchErrorCode::UnsupportedRules,
            "versusPlacement",
            "settlement placement requires a VS room and must be 4 or 5",
        ));
    }
    if input.auto_remaining > 100
        || (input.auto_remaining > 0 && (input.server.is_none() || !input.live().allows_auto()))
    {
        return Err(SearchError::new(
            SearchErrorCode::UnsupportedRules,
            "autoRemaining",
            "AUTO requires Free LIVE or a medley first song, the profile server, and a remaining allowance of 0 to 100",
        ));
    }
    if input.current_pt.max(input.target_pt) > JS_SAFE_INTEGER {
        return Err(SearchError::new(
            SearchErrorCode::CountOverflow,
            "targetPt",
            "Pt totals must be JavaScript safe integers",
        ));
    }
    let single = &input.single;
    if input.auto_remaining > 0 {
        // AUTO accumulates equipment percentages in f32 before multiplying by
        // card stats. Tiny card stats can keep the f64 song score finite even
        // when the intermediate percentage cannot be represented by the client.
        for configuration in &single.area_configurations {
            let mut totals = [0.0_f32; 3];
            for id in &configuration.selected_area_item_ids {
                let item = single
                    .area_items
                    .iter()
                    .find(|item| item.area_item_id == *id)
                    .expect("validated area configuration");
                for (total, rate) in totals.iter_mut().zip(item.parameter_rates) {
                    *total += (rate * 100.0) as f32;
                }
            }
            if totals.iter().any(|total| !total.is_finite())
                && auto_parameters(single, &configuration.selected_area_item_ids)
                    .iter()
                    .zip(&single.cards)
                    .any(|(stats, card)| !card.is_excluded && stats.iter().any(|v| !v.is_finite()))
            {
                return Err(SearchError::new(
                    SearchErrorCode::InvalidAreaItem,
                    "single.areaConfigurations",
                    "equipped percentages exceed the AUTO scoring range",
                ));
            }
        }
    }
    let valid_rule = match (input.live(), single.event_rule) {
        (
            ControlLive::MedleyFirstSong | ControlLive::FestivalLossFifth { formula: 0..=2 },
            SingleEventRuleV1::None,
        ) => {
            input.versus_formula.is_none()
                && !(input.medley_first_song && input.festival_formula.is_some())
                && !single.mission_support
                && single.target == SingleTargetV1::Score
                && single.point_bonus_rates.iter().all(|&rate| rate == 0.0)
        }
        (ControlLive::Versus { formula: 0..=2, .. }, SingleEventRuleV1::None) => {
            !single.mission_support && single.target == SingleTargetV1::Score
        }
        (ControlLive::Free, SingleEventRuleV1::Normal { base, .. }) => {
            base >= 1.0 && single.target == SingleTargetV1::EventPoint
        }
        _ => false,
    };
    if !valid_rule || single.other_skills.is_some() || single.fever.contains(&true) {
        return Err(SearchError::new(
            SearchErrorCode::UnsupportedRules,
            "single.eventRule",
            "score control requires a supported settlement with only the player's skills and no FEVER",
        ));
    }
    if let Some(team) = input.entry_team {
        let mut characters = HashSet::new();
        if team.configuration_index >= single.area_configurations.len()
            || !team.member_instance_ids.iter().all(|&id| {
                single
                    .cards
                    .get(id as usize)
                    .is_some_and(|c| characters.insert(c.character_id))
            })
        {
            return Err(SearchError::new(
                SearchErrorCode::InvalidCard,
                "entryTeam",
                "expected five distinct owned characters and a valid area configuration",
            ));
        }
    }
    Ok(input)
}

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
struct Diagnostics {
    evaluated_teams: u64,
    candidate_yields: usize,
    exhaustive: bool,
    maximum_team_pt: Option<u64>,
    maximum_team_pt_proven: bool,
    maximum_auto_team_pt: Option<u64>,
}

#[derive(Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Status {
    Found,
    Impossible,
    NoEligibleTeam,
    AlreadyAtTarget,
    PastTarget,
    Incomplete,
}

#[derive(Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
enum ImpossibilityProof {
    BelowMinimum { minimum_pt: u64 },
    Exhaustive,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Segment {
    phase: &'static str,
    play_mode: PlayMode,
    member_instance_ids: [u32; 5],
    configuration_index: usize,
    total_power: f64,
    point_bonus_rate: f64,
    model_score: u64,
    min_score: u64,
    max_score: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    normal_score: Option<normal::NormalScore>,
    boost: u8,
    plays: u64,
    pt_per_play: u64,
    end_pt: u64,
    support_instance_ids: Vec<u32>,
    support_power: f64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScoreControlResult {
    status: Status,
    reason: Option<SearchIncompleteReasonV1>,
    proof: Option<ImpossibilityProof>,
    segments: Vec<Segment>,
    plays: u64,
    changes: usize,
    fire_used: u64,
    auto_used: u64,
    minimum_finish_changes_proven: bool,
    diagnostics: Diagnostics,
}

impl ScoreControlResult {
    fn empty(status: Status) -> Self {
        Self {
            status,
            reason: None,
            proof: None,
            segments: Vec::new(),
            plays: 0,
            changes: 0,
            fire_used: 0,
            auto_used: 0,
            minimum_finish_changes_proven: false,
            diagnostics: Diagnostics::default(),
        }
    }

    // Compare closing routes from the same cumulative Pt and the exact same active team.
    fn handoff(
        &self,
        mut points: u64,
        mut active: Option<EntryTeam>,
    ) -> (u64, Option<EntryTeam>, usize) {
        let mut approach_changes = 0;
        for leg in self
            .segments
            .iter()
            .take_while(|leg| leg.phase == "approach")
        {
            let next = EntryTeam {
                configuration_index: leg.configuration_index,
                member_instance_ids: leg.member_instance_ids,
            };
            approach_changes += usize::from(active.is_some_and(|team| team != next));
            active = Some(next);
            points = leg.end_pt;
        }
        (points, active, self.changes - approach_changes)
    }

    fn consider(
        &mut self,
        mut other: Self,
        start: u64,
        entry: Option<EntryTeam>,
        automatic: bool,
        auto_remaining: u8,
    ) {
        let (points, active, mut finish_changes) = self.handoff(start, entry);
        let (other_points, other_active, mut other_finish_changes) = other.handoff(start, entry);
        let same_handoff = points == other_points && active == other_active;
        if auto_remaining > 0 {
            let priority = |r: &Self| {
                let mut auto = 0;
                let mut free = 0;
                let mut approach = 0;
                for s in &r.segments {
                    let pt = s.pt_per_play * s.plays;
                    if s.play_mode == PlayMode::Auto {
                        auto += pt;
                        if s.boost == 0 {
                            free += pt;
                        }
                    } else if s.boost > 0 {
                        approach += pt;
                    }
                }
                (
                    auto,
                    free,
                    approach,
                    std::cmp::Reverse(r.changes),
                    std::cmp::Reverse(r.plays),
                    r.minimum_finish_changes_proven,
                )
            };
            if priority(&other) > priority(self) {
                *self = other;
            }
            return;
        }
        let actions = |leg: &Segment| {
            (
                leg.pt_per_play / BOOST[leg.boost as usize],
                leg.boost,
                leg.plays,
            )
        };
        let order = compare_approach(
            self.segments.iter().map(actions),
            other.segments.iter().map(actions),
        )
        .then_with(|| {
            if same_handoff {
                (other_finish_changes, other.plays).cmp(&(finish_changes, self.plays))
            } else {
                (other.plays, other_finish_changes).cmp(&(self.plays, finish_changes))
            }
        })
        .then_with(|| other.changes.cmp(&self.changes))
        .then_with(|| self.auto_used.cmp(&other.auto_used))
        .then_with(|| {
            self.minimum_finish_changes_proven
                .cmp(&other.minimum_finish_changes_proven)
        });
        if order.is_lt() {
            std::mem::swap(self, &mut other);
            std::mem::swap(&mut finish_changes, &mut other_finish_changes);
        }
        if same_handoff && auto_remaining == 0 {
            // Identical cumulative Pt and active formation make the two
            // zero-boost suffixes interchangeable without changing an earlier play.
            let finish = |r: &Self| r.segments.partition_point(|s| s.boost != 0);
            let mine = finish(self);
            let theirs = finish(&other);
            let plays = |segments: &[Segment]| segments.iter().map(|s| s.plays).sum::<u64>();
            let my_plays = plays(&self.segments[mine..]);
            let other_plays = plays(&other.segments[theirs..]);
            let same_changes = finish_changes == other_finish_changes;
            let certified = (same_changes && self.minimum_finish_changes_proven)
                || other.minimum_finish_changes_proven;
            let finish_rank = |changes, count| (automatic && count > 1, changes, count);
            if finish_rank(other_finish_changes, other_plays)
                < finish_rank(finish_changes, my_plays)
            {
                self.changes = self.changes - finish_changes + other_finish_changes;
                self.plays = self.plays - my_plays + other_plays;
                self.segments.truncate(mine);
                self.segments
                    .extend(other.segments.into_iter().skip(theirs));
                self.minimum_finish_changes_proven = certified;
            } else if same_changes {
                self.minimum_finish_changes_proven = certified;
            }
        }
    }
}

fn hydrate(
    input: &ScoreControlInput,
    witnesses: &[ScoreControlTeamV1],
    legs: &[AutoRouteLeg],
    maximum: Option<u64>,
    auto_peak: Option<u64>,
    proven: bool,
) -> Result<ScoreControlResult, SearchIncompleteReasonV1> {
    let mut result = ScoreControlResult::empty(Status::Found);
    let mut previous = input.entry_team;
    let mut total = input.current_pt;
    let mut finish = input.finish_only;
    let mut boosted_team = [None; 2];
    let has_auto = legs.iter().any(|leg| leg.auto);
    let mut auto_started = false;
    let mut free_auto_started = false;
    for leg in legs {
        let team = witnesses
            .get(leg.candidate)
            .ok_or(SearchIncompleteReasonV1::InternalFailure)?;
        let key = EntryTeam {
            configuration_index: team.configuration_index,
            member_instance_ids: team.member_instance_ids,
        };
        let multiplier = BOOST
            .get(leg.boost as usize)
            .ok_or(SearchIncompleteReasonV1::InternalFailure)?;
        if leg.plays == 0
            || (!leg.auto && (auto_started || (finish && leg.boost != 0)))
            || (leg.auto && leg.boost > 0 && (!input.allow_auto_finish_boost || free_auto_started))
        {
            return Err(SearchIncompleteReasonV1::InternalFailure);
        }
        auto_started |= leg.auto;
        free_auto_started |= leg.auto && leg.boost == 0;
        finish |= leg.boost == 0 || leg.auto;
        let (base_pt, model_score, min_score, max_score, play_mode) = if leg.auto {
            let a = team
                .auto
                .as_ref()
                .ok_or(SearchIncompleteReasonV1::InternalFailure)?;
            result.auto_used = result
                .auto_used
                .checked_add(leg.plays)
                .filter(|&used| used <= u64::from(input.auto_remaining))
                .ok_or(SearchIncompleteReasonV1::InternalFailure)?;
            (
                a.points,
                a.model_score,
                a.score_min,
                a.score_max,
                PlayMode::Auto,
            )
        } else {
            (
                team.points,
                team.model_score,
                team.score_min,
                team.score_max,
                PlayMode::Manual,
            )
        };
        if base_pt == 0 || model_score < min_score || max_score.is_some_and(|max| model_score > max)
        {
            return Err(SearchIncompleteReasonV1::InternalFailure);
        }
        if leg.boost > 0
            && ((if leg.auto { auto_peak } else { maximum }) != Some(base_pt)
                || *boosted_team[usize::from(leg.auto)].get_or_insert(key) != key)
        {
            return Err(SearchIncompleteReasonV1::InternalFailure);
        }
        let pt = base_pt
            .checked_mul(*multiplier)
            .ok_or(SearchIncompleteReasonV1::ArithmeticOverflow)?;
        total = pt
            .checked_mul(leg.plays)
            .and_then(|n| n.checked_add(total))
            .filter(|&n| n <= input.target_pt)
            .ok_or(SearchIncompleteReasonV1::InternalFailure)?;
        result.plays += leg.plays;
        result.fire_used += u64::from(leg.boost) * leg.plays;
        result.changes += usize::from(previous.is_some_and(|p| p != key));
        previous = Some(key);
        result.segments.push(Segment {
            phase: if leg.auto || (!has_auto && finish) {
                "finish"
            } else {
                "approach"
            },
            member_instance_ids: team.member_instance_ids,
            configuration_index: team.configuration_index,
            total_power: team.total_power,
            point_bonus_rate: team.point_bonus_rate,
            model_score,
            min_score,
            max_score,
            normal_score: None,
            play_mode,
            boost: leg.boost,
            plays: leg.plays,
            pt_per_play: pt,
            end_pt: total,
            support_instance_ids: team.support_instance_ids.clone(),
            support_power: team.support_power,
        });
    }
    if total != input.target_pt {
        return Err(SearchIncompleteReasonV1::InternalFailure);
    }
    result.minimum_finish_changes_proven = proven;
    Ok(result)
}

struct Candidates<'a> {
    input: &'a ScoreControlInput,
    gap: u64,
    lower: u64,
    yields: HashSet<(u64, u64)>,
    witnesses: Vec<ScoreControlTeamV1>,
    routes: Vec<RouteCandidate>,
    entry: Option<usize>,
    best: Option<ScoreControlResult>,
    approach_pt: Option<u64>,
    auto_peak: Option<u64>,
}

fn manual_legs(legs: Vec<RouteLeg>) -> Vec<AutoRouteLeg> {
    legs.into_iter()
        .map(|l| AutoRouteLeg {
            candidate: l.candidate,
            boost: l.boost,
            plays: l.plays,
            auto: false,
        })
        .collect()
}

fn uniform_route(
    pt: u64,
    gap: u64,
    finish_only: bool,
) -> Result<Vec<RouteLeg>, SearchIncompleteReasonV1> {
    // The exact yield was just witnessed and divides the gap. Reuse boost
    // compression so an automatic plan can finish with the boosted play itself.
    let RouteSearch::Found { legs, .. } = plan_route(
        gap,
        &[RouteCandidate { pt, team: 0 }],
        None,
        finish_only,
        pt,
        true,
        &mut || false,
    ) else {
        return Err(SearchIncompleteReasonV1::InternalFailure);
    };
    Ok(legs)
}

impl Candidates<'_> {
    fn keep(&mut self, route: ScoreControlResult) {
        if let Some(best) = &mut self.best {
            best.consider(
                route,
                self.input.current_pt,
                self.input.entry_team,
                !self.input.finish_only,
                self.input.auto_remaining,
            );
        } else {
            self.best = Some(route);
        }
    }

    /// Sampling can find a manual hit before a rarer roster that closes the
    /// same gap entirely on AUTO. Look up the missing yield directly.
    fn refine_auto_finish(
        &mut self,
        factor: f32,
        evaluated: &mut u64,
        stop: &mut impl FnMut() -> bool,
    ) -> Result<(), SearchIncompleteReasonV1> {
        let Some(best) = &self.best else {
            return Ok(());
        };
        let left = self.gap;
        let fully_auto = best.auto_used == best.plays && best.fire_used == 0;
        let direct_only = fully_auto && best.changes == 0;
        if direct_only && best.plays <= 1 {
            return Ok(());
        }
        let credits = u64::from(self.input.auto_remaining);
        let seen: HashSet<_> = self
            .witnesses
            .iter()
            .filter_map(|t| t.auto.as_ref().map(|a| a.points))
            .collect();
        let Some(&min) = seen.iter().min() else {
            return Ok(());
        };
        let max = *seen.iter().max().unwrap();
        let plausible = |pt: u64| pt >= self.lower && self.auto_peak.is_none_or(|peak| pt <= peak);
        let distance = |pt: u64| min.saturating_sub(pt).max(pt.saturating_sub(max));
        let mut bins: Vec<_> = (1..=credits)
            .filter(|n| left.is_multiple_of(*n) && (!direct_only || *n == 1))
            .map(|n| left / n)
            .filter(|&pt| plausible(pt) && !seen.contains(&pt))
            .collect();
        // A boosted AUTO prefix can leave a rare zero-Boost denomination that
        // was missing from the sample. Query it by working back from the goal.
        if self.input.allow_auto_finish_boost
            && !fully_auto
            && let Some(peak) = self.auto_peak
        {
            for units in 1..=(left / (5 * peak)).min(3 * credits) {
                let rest = left - units * 5 * peak;
                for n in 1..=credits - units.div_ceil(3) {
                    if rest.is_multiple_of(n) && plausible(rest / n) && !seen.contains(&(rest / n))
                    {
                        bins.push(rest / n);
                    }
                }
            }
        }
        bins.sort_by_key(|&pt| (pt != left, distance(pt), std::cmp::Reverse(pt)));
        bins.dedup();
        let mut polls = 0;
        for pt in bins {
            let mut found = None;
            let mut bin_polls = 0;
            let stats = generate_auto_bin(
                &self.input.single,
                self.input.live(),
                factor,
                pt,
                |team| {
                    found = Some(team);
                    true
                },
                || {
                    polls += 1;
                    bin_polls += 1;
                    bin_polls > 6_144 || polls > 12_288 || stop()
                },
            )?;
            *evaluated += stats.evaluated;
            if let Some(team) = found {
                if self.offer(team) {
                    self.probe(false, stop)?;
                }
                if self
                    .best
                    .as_ref()
                    .is_some_and(|r| r.plays == r.auto_used && r.fire_used == 0 && r.changes == 0)
                {
                    return Ok(());
                }
            }
            if polls >= 12_288 || stop() {
                break;
            }
        }
        if !fully_auto && credits >= 2 && !stop() {
            self.refine_auto_range(factor, left, credits, evaluated, stop)?;
        }
        Ok(())
    }

    /// Every AUTO play in a feasible tail of at most k plays must leave room
    /// for the other k-1 plays, even if neither required yield was sampled.
    fn refine_auto_range(
        &mut self,
        factor: f32,
        left: u64,
        credits: u64,
        evaluated: &mut u64,
        stop: &mut impl FnMut() -> bool,
    ) -> Result<(), SearchIncompleteReasonV1> {
        let cap = match self.auto_peak {
            Some(peak) => Some(peak),
            None => auto_upper_bound(&self.input.single, self.input.live(), factor, &mut *stop)?,
        };
        let Some(cap) = cap else {
            return Ok(());
        };
        let covered = self.best.as_ref().map_or(0, |r| {
            r.segments
                .iter()
                .filter(|s| s.play_mode == PlayMode::Auto)
                .map(|s| s.pt_per_play * s.plays)
                .sum::<u64>()
        });
        // Any improved suffix must exceed the current coverage. Subtract the
        // most its other plays could earn, including any allowed AUTO Boosts.
        let other = if self.input.allow_auto_finish_boost {
            15
        } else {
            1
        };
        // First exhaust the narrower range for a fully free AUTO finish whenever
        // its total is within reach. Wider ranges can spend the budget on low bins.
        let (wanted, multiplier) = if left <= cap.saturating_mul(credits) {
            (left, 1)
        } else {
            (covered, other)
        };
        let low = self
            .lower
            .max(wanted.saturating_sub(cap.saturating_mul(multiplier * (credits - 1))));
        let high = left.min(cap);
        if low > high {
            return Ok(());
        }
        let mut seen: HashSet<_> = self
            .witnesses
            .iter()
            .filter_map(|t| t.auto.as_ref().map(|a| a.points))
            .collect();
        let stop = RefCell::new(stop);
        let mut new_yields = 0_usize;
        let mut polls = 0;
        let mut failure = None;
        let stats = generate_auto_range(
            &self.input.single,
            self.input.live(),
            factor,
            low,
            high,
            |team| {
                let pt = team.auto.as_ref().expect("AUTO range witness").points;
                if !self.offer(team) || !seen.insert(pt) {
                    return false;
                }
                new_yields += 1;
                if seen.contains(&(left - pt)) || new_yields.is_multiple_of(32) {
                    match self.probe(false, &mut **stop.borrow_mut()) {
                        Err(reason) => {
                            failure = Some(reason);
                            return true;
                        }
                        Ok(_) => {
                            if self.best.as_ref().is_some_and(|r| {
                                r.plays == r.auto_used && r.fire_used == 0 && r.changes == 0
                            }) {
                                return true;
                            }
                        }
                    }
                }
                false
            },
            || {
                polls += 1;
                polls > 12_288 || (**stop.borrow_mut())()
            },
        )?;
        *evaluated += stats.evaluated;
        if let Some(reason) = failure {
            return Err(reason);
        }
        if new_yields > 0 && !(**stop.borrow_mut())() {
            self.probe(false, &mut **stop.borrow_mut())?;
        }
        Ok(())
    }

    /// With no incoming team, a zero-change finish repeats one fixed yield.
    /// Each possible repeat count must be checked before proving one change.
    fn refine_uniform_finish(
        &mut self,
        evaluated: &mut u64,
        stop: &mut impl FnMut() -> bool,
    ) -> Result<(), SearchIncompleteReasonV1> {
        // Optional proof work after a usable route is available. Each generator
        // poll covers at most 32 team evaluations or 256 branch expansions.
        const MAX_TRIAL_FACTORS: u64 = 4_096;
        const POLLS_PER_YIELD: usize = 6_144;
        const TOTAL_POLLS: usize = 8_192;
        let max_plays = self.gap / self.lower;
        let full_limit = max_plays.min(self.gap.isqrt());
        let trial_factors = full_limit.min(MAX_TRIAL_FACTORS);
        if self.input.auto_remaining > 0
            || self.input.entry_team.is_some()
            || self.best.as_ref().is_none_or(|best| {
                best.minimum_finish_changes_proven || best.fire_used != 0 || best.changes != 1
            })
        {
            return Ok(());
        }
        let mut exhaustive = trial_factors == full_limit;
        let mut total_polls = 0;
        let mut repeat_counts = Vec::new();
        for n in (1..=trial_factors).filter(|&n| self.gap.is_multiple_of(n)) {
            repeat_counts.push(n);
            let other = self.gap / n;
            if other != n && other <= max_plays {
                repeat_counts.push(other);
            }
        }
        // Sampled endpoints only order the searches. Yields outside that range
        // are still considered before a complete exclusion.
        let min_seen = self.yields.iter().map(|p| p.0).min().unwrap_or(self.lower);
        let max_seen = self.yields.iter().map(|p| p.0).max().unwrap_or(self.lower);
        repeat_counts.sort_unstable_by_key(|&n| {
            let pt = self.gap / n;
            (
                min_seen.saturating_sub(pt).max(pt.saturating_sub(max_seen)),
                n,
            )
        });
        for plays in repeat_counts {
            if total_polls >= TOTAL_POLLS || stop() {
                return Ok(());
            }
            let pt = self.gap / plays;
            let mut polls = 0;
            let mut witness = None;
            let attempt = generate_teams_for(
                &self.input.single,
                self.input.live(),
                None,
                pt,
                true,
                None,
                |team| {
                    witness = Some(team);
                    true
                },
                || {
                    polls += 1;
                    total_polls += 1;
                    polls > POLLS_PER_YIELD || total_polls > TOTAL_POLLS || stop()
                },
            )?;
            *evaluated += attempt.evaluated;
            if let Some(team) = witness {
                let improved = hydrate(
                    self.input,
                    std::slice::from_ref(&team),
                    &manual_legs(uniform_route(
                        pt,
                        self.gap,
                        self.input.finish_only || self.approach_pt != Some(pt),
                    )?),
                    self.approach_pt,
                    None,
                    true,
                )?;
                self.offer(team);
                self.keep(improved);
                return Ok(());
            }
            exhaustive &= attempt.exhaustive;
        }
        if exhaustive && let Some(best) = &mut self.best {
            best.minimum_finish_changes_proven = true;
        }
        Ok(())
    }

    fn offer(&mut self, team: ScoreControlTeamV1) -> bool {
        // The incoming team is visited first. Equal pairs can substitute for one
        // another in every play, including a change of method on the same team.
        let pair = (team.points, team.auto.as_ref().map_or(0, |a| a.points));
        if ![pair.0, pair.1].iter().any(|&p| p > 0 && p <= self.gap) || !self.yields.insert(pair) {
            return false;
        }
        let index = self.witnesses.len();
        if self.input.entry_team.is_some_and(|e| {
            e.configuration_index == team.configuration_index
                && e.member_instance_ids == team.member_instance_ids
        }) {
            self.entry = Some(index);
        }
        self.routes.push(RouteCandidate {
            pt: team.points,
            team: index,
        });
        self.witnesses.push(team);
        true
    }

    fn certify_peak(
        &mut self,
        factor: Option<f32>,
        auto: bool,
        stop: impl FnMut() -> bool,
    ) -> Result<TeamGeneration, SearchIncompleteReasonV1> {
        let g = generate_mode_peak(
            &self.input.single,
            self.input.live(),
            factor,
            auto,
            |team| {
                self.offer(team);
                false
            },
            stop,
        )?;
        if g.maximum_proven && g.highest_points > 0 {
            if auto {
                self.auto_peak = Some(g.highest_points);
            } else {
                self.approach_pt = Some(g.highest_points);
            }
        }
        Ok(g)
    }

    fn probe(
        &mut self,
        exhaustive: bool,
        stop: &mut impl FnMut() -> bool,
    ) -> Result<bool, SearchIncompleteReasonV1> {
        let route = if self.input.auto_remaining > 0 {
            let teams = self
                .witnesses
                .iter()
                .enumerate()
                .map(|(index, w)| AutoRouteCandidate {
                    manual_pt: w.points,
                    auto_pt: w.auto.as_ref().map_or(0, |a| a.points),
                    team: index,
                })
                .collect::<Vec<_>>();
            plan_auto_route(
                self.gap,
                &teams,
                self.entry,
                self.approach_pt,
                self.auto_peak,
                self.input.auto_remaining,
                !self.input.finish_only,
                self.input.allow_auto_finish_boost,
                self.lower,
                exhaustive
                    && (!self.input.allow_auto_finish_boost
                        || self.auto_peak.is_some()
                        || self.gap / 5 < self.lower),
                stop,
            )
        } else {
            let manual = if self.input.finish_only {
                plan_route(
                    self.gap,
                    &self.routes,
                    self.entry,
                    true,
                    self.lower,
                    exhaustive,
                    stop,
                )
            } else {
                plan_route_with_approach(
                    self.gap,
                    &self.routes,
                    self.entry,
                    self.approach_pt,
                    self.lower,
                    exhaustive,
                    stop,
                )
            };
            match manual {
                RouteSearch::Found {
                    legs,
                    minimum_finish_changes_proven,
                } => AutoRouteSearch::Found {
                    legs: manual_legs(legs),
                    minimum_finish_changes_proven,
                },
                RouteSearch::Impossible => AutoRouteSearch::Impossible,
                RouteSearch::Unknown => AutoRouteSearch::Unknown,
            }
        };
        match route {
            AutoRouteSearch::Found {
                legs,
                minimum_finish_changes_proven,
            } => {
                let mut proposed = hydrate(
                    self.input,
                    &self.witnesses,
                    &legs,
                    self.approach_pt,
                    self.auto_peak,
                    minimum_finish_changes_proven,
                )?;
                if self.input.auto_remaining == 0
                    && !proposed.minimum_finish_changes_proven
                    && let (points, Some(active), 1) =
                        proposed.handoff(self.input.current_pt, self.input.entry_team)
                    && let Some(team) = self.witnesses.iter().find(|team| {
                        team.configuration_index == active.configuration_index
                            && team.member_instance_ids == active.member_instance_ids
                    })
                {
                    // Closing without a change can only repeat this exact formation's
                    // zero-boost yield. Nondivisibility proves one change is minimal.
                    proposed.minimum_finish_changes_proven =
                        !(self.input.target_pt - points).is_multiple_of(team.points);
                }
                self.keep(proposed);
                Ok(false)
            }
            AutoRouteSearch::Impossible => Ok(true),
            AutoRouteSearch::Unknown => Ok(false),
        }
    }
}

pub fn search_score_control(
    input: &ScoreControlInput,
    poll_stop: &mut impl FnMut() -> Option<SearchStopReason>,
) -> ScoreControlResult {
    let status = match input.current_pt.cmp(&input.target_pt) {
        std::cmp::Ordering::Greater => Some(Status::PastTarget),
        std::cmp::Ordering::Equal => Some(Status::AlreadyAtTarget),
        std::cmp::Ordering::Less => None,
    };
    if let Some(status) = status {
        return ScoreControlResult::empty(status);
    }
    let gap = input.target_pt - input.current_pt;
    let auto_factor = input
        .server
        .filter(|_| input.auto_remaining > 0)
        .map(ProfileServer::auto_factor);
    let Some(lower) = minimum_points_for(&input.single, input.live(), auto_factor) else {
        let mut result = ScoreControlResult::empty(Status::NoEligibleTeam);
        result.diagnostics.exhaustive = true;
        return result;
    };
    if gap < lower {
        let mut result = ScoreControlResult::empty(Status::Impossible);
        result.proof = Some(ImpossibilityProof::BelowMinimum { minimum_pt: lower });
        return result;
    }
    let reason = Cell::new(None);
    let stop = RefCell::new(|| {
        if reason.get().is_none() {
            reason.set(poll_stop().map(|r| match r {
                SearchStopReason::Cancelled => SearchIncompleteReasonV1::Cancelled,
                SearchStopReason::TimedOut => SearchIncompleteReasonV1::TimedOut,
            }));
        }
        reason.get().is_some()
    });
    let mut candidates = Candidates {
        input,
        gap,
        lower,
        yields: HashSet::new(),
        witnesses: Vec::new(),
        routes: Vec::new(),
        entry: input.entry_team.map(|_| usize::MAX),
        best: None,
        approach_pt: None,
        auto_peak: None,
    };
    let mut visits = 0_u64;
    let mut last_probe = 0;
    let mut early_peak_work = 0;
    let mut impossible = false;
    let generation = generate_teams_for(
        &input.single,
        input.live(),
        auto_factor,
        gap,
        gap - lower < lower,
        input
            .entry_team
            .map(|e| (e.configuration_index, e.member_instance_ids)),
        |team| {
            visits += 1;
            let fresh = candidates.offer(team);
            let n = candidates.routes.len();
            // Batch general route searches while checking exact single-yield hits immediately.
            let auto = auto_factor.is_some();
            if fresh
                && (n.is_power_of_two()
                    || n - last_probe >= if auto { 128 } else { 32 }
                    || (!auto && gap.is_multiple_of(candidates.routes[n - 1].pt))
                    || (auto
                        && candidates.witnesses[n - 1]
                            .auto
                            .as_ref()
                            .is_some_and(|a| a.points == gap)))
            {
                last_probe = n;
                match candidates.probe(false, &mut *stop.borrow_mut()) {
                    Ok(true) => {
                        impossible = true;
                        return true;
                    }
                    Err(e) => {
                        reason.set(Some(e));
                        return true;
                    }
                    _ => {}
                }
            }
            // A boosted AUTO play costs one credit. Waiting to exhaust the
            // zero-Boost roster first can consume the entire deadline even for
            // a one-play paid hit. Certify the peak after the first sample.
            if visits == 48
                && input.allow_auto_finish_boost
                && auto
                && gap / 5 >= lower
                && candidates.best.is_none()
            {
                match candidates.certify_peak(auto_factor, true, || (*stop.borrow_mut())()) {
                    Ok(g) => early_peak_work += g.evaluated,
                    Err(e) => {
                        reason.set(Some(e));
                        return true;
                    }
                }
                if let Err(e) = candidates.probe(false, &mut *stop.borrow_mut()) {
                    reason.set(Some(e));
                    return true;
                }
            }
            if let Some(best) = &candidates.best {
                let stable = !auto || (best.auto_used == best.plays && best.fire_used == 0);
                if stable && best.plays == 1 && best.changes == 0 {
                    return true;
                }
                if stable && input.finish_only && best.changes == 0 {
                    return true;
                }
                // After a verified route, sample more teams for a faster approach and fewer changes.
                // A later search may still improve this result; it carries its own proof flag.
                if visits >= 4096 || n >= 256 {
                    return true;
                }
            }
            false
        },
        || (*stop.borrow_mut())(),
    );
    let (has_group, mut exhaustive, mut evaluated) = match generation {
        Ok(g) => (g.has_legal_group, g.exhaustive, g.evaluated),
        Err(e) => {
            reason.set(Some(e));
            (true, false, visits)
        }
    };
    evaluated += early_peak_work;
    if (exhaustive || last_probe != candidates.routes.len())
        && reason.get().is_none()
        && !impossible
    {
        match candidates.probe(exhaustive, &mut *stop.borrow_mut()) {
            Ok(value) => impossible = value,
            Err(e) => reason.set(Some(e)),
        }
    }
    // Certify the peak independently for each method before using its Boosts.
    // A zero-Boost full-AUTO route already covers the entire gap.
    let mut maximum_team_pt = None;
    let full_free = candidates
        .best
        .as_ref()
        .is_some_and(|r| r.plays == r.auto_used && r.fire_used == 0);
    if !full_free
        && (gap / 5 >= lower || (auto_factor.is_some() && candidates.best.is_some() && !exhaustive))
        && reason.get().is_none()
    {
        for auto in [true, false] {
            if (auto && (auto_factor.is_none() || candidates.auto_peak.is_some()))
                || (!auto && (input.finish_only || gap / 5 < lower))
            {
                continue;
            }
            if !auto
                && auto_factor.is_none()
                && candidates.best.as_ref().is_none_or(|r| r.plays == 1)
            {
                continue;
            }
            match candidates.certify_peak(auto_factor, auto, || (*stop.borrow_mut())()) {
                Ok(g) => {
                    evaluated += g.evaluated;
                    // A manual peak pass may have excluded AUTO-only cards.
                    if auto || auto_factor.is_none() {
                        exhaustive |= g.exhaustive;
                    }
                    if !auto && g.highest_points > 0 {
                        maximum_team_pt = Some(g.highest_points);
                    }
                }
                Err(e) => {
                    reason.set(Some(e));
                    break;
                }
            }
        }
        if reason.get().is_none() {
            match candidates.probe(exhaustive, &mut *stop.borrow_mut()) {
                Ok(value) => impossible = value,
                Err(e) => reason.set(Some(e)),
            }
        }
    }
    if reason.get().is_none() && !exhaustive {
        let mut should_stop = stop.borrow_mut();
        let refinement = if let Some(factor) = auto_factor {
            candidates.refine_auto_finish(factor, &mut evaluated, &mut *should_stop)
        } else {
            candidates.refine_uniform_finish(&mut evaluated, &mut *should_stop)
        };
        if let Err(e) = refinement {
            reason.set(Some(e));
        }
    }
    let mut result = candidates.best.unwrap_or_else(|| {
        let status = if !has_group && exhaustive {
            Status::NoEligibleTeam
        } else if impossible {
            Status::Impossible
        } else {
            Status::Incomplete
        };
        ScoreControlResult::empty(status)
    });
    result.reason = reason.get();
    if result.status == Status::Impossible {
        result.proof = Some(ImpossibilityProof::Exhaustive);
    }
    result.diagnostics = Diagnostics {
        evaluated_teams: evaluated,
        candidate_yields: candidates.yields.len(),
        exhaustive,
        maximum_team_pt,
        maximum_team_pt_proven: candidates.approach_pt.is_some(),
        maximum_auto_team_pt: candidates.auto_peak,
    };
    if input.live() == ControlLive::Free
        && let Some(factor) = auto_factor
        && result.auto_used > 0
        && let Err(reason) = normal::add_scores(&input.single, factor, &mut result.segments)
    {
        let mut failure = ScoreControlResult::empty(Status::Incomplete);
        failure.reason = Some(reason);
        return failure;
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    fn route(actions: &[(u32, u64, u8, u64)]) -> ScoreControlResult {
        let mut result = ScoreControlResult::empty(Status::Found);
        let mut active = None;
        let mut total = 0;
        for &(team, pt, boost, plays) in actions {
            let pt_per_play = pt * BOOST[boost as usize];
            total += pt_per_play * plays;
            result.changes += usize::from(active.is_some_and(|t| t != team));
            result.plays += plays;
            result.fire_used += u64::from(boost) * plays;
            active = Some(team);
            result.segments.push(Segment {
                phase: if boost == 0 { "finish" } else { "approach" },
                play_mode: PlayMode::Manual,
                member_instance_ids: [team; 5],
                configuration_index: 0,
                total_power: 0.0,
                normal_score: None,
                point_bonus_rate: 0.0,
                model_score: 0,
                min_score: 0,
                max_score: None,
                boost,
                plays,
                pt_per_play,
                end_pt: total,
                support_instance_ids: Vec::new(),
                support_power: 0.0,
            });
        }
        result
    }

    #[test]
    fn same_handoff_can_keep_a_stronger_prefix_and_the_other_batches_best_finish() {
        for reverse in [false, true] {
            let mut strong = route(&[(1, 100, 3, 1), (2, 30, 0, 1), (3, 50, 0, 1)]);
            let mut economical = route(&[(1, 100, 2, 1), (1, 100, 1, 1), (4, 80, 0, 1)]);
            economical.minimum_finish_changes_proven = true;
            if reverse {
                std::mem::swap(&mut strong, &mut economical);
            }
            strong.consider(economical, 0, None, true, 0);
            assert_eq!((strong.plays, strong.changes, strong.fire_used), (2, 1, 3));
            assert_eq!(strong.segments[0].boost, 3);
            assert_eq!(strong.segments[1].member_instance_ids, [4; 5]);
            assert_eq!(strong.segments[1].end_pt, 1580);
            assert!(strong.minimum_finish_changes_proven);
        }
    }

    #[test]
    fn newly_found_divisor_obeys_the_original_boost_mode() {
        assert_eq!(
            uniform_route(83, 15 * 83, false).unwrap(),
            vec![RouteLeg {
                candidate: 0,
                boost: 3,
                plays: 1
            }]
        );
        assert_eq!(
            uniform_route(83, 15 * 83, true).unwrap(),
            vec![RouteLeg {
                candidate: 0,
                boost: 0,
                plays: 15
            }]
        );
    }
}
