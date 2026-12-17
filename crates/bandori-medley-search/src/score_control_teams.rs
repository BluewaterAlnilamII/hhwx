//! Single-song configurations whose five cards have one skill and one level.
use std::{
    cell::OnceCell,
    collections::{BTreeMap, BTreeSet},
};

use bandori_medley_model::ResolvedScoreSkillV1;
use serde::Serialize;

use crate::candidate::{member_order_for_leader, resolved_skill};
use crate::exact_score::{ExactScoreFailure, PreparedSong, exact_probability_to_f64};
use crate::parameters::calculate_team_parameters;
use crate::single_event::soft_cap;
use crate::single_score::leader_skill_percent;
use crate::{SearchIncompleteReasonV1, SingleEventRuleV1, SingleSearchInputV1};

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScoreControlTeamV1 {
    pub configuration_index: usize,
    pub member_instance_ids: [u32; 5],
    pub total_power: f64,
    pub point_bonus_rate: f64,
    pub model_score: u64,
    pub score_min: u64,
    /// A capped event formula can have a final bin with no upper boundary.
    pub score_max: Option<u64>,
    /// Zero disables manual play for an AUTO-only formation.
    pub points: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub auto: Option<ScoreControlAutoV1>,
    pub support_instance_ids: Vec<u32>,
    pub support_power: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScoreControlAutoV1 {
    pub points: u64,
    pub model_score: u64,
    pub score_min: u64,
    pub score_max: Option<u64>,
}

pub(crate) struct TeamGeneration {
    pub has_legal_group: bool,
    pub exhaustive: bool,
    pub evaluated: u64,
    pub highest_points: u64,
    pub maximum_proven: bool,
}

type Failure = SearchIncompleteReasonV1;

#[derive(Clone, Copy)]
enum TeamScoring {
    Manual,
    Both(f32),
    ManualPeak(f32),
    AutoOnly(f32),
}

impl TeamScoring {
    fn paired(factor: Option<f32>) -> Self {
        factor.map_or(Self::Manual, Self::Both)
    }

    fn auto_factor(self) -> Option<f32> {
        match self {
            Self::Manual => None,
            Self::Both(f) | Self::ManualPeak(f) | Self::AutoOnly(f) => Some(f),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum ControlLive {
    Free,
    Versus { formula: u8, placement: u8 },
    FestivalLossFifth { formula: u8 },
    MedleyFirstSong,
}

impl ControlLive {
    pub(crate) fn allows_auto(self) -> bool {
        matches!(self, Self::Free | Self::MedleyFirstSong)
    }

    // Only VS and Festival Free Live normalize event bonuses into card stats.
    // Other Free Live events use point rates (and Mission support) instead.
    fn manual_pool(self, input: &SingleSearchInputV1) -> Option<Vec<bool>> {
        if self != Self::Free
            || input.mission_support
            || input.cards.iter().all(|c| c.event_parameter == [0.0; 3])
        {
            return None;
        }
        Some(
            input
                .cards
                .iter()
                .map(|c| c.event_parameter == [0.0; 3])
                .collect(),
        )
    }

    pub(super) fn prepare(
        self,
        input: &SingleSearchInputV1,
    ) -> Result<PreparedSong<'_>, ExactScoreFailure> {
        let rate = exact_probability_to_f64(input.perfect_rate);
        match self {
            Self::MedleyFirstSong => PreparedSong::new(&input.song, 0, rate),
            _ => PreparedSong::single(&input.song, rate, &input.fever),
        }
    }
}

fn points_at(
    input: &SingleSearchInputV1,
    live: ControlLive,
    score: u64,
    bonus: f64,
    support: f64,
) -> u64 {
    let song_score = score as f64;
    let value = match live {
        ControlLive::Versus { formula, placement } => {
            if formula == 2 {
                let placement_points = if placement == 4 { 123.0 } else { 100.0 };
                placement_points + (song_score / 6500.0).floor()
            } else {
                let placement_points = if placement == 4 { 37.0 } else { 30.0 };
                placement_points
                    + soft_cap(
                        song_score,
                        5500.0,
                        &[2_100_000.0, 150_000.0, 250_000.0, f64::INFINITY],
                    )
            }
        }
        ControlLive::FestivalLossFifth { formula: 2 } => return 150 + score / 6500,
        ControlLive::FestivalLossFifth { .. } => {
            60.0 + soft_cap(
                song_score,
                5500.0,
                &[2_625_000.0, 187_500.0, 312_500.0, f64::INFINITY],
            )
        }
        ControlLive::MedleyFirstSong => return 30 + score / 18_500,
        ControlLive::Free => input
            .event_rule
            .points(song_score, None, bonus, support)
            .unwrap_or(0.0),
    };
    value as u64
}

#[cfg(test)]
pub(crate) fn minimum_points(input: &SingleSearchInputV1, live: ControlLive) -> Option<u64> {
    minimum_points_for(input, live, None)
}

pub(crate) fn minimum_points_for(
    input: &SingleSearchInputV1,
    live: ControlLive,
    auto_factor: Option<f32>,
) -> Option<u64> {
    let absolute = points_at(input, live, 0, 0.0, 0.0);
    let Ok(song) = live.prepare(input) else {
        return Some(absolute);
    };
    let auto = auto_factor.map(|_| auto_parameters(input, &[]));
    let floors = card_bounds::<false>(input, &[], auto.as_deref());
    let manual_pool = auto_factor
        .is_none()
        .then(|| live.manual_pool(input))
        .flatten();
    build_groups(input, manual_pool.as_deref())
        .iter()
        .map(|group| {
            let lower = suffix_bounds::<false>(group, &floors)[0][5];
            let power = if auto_factor.is_some() {
                lower.power as f64
            } else {
                (lower.power as f64).max(input.min_total_power)
            };
            let score = group.score_bound::<false>(&song, power, TeamScoring::paired(auto_factor));
            points_at(input, live, score, lower.rate(), group.support_floor)
        })
        .min()
}

/// The score at both returned endpoints earns exactly the witness's reward.
fn score_window(score: u64, reward: u64, points: impl Fn(u64) -> u64) -> (u64, Option<u64>) {
    let first = |mut left: u64, mut right: u64, target: u64| {
        while left < right {
            let mid = left + (right - left) / 2;
            if points(mid) < target {
                left = mid + 1;
            } else {
                right = mid;
            }
        }
        left
    };
    let lower = first(0, score, reward);
    // The only plateau to infinity is formula zero, already flat after 7.5M.
    // All supported uncapped divisors reach the next bin below this exact JS integer.
    let limit = (1u64 << 53) - 1;
    let upper = if points(limit) == reward {
        None
    } else {
        Some(first(score + 1, limit, reward + 1) - 1)
    };
    (lower, upper)
}

/// Excluding a legal main team removes at most one card per character. Only the
/// two strongest eligible cards for each character can ever be chosen as support.
fn support_ranking(input: &SingleSearchInputV1) -> Vec<u32> {
    if !input.mission_support {
        return Vec::new();
    }
    let mut ranked: Vec<_> = input.cards.iter().map(|c| c.instance_id).collect();
    ranked.sort_unstable_by(|&a, &b| {
        input.support_powers[b as usize]
            .partial_cmp(&input.support_powers[a as usize])
            .expect("validated finite powers")
            .then(a.cmp(&b))
    });
    let mut counts = BTreeMap::new();
    ranked.retain(|&id| {
        let count = counts
            .entry(input.cards[id as usize].character_id)
            .or_insert(0);
        *count += 1;
        *count <= 2
    });
    ranked
}

fn support_for(input: &SingleSearchInputV1, ranking: &[u32], main: &[u32; 5]) -> (Vec<u32>, f64) {
    let mut ids = Vec::new();
    let mut power = 0.0;
    for &id in ranking {
        let character = input.cards[id as usize].character_id;
        if !main.contains(&id)
            && !ids
                .iter()
                .any(|&s| input.cards[s as usize].character_id == character)
        {
            ids.push(id);
            power += input.support_powers[id as usize];
            if ids.len() == 5 {
                break;
            }
        }
    }
    (ids, power)
}

fn guaranteed_support(
    input: &SingleSearchInputV1,
    ranking: &[u32],
    skill: ResolvedScoreSkillV1,
) -> f64 {
    // The main team cannot remove another skill group's best card, or both top
    // cards for one character. The five largest guaranteed powers bound support.
    let mut seen = BTreeSet::new();
    let mut guaranteed = BTreeSet::new();
    ranking
        .iter()
        .copied()
        .filter(|&id| {
            let c = &input.cards[id as usize];
            let s = c.skill_contexts.mixed;
            let vulnerable = seen.insert(c.character_id)
                && !c.is_excluded
                && (s.master_skill_id, s.skill_level) == (skill.master_skill_id, skill.skill_level);
            !vulnerable && guaranteed.insert(c.character_id)
        })
        .take(5)
        .map(|id| input.support_powers[id as usize])
        .sum()
}

// Component floors and binary fractions keep every sum exact. Monotonicity of
// floating-point addition/multiplication makes each component a lower bound even
// when the actual game parameter accumulation is sensitive to member/item order.
#[derive(Clone, Copy, Default)]
struct Bound {
    power: u64,
    bonus: u64,
}

impl Bound {
    const SCALE: f64 = (1u64 << 20) as f64;
    fn plus(self, other: Self) -> Self {
        Self {
            power: self.power.saturating_add(other.power),
            bonus: self.bonus.saturating_add(other.bonus),
        }
    }
    fn extreme<const UPPER: bool>(self, other: Self) -> Self {
        let choose = if UPPER { u64::max } else { u64::min };
        Self {
            power: choose(self.power, other.power),
            bonus: choose(self.bonus, other.bonus),
        }
    }
    fn rate(self) -> f64 {
        ((self.bonus as f64 / Self::SCALE) * 100.0).round() / 100.0
    }
}

fn equipped_parameters<'a>(
    input: &'a SingleSearchInputV1,
    items: &[u32],
) -> impl Fn(&crate::SearchCardV1) -> [f32; 3] + 'a {
    let equipped: Vec<_> = items
        .iter()
        .map(|id| {
            input
                .area_items
                .iter()
                .find(|item| item.area_item_id == *id)
                .expect("validated equipment")
        })
        .collect();
    move |card| {
        let mut percent = [0.0_f32; 3];
        for item in &equipped {
            if item.target_band_ids.contains(&card.band_id)
                && item.target_attributes.contains(&card.attribute)
            {
                for (sum, rate) in percent.iter_mut().zip(item.parameter_rates) {
                    *sum += (rate * 100.0) as f32;
                }
            }
        }
        std::array::from_fn(|k| card.character_parameter[k] as f32 * (1.0 + percent[k] / 100.0))
    }
}

fn with_event(stats: [f32; 3], card: &crate::SearchCardV1) -> [f32; 3] {
    std::array::from_fn(|k| stats[k] + card.event_parameter[k] as f32)
}

pub(super) fn auto_parameters(input: &SingleSearchInputV1, items: &[u32]) -> Vec<[f32; 3]> {
    let equipped = equipped_parameters(input, items);
    input
        .cards
        .iter()
        .map(|c| with_event(equipped(c), c))
        .collect()
}

pub(super) fn normal_auto_power(input: &SingleSearchInputV1, items: &[u32], ids: [u32; 5]) -> f64 {
    let stats = equipped_parameters(input, items);
    let normal = ids.map(|id| stats(&input.cards[id as usize]));
    auto_formation_power(&normal, [0, 1, 2, 3, 4])
}

fn auto_formation_power(stats: &[[f32; 3]; 5], order: [usize; 5]) -> f64 {
    let mut sums = [0.0_f32; 3];
    for index in order {
        for (sum, value) in sums.iter_mut().zip(stats[index]) {
            *sum += value;
        }
    }
    f64::from(sums[1] + (sums[0] + sums[2]))
}

fn next_formation(order: [u32; 5]) -> Option<[u32; 5]> {
    let [a, b, leader, c, d] = order;
    let mut rest = [a, b, c, d];
    let pivot = (0..3).rev().find(|&i| rest[i] < rest[i + 1])?;
    let next = (pivot + 1..4).rev().find(|&j| rest[pivot] < rest[j])?;
    rest.swap(pivot, next);
    rest[pivot + 1..].reverse();
    Some([rest[0], rest[1], leader, rest[2], rest[3]])
}

// A nonnegative stat passes through at most four rounded member additions and
// two rounded attribute additions. Eight f32 epsilons also enclose rounding of
// the f64 sum used to form the interval. Subnormal f32 additions are exact.
fn auto_sum_limit<const UPPER: bool>(sum: f64) -> f64 {
    let margin = 8.0 * f64::from(f32::EPSILON);
    sum * if UPPER { 1.0 + margin } else { 1.0 - margin }
}

fn card_bounds<const UPPER: bool>(
    input: &SingleSearchInputV1,
    items: &[u32],
    auto: Option<&[[f32; 3]]>,
) -> Vec<Bound> {
    let integer = |x: f64| if UPPER { x.ceil() as u64 } else { x as u64 };
    let selected: Vec<_> = items
        .iter()
        .map(|id| {
            input
                .area_items
                .iter()
                .find(|i| i.area_item_id == *id)
                .expect("validated area configuration")
        })
        .collect();
    input
        .cards
        .iter()
        .map(|c| {
            let mut power = c
                .character_parameter
                .into_iter()
                .chain(c.event_parameter)
                .map(integer)
                .sum::<u64>();
            for item in &selected {
                if item.target_band_ids.contains(&c.band_id)
                    && item.target_attributes.contains(&c.attribute)
                {
                    power += c
                        .character_parameter
                        .iter()
                        .zip(item.parameter_rates)
                        .map(|(v, r)| integer(v * r))
                        .sum::<u64>();
                }
            }
            if let Some(rows) = auto {
                let sum = rows[c.instance_id as usize]
                    .into_iter()
                    .map(f64::from)
                    .sum();
                let native = integer(auto_sum_limit::<UPPER>(sum));
                power = if UPPER {
                    power.max(native)
                } else {
                    power.min(native)
                };
            }
            Bound {
                power,
                bonus: integer(input.point_bonus_rates[c.instance_id as usize] * Bound::SCALE),
            }
        })
        .collect()
}

/// At (i,k), independently bound both sums for any k distinct remaining characters.
fn suffix_bounds<const UPPER: bool>(group: &Group, cards: &[Bound]) -> Vec<[Bound; 6]> {
    let n = group.characters.len();
    let mut rows = vec![[Bound::default(); 6]; n + 1];
    for i in (0..n).rev() {
        let member = group.characters[i]
            .iter()
            .map(|&id| cards[id as usize])
            .reduce(Bound::extreme::<UPPER>)
            .expect("nonempty character group");
        for k in 1..=5.min(n - i) {
            let take = rows[i + 1][k - 1].plus(member);
            rows[i][k] = if k == n - i {
                take
            } else {
                take.extreme::<UPPER>(rows[i + 1][k])
            };
        }
    }
    rows
}

struct Group {
    characters: Vec<Vec<u32>>,
    seeds: Vec<[u32; 5]>,
    skills: Vec<ResolvedScoreSkillV1>,
    support_floor: f64,
}

impl Group {
    fn roster_count(&self) -> usize {
        let mut ways = [1usize, 0, 0, 0, 0, 0];
        for cards in &self.characters {
            for k in (1..=5).rev() {
                ways[k] = ways[k].saturating_add(ways[k - 1].saturating_mul(cards.len()));
            }
        }
        ways[5]
    }

    fn strongest_roster<K: Ord>(&self, rank: impl Fn(u32) -> K) -> [u32; 5] {
        let mut representatives: Vec<_> = self
            .characters
            .iter()
            .map(|cards| {
                cards
                    .iter()
                    .map(|&id| (rank(id), id))
                    .max()
                    .expect("nonempty character")
            })
            .collect();
        representatives.select_nth_unstable_by(4, |a, b| b.cmp(a));
        let mut ids = std::array::from_fn(|i| representatives[i].1);
        ids.sort_unstable();
        ids
    }

    fn sample(&self, state: &mut u64) -> [u32; 5] {
        let mut draw = |n: usize| {
            *state ^= *state << 13;
            *state ^= *state >> 7;
            *state ^= *state << 17;
            (*state % n as u64) as usize
        };
        // Draw five character indices without replacement. Sampling is a warm start;
        // the later exhaustive pass covers the original ordering in full.
        let mut chosen = [usize::MAX; 5];
        std::array::from_fn(|i| {
            let mut at = draw(self.characters.len() - i);
            for &taken in &chosen[..i] {
                if taken <= at {
                    at += 1;
                }
            }
            chosen[i] = at;
            chosen[..=i].sort_unstable();
            let cards = &self.characters[at];
            cards[draw(cards.len())]
        })
    }
    fn score_bound<const UPPER: bool>(
        &self,
        song: &PreparedSong<'_>,
        power: f64,
        scoring: TeamScoring,
    ) -> u64 {
        // Use endpoint scores only when rounding preserves monotonicity in power.
        // Overlapping discounts in a medley can require a conservative bound.
        let limit = (1 << 53) - 1;
        let fallback = if UPPER { limit } else { 0 };
        let combine = if UPPER { u64::max } else { u64::min };
        self.skills
            .iter()
            .fold(if UPPER { 0 } else { limit }, |bound, &skill| {
                let bound = if matches!(scoring, TeamScoring::AutoOnly(_)) {
                    bound
                } else {
                    combine(
                        bound,
                        if song.uniform_score_is_monotone(skill) {
                            song.uniform_manual_score(skill, power).unwrap_or(fallback)
                        } else {
                            fallback
                        },
                    )
                };
                if matches!(scoring, TeamScoring::ManualPeak(_)) {
                    return bound;
                }
                scoring.auto_factor().map_or(bound, |factor| {
                    combine(
                        bound,
                        song.uniform_auto_score(skill, power, factor)
                            .unwrap_or(fallback),
                    )
                })
            })
    }
}

fn build_groups(input: &SingleSearchInputV1, pool: Option<&[bool]>) -> Vec<Group> {
    let support_order = support_ranking(input);
    // Any equipped slot has rates no greater than this. Ceil each contribution
    // before adding so even a formation-sensitive accumulation is covered.
    let upper_power = (input.min_total_power > 0.0).then(|| {
        let rate = input
            .area_items
            .iter()
            .flat_map(|i| i.parameter_rates)
            .fold(0.0, f64::max);
        let slots = input
            .area_configurations
            .iter()
            .map(|c| c.selected_area_item_ids.len())
            .max()
            .unwrap_or(0) as u64;
        input
            .cards
            .iter()
            .map(|c| {
                let power = c
                    .character_parameter
                    .into_iter()
                    .chain(c.event_parameter)
                    .map(|p| p.ceil() as u64)
                    .sum::<u64>()
                    + slots
                        * c.character_parameter
                            .iter()
                            .map(|p| (p * rate).ceil() as u64)
                            .sum::<u64>();
                Bound { power, bonus: 0 }
            })
            .collect::<Vec<_>>()
    });
    let mut indices = BTreeMap::new();
    let mut groups: Vec<Vec<u32>> = Vec::new();
    for card in input
        .cards
        .iter()
        .filter(|c| !c.is_excluded && pool.is_none_or(|allowed| allowed[c.instance_id as usize]))
    {
        let s = card.skill_contexts.mixed;
        let index = *indices
            .entry((s.master_skill_id, s.skill_level))
            .or_insert_with(|| {
                groups.push(Vec::new());
                groups.len() - 1
            });
        groups[index].push(card.instance_id);
    }
    groups
        .into_iter()
        .filter_map(|ids| {
            let mut characters = BTreeMap::new();
            for &id in &ids {
                characters
                    .entry(input.cards[id as usize].character_id)
                    .or_insert_with(Vec::new)
                    .push(id);
            }
            if characters.len() < 5 {
                return None;
            }
            let mut skills = Vec::new();
            for &id in &ids {
                let s = input.cards[id as usize].skill_contexts;
                for skill in [
                    s.mixed,
                    s.same_band,
                    s.same_attribute,
                    s.same_band_and_attribute,
                ] {
                    if leader_skill_percent(skill) >= input.min_leader_score_up_percent
                        && !skills.contains(&skill)
                    {
                        skills.push(skill);
                    }
                }
            }
            if skills.is_empty() {
                return None;
            }
            let mut seeds = Vec::new();
            let mut add = |ordered: &[u32]| {
                let mut seen = BTreeSet::new();
                let selected: Vec<_> = ordered
                    .iter()
                    .copied()
                    .filter(|&id| seen.insert(input.cards[id as usize].character_id))
                    .take(5)
                    .collect();
                if let Ok(mut selected) = <[u32; 5]>::try_from(selected) {
                    selected.sort_unstable();
                    if !seeds.contains(&selected) {
                        seeds.push(selected);
                    }
                }
            };
            add(&ids);
            let mut ranked = ids;
            let power = |id: u32| {
                let c = &input.cards[id as usize];
                c.character_parameter
                    .iter()
                    .chain(&c.event_parameter)
                    .sum::<f64>()
            };
            ranked.sort_unstable_by(|&a, &b| power(b).total_cmp(&power(a)).then(a.cmp(&b)));
            add(&ranked);
            ranked.reverse();
            add(&ranked);
            ranked.sort_unstable_by(|&a, &b| {
                input.point_bonus_rates[b as usize]
                    .total_cmp(&input.point_bonus_rates[a as usize])
                    .then_with(|| power(b).total_cmp(&power(a)))
                    .then(a.cmp(&b))
            });
            add(&ranked);
            ranked.reverse();
            add(&ranked);
            let group = Group {
                characters: characters.into_values().collect(),
                seeds,
                support_floor: guaranteed_support(input, &support_order, skills[0]),
                skills,
            };
            if upper_power.as_ref().is_some_and(|cards| {
                (suffix_bounds::<true>(&group, cards)[0][5].power as f64) < input.min_total_power
            }) {
                return None;
            }
            Some(group)
        })
        .collect()
}

struct Evaluator<'a, Visit, Stop> {
    input: &'a SingleSearchInputV1,
    manual_pool: Option<Vec<bool>>,
    song: PreparedSong<'a>,
    live: ControlLive,
    scoring: TeamScoring,
    auto_loadouts: Vec<OnceCell<Vec<[f32; 3]>>>,
    support_ranking: Vec<u32>,
    support_ceiling: f64,
    min_points: u64,
    max_points: u64,
    partial: u64,
    windows: BTreeMap<(u64, u64, u64), (u64, Option<u64>)>,
    evaluated: u64,
    highest_points: u64,
    visit: Visit,
    stop: Stop,
}

impl<Visit: FnMut(ScoreControlTeamV1) -> bool, Stop: FnMut() -> bool> Evaluator<'_, Visit, Stop> {
    fn auto_rows(&self, configuration: usize) -> Option<&[[f32; 3]]> {
        self.scoring.auto_factor()?;
        Some(
            self.auto_loadouts[configuration]
                .get_or_init(|| {
                    auto_parameters(
                        self.input,
                        &self.input.area_configurations[configuration].selected_area_item_ids,
                    )
                })
                .as_slice(),
        )
    }

    /// Search each area's best distinct characters under three rankings. A card's
    /// projected Pt only orders seeds; every resulting team is scored with its
    /// actual context, mission support, leader and exact song score.
    fn approach_seeds(&mut self, groups: &[Group]) -> Result<bool, Failure> {
        let event_bonus =
            self.live == ControlLive::Free && self.input.point_bonus_rates.iter().any(|&r| r > 0.0);
        let score_rates: Vec<_> = groups
            .iter()
            .map(|group| {
                group.score_bound::<true>(&self.song, 250_000.0, self.scoring) as f64 / 250_000.0
            })
            .collect();
        for (configuration, loadout) in self.input.area_configurations.iter().enumerate() {
            if (self.stop)() {
                return Ok(true);
            }
            let cards = card_bounds::<true>(
                self.input,
                &loadout.selected_area_item_ids,
                self.auto_rows(configuration),
            );
            for (group, &rate) in groups.iter().zip(&score_rates) {
                let power = group.strongest_roster(|id| cards[id as usize].power);
                if self.team(configuration, power, None)? {
                    return Ok(true);
                }
                if !event_bonus {
                    continue;
                }
                let bonus = group.strongest_roster(|id| {
                    let c = cards[id as usize];
                    (c.bonus, c.power)
                });
                if bonus != power && self.team(configuration, bonus, None)? {
                    return Ok(true);
                }
                let projected = group.strongest_roster(|id| {
                    let c = cards[id as usize];
                    let score = (c.power as f64 * 5.0 * rate) as u64;
                    let reward = points_at(
                        self.input,
                        self.live,
                        score,
                        c.bonus as f64 * 5.0 / Bound::SCALE,
                        0.0,
                    );
                    (reward, c.power)
                });
                if projected != power
                    && projected != bonus
                    && self.team(configuration, projected, None)?
                {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }

    /// A compatible completion cannot exceed either independently rounded-up
    /// sum, any applicable skill context or the best support still available.
    fn maximize(
        &mut self,
        space: &MaximumSpace<'_>,
        start: usize,
        depth: usize,
        ids: &mut [u32; 5],
        selected: Bound,
    ) -> Result<bool, Failure> {
        self.partial += 1;
        if self.partial.is_multiple_of(256) && (self.stop)() {
            return Ok(true);
        }
        let upper = selected.plus(space.suffix[start][5 - depth]);
        if (upper.power as f64) < self.input.min_total_power {
            return Ok(false);
        }
        let score = space
            .group
            .score_bound::<true>(&self.song, upper.power as f64, self.scoring);
        let rate = upper.rate();
        if points_at(self.input, self.live, score, rate, self.support_ceiling)
            <= self.highest_points
        {
            return Ok(false);
        }
        if depth > 0 && self.input.mission_support {
            let mut occupied = [u32::MAX; 5];
            occupied[..depth].copy_from_slice(&ids[..depth]);
            let support = support_for(self.input, &self.support_ranking, &occupied).1;
            if points_at(self.input, self.live, score, rate, support) <= self.highest_points {
                return Ok(false);
            }
        }
        if depth == 5 {
            return self.team(space.configuration, *ids, None);
        }
        let last = space.group.characters.len() - (5 - depth);
        for index in start..=last {
            for &id in &space.group.characters[index] {
                ids[depth] = id;
                if self.maximize(
                    space,
                    index + 1,
                    depth + 1,
                    ids,
                    selected.plus(space.cards[id as usize]),
                )? {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }

    fn team(
        &mut self,
        configuration_index: usize,
        mut ids: [u32; 5],
        fixed_order: Option<[u32; 5]>,
    ) -> Result<bool, Failure> {
        // A mixed pass shares the full AUTO roster. Never offer a manual yield
        // for an AUTO-only card, including entry teams and peak witnesses.
        let manual = self
            .manual_pool
            .as_ref()
            .is_none_or(|pool| ids.iter().all(|&i| pool[i as usize]));
        if !manual
            && matches!(
                self.scoring,
                TeamScoring::Manual | TeamScoring::ManualPeak(_)
            )
        {
            return Ok(false);
        }
        if self.evaluated.is_multiple_of(32) && (self.stop)() {
            return Ok(true);
        }
        self.evaluated += 1;
        ids.sort_unstable();
        let input = self.input;
        let cards = ids.map(|id| &input.cards[id as usize]);
        let same_band = cards.iter().all(|c| c.band_id == cards[0].band_id);
        let same_attr = cards.iter().all(|c| c.attribute == cards[0].attribute);
        let skill = resolved_skill(cards[0], same_band, same_attr);
        if cards
            .iter()
            .any(|c| resolved_skill(c, same_band, same_attr) != skill)
        {
            // An inconsistent normalized source must never produce an order-stable witness.
            return Err(Failure::InvalidData);
        }
        if leader_skill_percent(skill) < input.min_leader_score_up_percent {
            return Ok(false);
        }
        let bonus = (ids
            .iter()
            .map(|&i| input.point_bonus_rates[i as usize])
            .sum::<f64>()
            * 100.0)
            .round()
            / 100.0;
        let (support_ids, support) = support_for(input, &self.support_ranking, &ids);
        let at = |s| points_at(input, self.live, s, bonus, support);
        let factor = self.scoring.auto_factor();
        let native_stats = self
            .auto_rows(configuration_index)
            .map(|r| ids.map(|id| r[id as usize]));
        let mut expand = false;
        let mut common_base = None;
        if let (Some(stats), Some(f)) = (&native_stats, factor) {
            // All orders sum the same 15 nonnegative f32 atoms. Only explore
            // other positions when rounding can change the actual AUTO Pt.
            let sum = stats.iter().flatten().copied().map(f64::from).sum();
            let lower = self.song.auto_note_base(auto_sum_limit::<false>(sum), f);
            let upper = self.song.auto_note_base(auto_sum_limit::<true>(sum), f);
            match (lower, upper) {
                (Ok(lo), Ok(hi)) if lo == hi => common_base = Some(lo),
                (Ok(lo), Ok(hi)) => {
                    let reward = |base| self.song.uniform_auto_score_from_base(skill, base).map(at);
                    expand = !matches!((reward(lo), reward(hi)), (Ok(a), Ok(b)) if a == b);
                }
                _ => expand = true,
            }
        }
        let mut seen_models = Vec::new();
        let mut seen_points = Vec::new();
        let mut manual_scores = Vec::new();
        let mut auto_scores = Vec::new();
        for leader in [ids[2], ids[0], ids[1], ids[3], ids[4]] {
            if fixed_order.is_some_and(|f| f[2] != leader) {
                continue;
            }
            let canonical =
                member_order_for_leader(ids, leader).map_err(|_| Failure::InvalidData)?;
            let p = calculate_team_parameters(
                &input.cards,
                &input.area_items,
                &input.area_configurations[configuration_index],
                canonical,
            )
            .map_err(|_| Failure::ArithmeticOverflow)?
            .deck_total_parameter;
            if p < input.min_total_power {
                continue;
            }
            let orders =
                std::iter::successors(Some(fixed_order.unwrap_or(canonical)), |previous| {
                    if expand && fixed_order.is_none() {
                        next_formation(*previous)
                    } else {
                        None
                    }
                });
            for order in orders {
                let auto_base = match (&native_stats, factor, common_base) {
                    (_, _, Some(base)) => Some(base),
                    (Some(stats), Some(f), None) => {
                        let slots =
                            order.map(|id| ids.binary_search(&id).expect("selected member"));
                        Some(
                            self.song
                                .auto_note_base(auto_formation_power(stats, slots), f)
                                .map_err(|_| Failure::ArithmeticOverflow)?,
                        )
                    }
                    _ => None,
                };
                let model = (p.to_bits(), auto_base);
                if seen_models.contains(&model) {
                    continue;
                }
                seen_models.push(model);
                let useful = |pt| (self.min_points..=self.max_points).contains(&pt);
                let auto_score = if let Some(base) = auto_base {
                    if let Some((_, score)) = auto_scores.iter().find(|(b, _)| *b == base) {
                        Some(*score)
                    } else {
                        let score = self
                            .song
                            .uniform_auto_score_from_base(skill, base)
                            .map_err(|_| Failure::ArithmeticOverflow)?;
                        auto_scores.push((base, score));
                        Some(score)
                    }
                } else {
                    None
                };
                let auto_pt = auto_score.map(at);
                if (!manual || matches!(self.scoring, TeamScoring::AutoOnly(_)))
                    && !auto_pt.is_some_and(useful)
                {
                    continue;
                }
                let score = if !manual {
                    0
                } else if let Some((_, score)) =
                    manual_scores.iter().find(|(bits, _)| *bits == p.to_bits())
                {
                    *score
                } else {
                    let score = self
                        .song
                        .uniform_manual_score(skill, p)
                        .map_err(|_| Failure::ArithmeticOverflow)?;
                    manual_scores.push((p.to_bits(), score));
                    score
                };
                let points = if manual { at(score) } else { 0 };
                let pair = (points, auto_pt);
                if !(useful(points) || pair.1.is_some_and(useful)) || seen_points.contains(&pair) {
                    continue;
                }
                seen_points.push(pair);
                let objective = match self.scoring {
                    TeamScoring::AutoOnly(_) => auto_pt.unwrap_or(0),
                    TeamScoring::Both(_) => points.max(auto_pt.unwrap_or(0)),
                    _ => points,
                };
                self.highest_points = self.highest_points.max(objective);
                if self.windows.len() >= 8192 {
                    self.windows.clear();
                }
                let mut window = |score, reward| {
                    let key = (reward, bonus.to_bits(), (support / 3000.0).floor() as u64);
                    *self
                        .windows
                        .entry(key)
                        .or_insert_with(|| score_window(score, reward, at))
                };
                let (score_min, score_max) = if manual {
                    window(score, points)
                } else {
                    (0, None)
                };
                let auto = auto_score.zip(pair.1).map(|(model_score, reward)| {
                    let (score_min, score_max) = window(model_score, reward);
                    ScoreControlAutoV1 {
                        model_score,
                        score_min,
                        score_max,
                        points: reward,
                    }
                });
                if (self.visit)(ScoreControlTeamV1 {
                    configuration_index,
                    member_instance_ids: order,
                    total_power: p,
                    point_bonus_rate: bonus,
                    model_score: score,
                    score_min,
                    score_max,
                    points,
                    auto,
                    support_instance_ids: support_ids.clone(),
                    support_power: support,
                }) {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }

    fn power_boundary(&self, group: &Group, rate: f64, minimum: bool) -> u64 {
        // Find a power already too high even with the lowest possible skill effect,
        // bonus and support. Only a successfully scored crossing may prune a team.
        let below = |power: u64| {
            if minimum {
                return points_at(
                    self.input,
                    self.live,
                    group.score_bound::<true>(&self.song, power as f64, self.scoring),
                    rate,
                    self.support_ceiling,
                ) < self.min_points;
            }
            points_at(
                self.input,
                self.live,
                group.score_bound::<false>(&self.song, power as f64, self.scoring),
                rate,
                group.support_floor,
            ) <= self.max_points
        };
        if !below(0) {
            return 0;
        }
        let mut hi = 1u64;
        while below(hi) {
            if hi >= 1 << 43 {
                return u64::MAX;
            }
            hi *= 2;
        }
        let mut lo = hi / 2;
        while hi - lo > 1 {
            let mid = lo + (hi - lo) / 2;
            if below(mid) {
                lo = mid;
            } else {
                hi = mid;
            }
        }
        if minimum { hi } else { lo }
    }

    fn contains_target_bin(&self, rate: f64) -> bool {
        // Called only when the group's support floor and ceiling give the same Pt.
        let at = |s| points_at(self.input, self.live, s, rate, self.support_ceiling);
        let mut lo = 0;
        let mut hi = (1 << 53) - 1;
        while lo < hi {
            let mid = lo + (hi - lo) / 2;
            if at(mid) < self.min_points {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        (self.min_points..=self.max_points).contains(&at(lo))
    }

    fn enumerate(
        &mut self,
        space: &mut BranchSpace<'_>,
        start: usize,
        depth: usize,
        ids: &mut [u32; 5],
        selected: [Bound; 2],
    ) -> Result<bool, Failure> {
        self.partial += 1;
        if self.partial.is_multiple_of(256) && (self.stop)() {
            return Ok(true);
        }
        let lower = selected[0].plus(space.suffix[start][5 - depth]);
        let rate = lower.rate();
        let cap = space
            .caps
            .entry(rate.to_bits())
            .or_insert_with(|| self.power_boundary(space.group, rate, false));
        let minimum = if self.scoring.auto_factor().is_none() {
            lower.power.max(self.input.min_total_power as u64)
        } else {
            lower.power
        };
        if minimum > *cap {
            return Ok(false);
        }
        if let Some(exact) = &mut space.exact {
            let upper = selected[1].plus(exact.suffix[start][5 - depth]);
            let upper_rate = upper.rate();
            let min = exact
                .minimum
                .entry(upper_rate.to_bits())
                .or_insert_with(|| self.power_boundary(space.group, upper_rate, true));
            if upper.power < *min || (upper.power as f64) < self.input.min_total_power {
                return Ok(false);
            }
            if rate == upper_rate
                && (space.group.support_floor / 3000.0).floor()
                    == (self.support_ceiling / 3000.0).floor()
                && !*exact
                    .bins
                    .entry(rate.to_bits())
                    .or_insert_with(|| self.contains_target_bin(rate))
            {
                return Ok(false);
            }
        }
        if depth == 5 {
            return self.team(space.configuration, *ids, None);
        }
        let last = space.group.characters.len() - (5 - depth);
        for index in start..=last {
            for &id in &space.group.characters[index] {
                ids[depth] = id;
                if self.enumerate(
                    space,
                    index + 1,
                    depth + 1,
                    ids,
                    [
                        selected[0].plus(space.cards[id as usize]),
                        space
                            .exact
                            .as_ref()
                            .map_or(Bound::default(), |e| selected[1].plus(e.cards[id as usize])),
                    ],
                )? {
                    return Ok(true);
                }
            }
        }
        Ok(false)
    }
}

struct BranchSpace<'a> {
    group: &'a Group,
    configuration: usize,
    cards: &'a [Bound],
    suffix: Vec<[Bound; 6]>,
    caps: &'a mut BTreeMap<u64, u64>,
    exact: Option<SinglePlayBounds<'a>>,
}

struct MaximumSpace<'a> {
    group: &'a Group,
    configuration: usize,
    cards: &'a [Bound],
    suffix: Vec<[Bound; 6]>,
}

struct SinglePlayBounds<'a> {
    cards: &'a [Bound],
    suffix: Vec<[Bound; 6]>,
    minimum: &'a mut BTreeMap<u64, u64>,
    bins: &'a mut BTreeMap<u64, bool>,
}

/// The caller validates the normalized single-song input before generating teams.
/// A true visit/stop response terminates enumeration without a completeness claim.
#[cfg(test)]
pub(crate) fn generate_teams(
    input: &SingleSearchInputV1,
    live: ControlLive,
    max_points: u64,
    single_play_only: bool,
    entry: Option<(usize, [u32; 5])>,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    generate_teams_for(
        input,
        live,
        None,
        max_points,
        single_play_only,
        entry,
        visit,
        stop,
    )
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn generate_teams_for(
    input: &SingleSearchInputV1,
    live: ControlLive,
    auto_factor: Option<f32>,
    max_points: u64,
    single_play_only: bool,
    entry: Option<(usize, [u32; 5])>,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    let minimum = if single_play_only { max_points } else { 1 };
    generate(
        input,
        live,
        TeamScoring::paired(auto_factor),
        TeamPass::Bins(minimum, max_points),
        entry,
        visit,
        stop,
    )
}

/// A manual score in the requested bin cannot witness an AUTO-only finish.
pub(crate) fn generate_auto_bin(
    input: &SingleSearchInputV1,
    live: ControlLive,
    factor: f32,
    points: u64,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    generate_auto_range(input, live, factor, points, points, visit, stop)
}

pub(crate) fn generate_auto_range(
    input: &SingleSearchInputV1,
    live: ControlLive,
    factor: f32,
    minimum: u64,
    maximum: u64,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    generate(
        input,
        live,
        TeamScoring::AutoOnly(factor),
        TeamPass::Bins(minimum, maximum),
        None,
        visit,
        stop,
    )
}

/// Every legal roster belongs to one group in one of these actual loadouts.
/// The strongest five distinct characters and their highest possible bonuses
/// give a ceiling even when those two extremes need different cards.
pub(crate) fn auto_upper_bound(
    input: &SingleSearchInputV1,
    live: ControlLive,
    factor: f32,
    mut stop: impl FnMut() -> bool,
) -> Result<Option<u64>, Failure> {
    if !valid_auto_factor(input, live, factor)
        || (live == ControlLive::Free
            && !matches!(input.event_rule, SingleEventRuleV1::Normal { .. }))
    {
        return Err(Failure::InvalidData);
    }
    if stop() {
        return Ok(None);
    }
    let groups = build_groups(input, None);
    if groups.is_empty() {
        return Ok(Some(0));
    }
    let song = live.prepare(input).map_err(|_| Failure::InvalidData)?;
    let support = support_for(input, &support_ranking(input), &[u32::MAX; 5]).1;
    let mut ceiling = 0;
    for loadout in &input.area_configurations {
        if stop() {
            return Ok(None);
        }
        let auto = auto_parameters(input, &loadout.selected_area_item_ids);
        let cards = card_bounds::<true>(input, &loadout.selected_area_item_ids, Some(&auto));
        for group in &groups {
            let bound = suffix_bounds::<true>(group, &cards)[0][5];
            if (bound.power as f64) >= input.min_total_power {
                let score = group.score_bound::<true>(
                    &song,
                    bound.power as f64,
                    TeamScoring::AutoOnly(factor),
                );
                ceiling = ceiling.max(points_at(input, live, score, bound.rate(), support));
            }
        }
    }
    Ok(Some(ceiling))
}

#[cfg(test)]
pub(crate) fn generate_approach_teams(
    input: &SingleSearchInputV1,
    live: ControlLive,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    generate_approach_teams_for(input, live, None, visit, stop)
}

pub(crate) fn generate_mode_peak(
    input: &SingleSearchInputV1,
    live: ControlLive,
    factor: Option<f32>,
    auto: bool,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    let scoring = match (factor, auto) {
        (Some(f), true) => TeamScoring::AutoOnly(f),
        (Some(f), false) => TeamScoring::ManualPeak(f),
        _ => TeamScoring::Manual,
    };
    generate(input, live, scoring, TeamPass::Approach, None, visit, stop)
}

#[cfg(test)]
pub(crate) fn generate_approach_teams_for(
    input: &SingleSearchInputV1,
    live: ControlLive,
    auto_factor: Option<f32>,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    generate(
        input,
        live,
        TeamScoring::paired(auto_factor),
        TeamPass::Approach,
        None,
        visit,
        stop,
    )
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum TeamPass {
    Bins(u64, u64),
    Approach,
}

fn valid_auto_factor(input: &SingleSearchInputV1, live: ControlLive, factor: f32) -> bool {
    matches!(factor, 0.5 | 0.75) && live.allows_auto() && !input.fever.iter().any(|&f| f)
}

fn generate(
    input: &SingleSearchInputV1,
    live: ControlLive,
    scoring: TeamScoring,
    pass: TeamPass,
    entry: Option<(usize, [u32; 5])>,
    visit: impl FnMut(ScoreControlTeamV1) -> bool,
    stop: impl FnMut() -> bool,
) -> Result<TeamGeneration, Failure> {
    if scoring
        .auto_factor()
        .is_some_and(|factor| !valid_auto_factor(input, live, factor))
    {
        return Err(Failure::InvalidData);
    }
    let (min_points, max_points) = match pass {
        TeamPass::Bins(min, max) => (min.max(1), max),
        TeamPass::Approach => (1, u64::MAX),
    };
    let manual_pool = live.manual_pool(input);
    let manual_only = matches!(scoring, TeamScoring::Manual | TeamScoring::ManualPeak(_));
    let groups = build_groups(
        input,
        if manual_only {
            manual_pool.as_deref()
        } else {
            None
        },
    );
    let mut result = TeamGeneration {
        has_legal_group: !groups.is_empty(),
        exhaustive: true,
        evaluated: 0,
        highest_points: 0,
        maximum_proven: false,
    };
    if groups.is_empty() || min_points > max_points {
        return Ok(result);
    }
    if !matches!(input.event_rule, SingleEventRuleV1::Normal { .. }) && live == ControlLive::Free {
        return Err(Failure::InvalidData);
    }
    // Seed both pools before the shared exhaustive pass. Drawing exclusively
    // from AUTO can miss nearly every legal manual team in a large collection.
    let manual_groups = match (&manual_pool, scoring) {
        (Some(pool), TeamScoring::Both(_)) => build_groups(input, Some(pool)),
        _ => Vec::new(),
    };
    let ranking = support_ranking(input);
    let mut ev = Evaluator {
        input,
        manual_pool,
        song: live.prepare(input).map_err(|_| Failure::InvalidData)?,
        live,
        scoring,
        auto_loadouts: (0..input.area_configurations.len())
            .map(|_| OnceCell::new())
            .collect(),
        support_ceiling: support_for(input, &ranking, &[u32::MAX; 5]).1,
        support_ranking: ranking,
        max_points,
        min_points,
        partial: 0,
        windows: BTreeMap::new(),
        evaluated: 0,
        highest_points: 0,
        visit,
        stop,
    };
    'work: {
        if pass == TeamPass::Approach {
            let rosters = groups
                .iter()
                .map(Group::roster_count)
                .fold(0usize, usize::saturating_add);
            if rosters.saturating_mul(input.area_configurations.len()) > 16_384 {
                result.exhaustive = false;
                if ev.approach_seeds(&groups)? {
                    break 'work;
                }
                for (configuration, loadout) in input.area_configurations.iter().enumerate() {
                    if (ev.stop)() {
                        break 'work;
                    }
                    let cards = card_bounds::<true>(
                        input,
                        &loadout.selected_area_item_ids,
                        ev.auto_rows(configuration),
                    );
                    for group in &groups {
                        let space = MaximumSpace {
                            group,
                            configuration,
                            cards: &cards,
                            suffix: suffix_bounds::<true>(group, &cards),
                        };
                        if ev.maximize(&space, 0, 0, &mut [0; 5], Bound::default())? {
                            break 'work;
                        }
                    }
                }
                result.maximum_proven = true;
                break 'work;
            }
            // Here full enumeration is cheaper than ranking a sample. It also
            // retains rare yields just below a boost limit or at exactly the gap.
        }
        if let Some((index, order)) = entry {
            if index >= input.area_configurations.len()
                || order.iter().any(|&id| id as usize >= input.cards.len())
            {
                return Err(Failure::InvalidData);
            }
            let cards = order.map(|id| &input.cards[id as usize]);
            let distinct = cards
                .iter()
                .map(|c| c.character_id)
                .collect::<BTreeSet<_>>();
            let first = cards[0].skill_contexts.mixed;
            let legal = distinct.len() == 5
                && cards.iter().all(|c| {
                    let s = c.skill_contexts.mixed;
                    !c.is_excluded
                        && s.master_skill_id == first.master_skill_id
                        && s.skill_level == first.skill_level
                });
            if legal && ev.team(index, order, Some(order))? {
                result.exhaustive = false;
                break 'work;
            }
        }
        // Cover different skills, powers and bonuses before entering any large
        // product of five character pools. These seeds never remove a search branch.
        let configs = input.area_configurations.len();
        let mut first_configs = vec![0, configs / 2, configs - 1];
        first_configs.dedup();
        for index in first_configs {
            for seed in 0..5 {
                for group in manual_groups.iter().chain(&groups) {
                    if let Some(&ids) = group.seeds.get(seed)
                        && ev.team(index, ids, None)?
                    {
                        result.exhaustive = false;
                        break 'work;
                    }
                }
            }
        }
        let mut sample_state = 0x3fa01234567849b1;
        for round in 0..32 {
            for group in manual_groups.iter().chain(&groups) {
                let ids = group.sample(&mut sample_state);
                let index = if round == 0 {
                    0
                } else {
                    (sample_state % configs as u64) as usize
                };
                if ev.team(index, ids, None)? {
                    result.exhaustive = false;
                    break 'work;
                }
            }
        }
        let mut caps = vec![(BTreeMap::new(), BTreeMap::new()); groups.len()];
        let mut bins = BTreeMap::new();
        for index in 0..configs {
            let items = &input.area_configurations[index].selected_area_item_ids;
            let cards = card_bounds::<false>(input, items, ev.auto_rows(index));
            let upper =
                (min_points > 1).then(|| card_bounds::<true>(input, items, ev.auto_rows(index)));
            for (group, (caps, min)) in groups.iter().zip(&mut caps) {
                let mut space = BranchSpace {
                    group,
                    configuration: index,
                    cards: &cards,
                    suffix: suffix_bounds::<false>(group, &cards),
                    caps,
                    exact: upper.as_ref().map(|u| SinglePlayBounds {
                        cards: u,
                        suffix: suffix_bounds::<true>(group, u),
                        minimum: min,
                        bins: &mut bins,
                    }),
                };
                if ev.enumerate(&mut space, 0, 0, &mut [0; 5], [Bound::default(); 2])? {
                    result.exhaustive = false;
                    break 'work;
                }
            }
        }
    }
    result.evaluated = ev.evaluated;
    result.highest_points = ev.highest_points;
    result.maximum_proven |= pass == TeamPass::Approach && result.exhaustive;
    Ok(result)
}

#[cfg(test)]
mod maximum_tests {
    use super::*;
    use bandori_medley_model::SkillBehaviorV1;
    use serde_json::json;

    fn fixture() -> SingleSearchInputV1 {
        let skill = |percent| {
            json!({
                "masterSkillId": 1, "skillLevel": 1, "durationSeconds": 3,
                "behavior": { "kind": "score", "scoreUpPercent": percent },
                "isRateUpWithPerfect": false
            })
        };
        let cards: Vec<_> = (0..12).map(|i| json!({
            "instanceId": i, "masterCardId": i + 1, "characterId": i + 1,
            "bandId": 1 + i % 2, "attribute": "pure", "isExcluded": false,
            "characterParameter": [2000.25 + f64::from(i * 31), 181.375, 121.0625],
            "eventParameter": [i, 0, 0],
            "skillContexts": { "mixed": skill(5), "sameBand": skill(200), "sameAttribute": skill(5),
               "sameBandAndAttribute": skill(200) }
        })).collect();
        let items: Vec<_> = (1..=22)
            .map(|id| {
                json!({
                    "areaItemId": id, "targetBandIds": [1 + id % 2], "targetAttributes": ["pure"],
                    "parameterRates": [0.1 + f64::from((id * 7) % 23) / 20.0, 0.11, 0.037]
                })
            })
            .collect();
        let configs: Vec<_> = (1..=22)
            .map(|i| json!({"selectedAreaItemIds":[i]}))
            .collect();
        let notes: Vec<_> = (0..36)
            .map(|i| {
                json!({
                    "noteId": i, "timeSeconds": f64::from(i)/3.0, "isSkillTrigger": i % 6 == 0
                })
            })
            .collect();
        serde_json::from_value(json!({
            "schemaVersion": crate::SINGLE_INPUT_VERSION, "scoringRulesVersion": crate::SINGLE_RULES_VERSION,
            "perfectRate": {"numerator": 87, "decimalScale": 2},
            "cards": cards, "areaItems": items, "areaConfigurations": configs,
            "song":{"slot":0,"songId":1,"difficulty":"expert","playLevel":25,"notes":notes},
            "fever": vec![false; 36],
            "pointBonusRates": (0..12).map(|i| f64::from((i*5)%4)/8.0).collect::<Vec<_>>(),
            "supportPowers": (0..12).map(|i| 2999.7 * f64::from((i*7)%9)).collect::<Vec<_>>(),
            "missionSupport": true, "eventRule":{"kind":"normal","base":50,"divisor":190,"formula":2},
            "target":"event_point","otherSkills":null,"encoreActor":0,"otherPlayersPower":0,
            "minLeaderScoreUpPercent":0,"minTotalPower":0,"resultLimit":1
        })).unwrap()
    }

    #[test]
    fn certified_peak_matches_every_loadout_and_roster_and_survives_interruption() {
        let mut input = fixture();
        for live in [
            ControlLive::Free,
            ControlLive::MedleyFirstSong,
            ControlLive::Versus {
                formula: 2,
                placement: 4,
            },
            ControlLive::Versus {
                formula: 2,
                placement: 5,
            },
        ] {
            if live != ControlLive::Free {
                input.mission_support = false;
                input.event_rule = SingleEventRuleV1::None;
                input.target = crate::SingleTargetV1::Score;
            }
            input.validate().unwrap();
            let mut maximum = 0;
            let oracle = generate_teams(
                &input,
                live,
                u64::MAX,
                false,
                None,
                |team| {
                    maximum = maximum.max(team.points);
                    false
                },
                || false,
            )
            .unwrap();
            assert!(oracle.exhaustive);
            let result = generate_approach_teams(&input, live, |_| false, || false).unwrap();
            assert!(result.maximum_proven);
            assert!(!result.exhaustive);
            assert_eq!(result.highest_points, maximum);

            let mut polls = 0;
            let interrupted = generate_approach_teams(
                &input,
                live,
                |_| false,
                || {
                    polls += 1;
                    polls >= 5
                },
            )
            .unwrap();
            assert!(!interrupted.maximum_proven && !interrupted.exhaustive);
            assert!((1..=maximum).contains(&interrupted.highest_points));
        }
        input.area_configurations.truncate(1);
        let small = generate_approach_teams(
            &input,
            ControlLive::Versus {
                formula: 2,
                placement: 4,
            },
            |_| false,
            || false,
        )
        .unwrap();
        assert!(small.exhaustive && small.maximum_proven);
    }

    #[test]
    fn native_gear_and_five_slot_sums_recover_activity_bin_boundaries() {
        // Only the five stat vectors, effective equipment rates and counts of
        // skill-covered notes are needed from each real boundary example.
        let cases = [
            (
                [
                    [15600, 13236, 12223],
                    [11841, 14311, 11959],
                    [12332, 14224, 11810],
                    [11794, 14130, 13056],
                    [13072, 11397, 13880],
                ],
                [
                    [0.0, 0.0, 22.0],
                    [26.0, 26.0, 48.0],
                    [26.0, 26.0, 48.0],
                    [0.0, 0.0, 22.0],
                    [26.0, 26.0, 48.0],
                ],
                27,
                804,
                130.0,
                [54, 66, 71, 42, 54, 54],
                0.71,
                (130.0, 26000.0, 2),
                238563.90625,
                675832,
                265,
                676977,
                266,
            ),
            (
                [
                    [13399, 12299, 14447],
                    [10538, 12041, 13425],
                    [10465, 9598, 15927],
                    [11471, 11570, 12694],
                    [11498, 12712, 11687],
                ],
                [
                    [26.75, 26.75, 48.75],
                    [26.75, 26.75, 48.75],
                    [58.75, 58.75, 80.75],
                    [26.75, 26.75, 48.75],
                    [26.75, 26.75, 48.75],
                ],
                22,
                459,
                100.0,
                [18, 27, 24, 14, 16, 17],
                0.20,
                (50.0, 10000.0, 0),
                259446.15625,
                570400,
                128,
                569825,
                127,
            ),
        ];
        for (
            raw,
            rates,
            level,
            count,
            percent,
            covered,
            bonus,
            event,
            expected_power,
            expected_score,
            expected_pt,
            old_score,
            old_pt,
        ) in cases
        {
            let mut input = fixture();
            input.cards.truncate(5);
            input.area_items.truncate(5);
            input.area_configurations.truncate(1);
            input.area_configurations[0].selected_area_item_ids = (1..=5).collect();
            input.point_bonus_rates = vec![bonus, 0.0, 0.0, 0.0, 0.0];
            input.support_powers = vec![0.0; 5];
            input.mission_support = false;
            input.event_rule = SingleEventRuleV1::Normal {
                base: event.0,
                divisor: event.1,
                formula: event.2,
            };
            for (i, (card, item)) in input
                .cards
                .iter_mut()
                .zip(&mut input.area_items)
                .enumerate()
            {
                card.band_id = i as u32 + 1;
                card.character_parameter = raw[i].map(f64::from);
                card.event_parameter = [0.0; 3];
                let mut skill = card.skill_contexts.mixed;
                skill.duration_seconds = 1.0;
                skill.behavior = SkillBehaviorV1::Score {
                    score_up_percent: percent,
                };
                card.skill_contexts = crate::SearchCardSkillContextsV1 {
                    mixed: skill,
                    same_band: skill,
                    same_attribute: skill,
                    same_band_and_attribute: skill,
                };
                item.target_band_ids = vec![card.band_id];
                item.parameter_rates = rates[i].map(|v| v / 100.0);
            }
            input.song.play_level = level;
            input.song.notes.clear();
            let mut push = |t, trigger| {
                input.song.notes.push(bandori_medley_model::ScoringNoteV1 {
                    note_id: input.song.notes.len() as u32,
                    time_seconds: t,
                    is_skill_trigger: trigger,
                });
            };
            for (i, n) in covered.into_iter().enumerate() {
                let start = i as f64 * 10.0;
                push(start, true);
                for _ in 0..n {
                    push(start + 0.5, false);
                }
            }
            for _ in covered.into_iter().sum::<usize>() + 6..count {
                push(80.0, false);
            }
            input.fever = vec![false; count];
            input.validate().unwrap();
            let order = [0, 1, 2, 3, 4];
            let loadout = &input.area_configurations[0];
            let stats: [[f32; 3]; 5] = auto_parameters(&input, &loadout.selected_area_item_ids)
                .try_into()
                .unwrap();
            assert_eq!(auto_formation_power(&stats, order), expected_power);
            let old = calculate_team_parameters(
                &input.cards,
                &input.area_items,
                loadout,
                order.map(|i| i as u32),
            )
            .unwrap()
            .deck_total_parameter;
            let song = PreparedSong::single(&input.song, 0.0, &input.fever).unwrap();
            assert_eq!(
                song.uniform_auto_score(input.cards[0].skill_contexts.mixed, old, 0.5)
                    .unwrap(),
                old_score
            );
            assert_eq!(
                points_at(&input, ControlLive::Free, old_score, bonus, 0.0),
                old_pt
            );
            let mut found = None;
            generate_teams_for(
                &input,
                ControlLive::Free,
                Some(0.5),
                expected_pt,
                true,
                Some((0, order.map(|i| i as u32))),
                |t| {
                    found = t.auto;
                    true
                },
                || false,
            )
            .unwrap();
            let auto = found.unwrap();
            assert_eq!(
                (auto.model_score, auto.points),
                (expected_score, expected_pt)
            );
        }
    }

    #[test]
    fn auto_bounds_cover_formation_rounding_above_the_ideal_power_ceiling() {
        let mut input = fixture();
        input.cards.truncate(5);
        input.area_items.clear();
        input.area_configurations.truncate(1);
        input.area_configurations[0].selected_area_item_ids.clear();
        input.support_powers = vec![0.0; 5];
        input.point_bonus_rates = vec![0.0; 5];
        input.mission_support = false;
        input.event_rule = SingleEventRuleV1::Normal {
            base: 10.0,
            divisor: 1.0,
            formula: 2,
        };
        for (index, card) in input.cards.iter_mut().enumerate() {
            card.character_parameter = [if index == 0 { 16_777_216.0 } else { 3.0 }, 0.0, 0.0];
            card.event_parameter = [0.0; 3];
            let mut skill = card.skill_contexts.mixed;
            skill.behavior = SkillBehaviorV1::Neutral;
            card.skill_contexts = crate::SearchCardSkillContextsV1 {
                mixed: skill,
                same_band: skill,
                same_attribute: skill,
                same_band_and_attribute: skill,
            };
        }
        input.song.notes.truncate(6);
        for note in &mut input.song.notes {
            note.is_skill_trigger = true;
        }
        input.song.play_level = 5;
        input.fever = vec![false; 6];
        input.min_total_power = 16_777_228.0;
        input.validate().unwrap();
        let stats: [[f32; 3]; 5] = auto_parameters(&input, &[]).try_into().unwrap();
        let fixed = [1, 3, 2, 0, 4];
        assert_eq!(auto_formation_power(&stats, [0, 1, 2, 3, 4]), 16_777_232.0);
        assert_eq!(auto_formation_power(&stats, fixed), 16_777_228.0);
        let upper_reward = 6 * 4_194_308 + 10;
        assert!(
            auto_upper_bound(&input, ControlLive::Free, 0.5, || false)
                .unwrap()
                .unwrap()
                >= upper_reward
        );
        let mut seen = false;
        generate_auto_bin(
            &input,
            ControlLive::Free,
            0.5,
            upper_reward,
            |_| {
                seen = true;
                true
            },
            || false,
        )
        .unwrap();
        assert!(seen);
        let mut fixed_reward = 0;
        generate_teams_for(
            &input,
            ControlLive::Free,
            Some(0.5),
            u64::MAX,
            false,
            Some((0, fixed.map(|i| i as u32))),
            |t| {
                assert_eq!(t.member_instance_ids, fixed.map(|i| i as u32));
                fixed_reward = t.auto.unwrap().points;
                true
            },
            || false,
        )
        .unwrap();
        assert_eq!(fixed_reward, 6 * 4_194_307 + 10);
        input.min_total_power += 1.0;
        // The higher native AUTO power cannot satisfy the user's manual-deck threshold.
        assert!(
            generate_auto_bin(
                &input,
                ControlLive::Free,
                0.5,
                upper_reward,
                |_| panic!("ineligible team"),
                || false
            )
            .unwrap()
            .exhaustive
        );
    }

    #[test]
    fn targets_and_bounds_cover_both_performance_methods_on_the_same_roster() {
        let mut input = fixture();
        input.area_configurations.truncate(1);
        input.validate().unwrap();
        let mut all = BTreeSet::new();
        let key = |team: &ScoreControlTeamV1| {
            let auto = team.auto.as_ref().unwrap();
            assert!(
                auto.score_min <= auto.model_score
                    && auto.score_max.is_none_or(|hi| auto.model_score <= hi)
            );
            (team.member_instance_ids, team.points, auto.points)
        };
        let full = generate_teams_for(
            &input,
            ControlLive::Free,
            Some(0.5),
            u64::MAX,
            false,
            None,
            |team| {
                all.insert(key(&team));
                false
            },
            || false,
        )
        .unwrap();
        assert!(full.exhaustive);
        let min = all.iter().map(|&(_, m, a)| m.min(a)).min().unwrap();
        let (_, manual, goal) = all.iter().copied().find(|&(_, m, a)| m > a).unwrap();
        assert!(
            manual > goal
                && minimum_points_for(&input, ControlLive::Free, Some(0.5)).unwrap() <= min
        );
        for single in [false, true] {
            let is_target = |pt| if single { pt == goal } else { pt <= goal };
            let reference: BTreeSet<_> = all
                .iter()
                .copied()
                .filter(|&(_, m, a)| is_target(m) || is_target(a))
                .collect();
            let mut seen = BTreeSet::new();
            let targeted = generate_teams_for(
                &input,
                ControlLive::Free,
                Some(0.5),
                goal,
                single,
                None,
                |team| {
                    seen.insert(key(&team));
                    false
                },
                || false,
            )
            .unwrap();
            assert!(targeted.exhaustive);
            assert_eq!(seen, reference);
        }
        let maximum_manual = all.iter().map(|r| r.1).max().unwrap();
        let maximum_auto = all.iter().map(|r| r.2).max().unwrap();
        assert!(maximum_manual > maximum_auto);
        let cap = auto_upper_bound(&input, ControlLive::Free, 0.5, || false)
            .unwrap()
            .unwrap();
        assert!(cap >= maximum_auto);
        assert_eq!(
            auto_upper_bound(&input, ControlLive::Free, 0.5, || true).unwrap(),
            None
        );
        for (lower, upper) in [
            (0, 0),
            (1, goal),
            (goal, goal + 17),
            (maximum_auto, u64::MAX),
            (goal + 1, goal),
        ] {
            let reference: BTreeSet<_> = all
                .iter()
                .copied()
                .filter(|r| (lower..=upper).contains(&r.2))
                .collect();
            let mut seen = BTreeSet::new();
            let stats = generate_auto_range(
                &input,
                ControlLive::Free,
                0.5,
                lower,
                upper,
                |t| {
                    seen.insert(key(&t));
                    false
                },
                || false,
            )
            .unwrap();
            assert!(stats.exhaustive);
            assert_eq!(seen, reference);
        }
        for target in [goal, maximum_auto, maximum_manual] {
            let reference: BTreeSet<_> = all.iter().copied().filter(|r| r.2 == target).collect();
            let mut seen = BTreeSet::new();
            let targeted = generate_auto_bin(
                &input,
                ControlLive::Free,
                0.5,
                target,
                |t| {
                    seen.insert(key(&t));
                    false
                },
                || false,
            )
            .unwrap();
            assert!(targeted.exhaustive);
            assert_eq!(seen, reference);
        }
        let stop_on_hit =
            generate_auto_bin(&input, ControlLive::Free, 0.5, goal, |_| true, || false).unwrap();
        assert!(!stop_on_hit.exhaustive);
        let interrupted = generate_auto_bin(
            &input,
            ControlLive::Free,
            0.5,
            maximum_manual,
            |_| false,
            || true,
        )
        .unwrap();
        assert!(!interrupted.exhaustive);
    }

    #[test]
    fn maximum_can_be_witnessed_only_by_auto_and_interruption_preserves_the_proof_boundary() {
        let mut input = fixture();
        input.perfect_rate.numerator = 0;
        input.perfect_rate.decimal_scale = 0;
        for card in &mut input.cards {
            let s = &mut card.skill_contexts;
            for skill in [
                &mut s.mixed,
                &mut s.same_band,
                &mut s.same_attribute,
                &mut s.same_band_and_attribute,
            ] {
                skill.behavior = SkillBehaviorV1::PerfectOnly {
                    score_up_percent: 200.0,
                };
            }
        }
        input.validate().unwrap();
        let mut top_manual = 0;
        let mut top_auto = 0;
        let full = generate_teams_for(
            &input,
            ControlLive::Free,
            Some(0.75),
            u64::MAX,
            false,
            None,
            |team| {
                top_manual = top_manual.max(team.points);
                top_auto = top_auto.max(team.auto.unwrap().points);
                false
            },
            || false,
        )
        .unwrap();
        assert!(full.exhaustive && top_auto > top_manual);
        assert!(
            auto_upper_bound(&input, ControlLive::Free, 0.75, || false)
                .unwrap()
                .unwrap()
                >= top_auto
        );
        let best =
            generate_approach_teams_for(&input, ControlLive::Free, Some(0.75), |_| false, || false)
                .unwrap();
        assert!(best.maximum_proven && !best.exhaustive);
        assert_eq!(best.highest_points, top_auto);
        let interrupted =
            generate_approach_teams_for(&input, ControlLive::Free, Some(0.75), |_| true, || false)
                .unwrap();
        assert!(!interrupted.maximum_proven);
    }
}
