use std::cmp::{Ordering, Reverse};
use std::collections::{BTreeMap, BTreeSet};

#[path = "score_control_auto_route.rs"]
mod auto_route;
pub(crate) use auto_route::{AutoRouteCandidate, AutoRouteLeg, AutoRouteSearch, plan_auto_route};

/// A witnessed zero-boost yield. Team identity includes formation and area items.
#[derive(Clone, Copy, Debug)]
pub(crate) struct RouteCandidate {
    pub pt: u64,
    pub team: usize,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct RouteLeg {
    pub candidate: usize,
    pub boost: u8,
    pub plays: u64,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum RouteSearch {
    Found {
        legs: Vec<RouteLeg>,
        minimum_finish_changes_proven: bool,
    },
    Impossible,
    Unknown,
}

type Counts = Vec<(usize, u64)>;

/// Compare boosted plays by their team's zero-boost yield, then boost. A
/// single final zero-boost play also ends the run without spending more fire.
/// Consume whole runs so comparison never scales with the player's target.
pub(crate) fn compare_approach(
    left: impl Iterator<Item = (u64, u8, u64)>,
    right: impl Iterator<Item = (u64, u8, u64)>,
) -> Ordering {
    let mut left = left.peekable();
    let mut right = right.peekable();
    let mut a = left.next();
    let mut b = right.next();
    while let (Some((pa, ba, na)), Some((pb, bb, nb))) = (a, b) {
        match (ba == 0, bb == 0) {
            (true, true) => return Ordering::Equal,
            (true, false) => {
                return if na == 1 && left.peek().is_none() {
                    Ordering::Greater
                } else {
                    Ordering::Less
                };
            }
            (false, true) => {
                return if nb == 1 && right.peek().is_none() {
                    Ordering::Less
                } else {
                    Ordering::Greater
                };
            }
            _ => {}
        }
        let order = (pa, ba).cmp(&(pb, bb));
        if order != Ordering::Equal {
            return order;
        }
        a = if na <= nb {
            left.next()
        } else {
            Some((pa, ba, na - nb))
        };
        b = if nb <= na {
            right.next()
        } else {
            Some((pb, bb, nb - na))
        };
    }
    Ordering::Equal
}

fn gcd(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

/// Maximize copies of a while solving ax + by = gap exactly over x,y >= 0.
fn pair_counts(gap: u64, a: u64, b: u64) -> Option<(u64, u64)> {
    let g = gcd(a, b);
    if !gap.is_multiple_of(g) {
        return None;
    }
    let modulus = a / g;
    let (mut old, mut new) = (i128::from(modulus), i128::from(b / g));
    let (mut old_coef, mut new_coef) = (0_i128, 1_i128);
    while new != 0 {
        let q = old / new;
        (old, new) = (new, old % new);
        (old_coef, new_coef) = (new_coef, old_coef - q * new_coef);
    }
    let inverse = old_coef.rem_euclid(i128::from(modulus)) as u128;
    let y = (u128::from(gap / g % modulus) * inverse % u128::from(modulus)) as u64;
    let remaining = gap.checked_sub(b.checked_mul(y)?)?;
    Some((remaining / a, y))
}

enum Reachability<T = Counts> {
    Found(T),
    Unreachable,
    Limited,
}

const MAX_RESIDUES: u64 = 65_536;

struct Residues {
    anchor: usize,
    unit: u64,
    distance: Vec<u64>,
    previous: Vec<Option<(usize, usize)>>,
}

impl Residues {
    fn path(&self, gap: u64) -> Reachability {
        let modulus = self.distance.len() as u64;
        let goal = gap / self.unit;
        let mut node = (goal % modulus) as usize;
        let shortest = self.distance[node];
        if shortest > goal || (node != 0 && self.previous[node].is_none()) {
            return Reachability::Unreachable;
        }
        let mut counts = BTreeMap::from([(self.anchor, (goal - shortest) / modulus)]);
        while let Some((parent, id)) = self.previous[node] {
            *counts.entry(id).or_default() += 1;
            node = parent;
        }
        Reachability::Found(counts.into_iter().collect())
    }

    /// Within each residue, the first feasible remainder congruent to the
    /// target modulo the preferred yield gives its largest number of plays.
    fn max_copies(&self, gap: u64, pt: u64, should_stop: &mut impl FnMut() -> bool) -> Option<u64> {
        let goal = gap / self.unit;
        let step = pt / self.unit;
        let modulus = self.distance.len() as u64;
        let cycle = modulus / gcd(modulus, step);
        let period = u128::from(cycle) * u128::from(step);
        let mut start = u128::from(goal % step);
        let mut best = u128::from(goal);
        for i in 0..cycle {
            if start >= best {
                break;
            }
            if i.is_multiple_of(256) && should_stop() {
                return None;
            }
            let residue = (start % u128::from(modulus)) as usize;
            if residue == 0 || self.previous[residue].is_some() {
                let distance = u128::from(self.distance[residue]);
                let extra = distance.saturating_sub(start).div_ceil(period);
                best = best.min(start + extra * period);
            }
            start += u128::from(step);
        }
        Some((goal - best as u64) / step)
    }
}

/// A single witness only needs the target residue. Planning the boosted prefix
/// queries many remainders against one table and settles every residue once.
fn build_residues(
    gap: u64,
    coins: &[usize],
    candidates: &[RouteCandidate],
    unit: u64,
    anchor: usize,
    stop_at_target: bool,
    should_stop: &mut impl FnMut() -> bool,
) -> Option<Residues> {
    let modulus = (candidates[anchor].pt / unit) as usize;
    let goal = gap / unit;
    let wanted = (goal % modulus as u64) as usize;
    // A heavier step with the same residue can be replaced by the lighter one
    // plus whole anchor plays. This also removes duplicate Pt across teams.
    let mut edges = BTreeMap::<usize, (u64, usize)>::new();
    for &id in coins {
        let weight = candidates[id].pt / unit;
        let step = (weight % modulus as u64) as usize;
        if step != 0 {
            let edge = edges.entry(step).or_insert((weight, id));
            if weight < edge.0 {
                *edge = (weight, id);
            }
        }
    }
    let edges: Vec<_> = edges.into_iter().collect();
    let mut distance = vec![u64::MAX; modulus];
    let mut previous = vec![None; modulus];
    let mut frontier = BTreeSet::new();
    distance[0] = 0;
    frontier.insert((0_u64, 0_usize));
    let mut work = 0_u32;
    while let Some((sum, from)) = frontier.pop_first() {
        if stop_at_target && from == wanted {
            break;
        }
        for &(step, (weight, id)) in &edges {
            if work.is_multiple_of(1_024)
                && (should_stop() || (!stop_at_target && work >= 2_097_152))
            {
                return None;
            }
            work = work.wrapping_add(1);
            if weight > goal - sum {
                continue;
            }
            let next = (from + step) % modulus;
            let value = sum + weight;
            if value < distance[next] || (value == u64::MAX && previous[next].is_none()) {
                frontier.remove(&(distance[next], next));
                distance[next] = value;
                previous[next] = Some((from, id));
                frontier.insert((value, next));
            }
        }
    }
    Some(Residues {
        anchor,
        unit,
        distance,
        previous,
    })
}

/// The shortest sum for each residue modulo a witnessed yield characterizes every
/// reachable sum in that residue: append copies of the modulus to reach the target.
fn coin_path(
    gap: u64,
    coins: &[usize],
    candidates: &[RouteCandidate],
    should_stop: &mut impl FnMut() -> bool,
) -> Reachability {
    let amount = |id: usize| candidates[id].pt;
    match *coins {
        [] => return Reachability::Unreachable,
        [a] => {
            return if gap.is_multiple_of(amount(a)) {
                Reachability::Found(vec![(a, gap / amount(a))])
            } else {
                Reachability::Unreachable
            };
        }
        [a, b] => {
            return match pair_counts(gap, amount(a), amount(b)) {
                Some((x, y)) => Reachability::Found(vec![(a, x), (b, y)]),
                None => Reachability::Unreachable,
            };
        }
        _ => {}
    }
    let common = coins.iter().fold(0, |g, &id| gcd(g, amount(id)));
    if !gap.is_multiple_of(common) {
        return Reachability::Unreachable;
    }
    // Bound browser working storage independently of the user's cumulative Pt.
    // A smaller witnessed modulus yields the same reachability proof.
    let Some(&anchor) = coins
        .iter()
        .filter(|&&id| amount(id) / common <= MAX_RESIDUES)
        .max_by_key(|&&id| amount(id))
    else {
        return Reachability::Limited;
    };
    if gap.is_multiple_of(amount(anchor)) {
        return Reachability::Found(vec![(anchor, gap / amount(anchor))]);
    }
    build_residues(gap, coins, candidates, common, anchor, true, should_stop)
        .map_or(Reachability::Limited, |table| table.path(gap))
}

/// Grouping all plays of each team is always possible in a zero-boost finish.
/// Each new team therefore costs one change; an incoming team costs zero.
fn minimum_team_path(
    gap: u64,
    groups: &BTreeMap<usize, Vec<usize>>,
    candidates: &[RouteCandidate],
    entry: Option<usize>,
    should_stop: &mut impl FnMut() -> bool,
) -> Reachability {
    let common = groups
        .values()
        .flatten()
        .fold(0, |g, &id| gcd(g, candidates[id].pt));
    if !gap.is_multiple_of(common) {
        return Reachability::Unreachable;
    }
    let Some(width) = usize::try_from(gap / common)
        .ok()
        .and_then(|n| n.checked_add(1))
    else {
        return Reachability::Limited;
    };
    // Budget the full predecessor table and work before allocating it. The
    // residue search still works for gaps far beyond this exact quality pass.
    if width.saturating_mul(groups.len()) > 524_288
        || width.saturating_mul(groups.values().map(Vec::len).sum()) > 2_000_000
    {
        return Reachability::Limited;
    }
    const FIRST: u32 = 1;
    const SELECTED: u32 = 2;
    const INF: u32 = u32::MAX / 2;
    let mut best = vec![INF; width];
    best[0] = 0;
    let mut within = vec![INF; width];
    let mut choices = vec![0_u32; width * groups.len()];
    for (row, (&team, ids)) in choices.chunks_exact_mut(width).zip(groups) {
        if should_stop() {
            return Reachability::Limited;
        }
        within.fill(INF);
        let cost = u32::from(entry != Some(team));
        for (i, &id) in ids.iter().enumerate() {
            let pt = (candidates[id].pt / common) as usize;
            for total in pt..width {
                if total.is_multiple_of(2_048) && should_stop() {
                    return Reachability::Limited;
                }
                let first = best[total - pt] + cost;
                let extra = within[total - pt];
                let proposed = first.min(extra);
                if proposed < within[total] {
                    within[total] = proposed;
                    row[total] = (((i + 1) as u32) << 2) | if first <= extra { FIRST } else { 0 };
                }
            }
        }
        for total in 1..width {
            if within[total] < best[total] {
                best[total] = within[total];
                row[total] |= SELECTED;
            }
        }
    }
    let mut remaining = width - 1;
    if best[remaining] == INF {
        return Reachability::Unreachable;
    }
    let mut counts = BTreeMap::new();
    for (row, ids) in choices.chunks_exact(width).rev().zip(groups.values().rev()) {
        if row[remaining] & SELECTED == 0 {
            continue;
        }
        loop {
            let code = row[remaining];
            let id = ids[((code >> 2) - 1) as usize];
            *counts.entry(id).or_insert(0) += 1;
            remaining -= (candidates[id].pt / common) as usize;
            if code & FIRST != 0 {
                break;
            }
        }
    }
    debug_assert_eq!(remaining, 0);
    Reachability::Found(counts.into_iter().collect())
}

#[derive(Debug)]
struct Plan {
    legs: Vec<RouteLeg>,
    changes: usize,
    plays: u64,
}

impl Plan {
    fn from_counts(
        counts: &[(usize, u64)],
        candidates: &[RouteCandidate],
        entry: Option<usize>,
    ) -> Self {
        let mut legs: Vec<_> = counts
            .iter()
            .filter(|(_, count)| *count > 0)
            .map(|&(candidate, plays)| RouteLeg {
                candidate,
                plays,
                boost: 0,
            })
            .collect();
        legs.sort_by_key(|leg| {
            let c = candidates[leg.candidate];
            (entry != Some(c.team), c.team, Reverse(c.pt))
        });
        let mut active = entry;
        let changes = legs
            .iter()
            .filter(|leg| {
                let team = candidates[leg.candidate].team;
                let changed = active.is_some_and(|old| old != team);
                active = Some(team);
                changed
            })
            .count();
        let plays = legs.iter().map(|leg| leg.plays).sum();
        Self {
            legs,
            changes,
            plays,
        }
    }
}

fn offer(best: &mut Option<Plan>, next: Plan) {
    if best
        .as_ref()
        .is_none_or(|p| (next.changes, next.plays) < (p.changes, p.plays))
    {
        *best = Some(next);
    }
}

fn finish_result(plan: Plan, excluded_zero: bool) -> RouteSearch {
    RouteSearch::Found {
        minimum_finish_changes_proven: plan.changes == 0 || (excluded_zero && plan.changes == 1),
        legs: plan.legs,
    }
}

fn interrupted(best: Option<Plan>, excluded_zero: bool) -> RouteSearch {
    best.map_or(RouteSearch::Unknown, |plan| {
        finish_result(plan, excluded_zero)
    })
}

fn plan_finish(
    gap: u64,
    candidates: &[RouteCandidate],
    entry_team: Option<usize>,
    lower_bound: u64,
    all_candidates_seen: bool,
    should_stop: &mut impl FnMut() -> bool,
) -> RouteSearch {
    if gap == 0 {
        return RouteSearch::Found {
            legs: Vec::new(),
            minimum_finish_changes_proven: true,
        };
    }
    if gap < lower_bound {
        return RouteSearch::Impossible;
    }
    let missing = || {
        if all_candidates_seen {
            RouteSearch::Impossible
        } else {
            RouteSearch::Unknown
        }
    };
    let mut by_pt = BTreeMap::new();
    let mut by_team = BTreeMap::<usize, Vec<usize>>::new();
    let mut best: Option<Plan> = None;
    for (id, &RouteCandidate { pt, team }) in candidates.iter().enumerate() {
        if id.is_multiple_of(1_024) && should_stop() {
            return interrupted(best, false);
        }
        if pt == 0 || pt > gap {
            continue;
        }
        let representative = by_pt.entry(pt).or_insert(id);
        if Some(team) == entry_team {
            *representative = id;
        }
        by_team.entry(team).or_default().push(id);
        if gap.is_multiple_of(pt) {
            let plan = Plan::from_counts(&[(id, gap / pt)], candidates, entry_team);
            if plan.changes == 0 && entry_team.is_some() {
                return finish_result(plan, false);
            }
            offer(&mut best, plan);
        }
    }
    if by_pt.is_empty() {
        return missing();
    }
    let min = *by_pt.first_key_value().unwrap().0;
    let max = *by_pt.last_key_value().unwrap().0;
    if gap.div_ceil(max) > gap / min || !gap.is_multiple_of(by_pt.keys().copied().fold(0, gcd)) {
        return missing();
    }
    let mut coins: Vec<_> = by_pt.into_values().rev().collect();
    let mut excluded_zero = all_candidates_seen;
    if best.as_ref().is_some_and(|p| p.changes == 0) {
        return finish_result(best.unwrap(), false);
    }
    for (&team, ids) in &mut by_team {
        if ids.len() == 1 {
            continue;
        }
        ids.sort_by_key(|&id| Reverse(candidates[id].pt));
        ids.dedup_by_key(|&mut id| candidates[id].pt);
        if entry_team.is_some_and(|entry| team != entry) {
            continue;
        }
        if should_stop() {
            return interrupted(best, false);
        }
        match coin_path(gap, ids, candidates, should_stop) {
            Reachability::Found(counts) => {
                return finish_result(Plan::from_counts(&counts, candidates, entry_team), false);
            }
            Reachability::Limited => excluded_zero = false,
            Reachability::Unreachable => {}
        }
    }
    // A two-play finish with one switch matches the change lower bound
    // once one-team finishes have been checked. Find complements linearly.
    let (mut high, mut low) = (0, coins.len() - 1);
    while high < low {
        let (a, b) = (coins[high], coins[low]);
        match candidates[a].pt.cmp(&(gap - candidates[b].pt)) {
            std::cmp::Ordering::Greater => high += 1,
            std::cmp::Ordering::Less => low -= 1,
            std::cmp::Ordering::Equal => {
                offer(
                    &mut best,
                    Plan::from_counts(&[(a, 1), (b, 1)], candidates, entry_team),
                );
                high += 1;
                low -= 1;
            }
        }
    }
    // A fixed handoff team has one zero-boost yield. A one-switch finish
    // can either use the other team alone or pair it with this known yield.
    if best.as_ref().is_some_and(|p| p.changes == 1 && p.plays > 2)
        && let Some(&[active]) = entry_team
            .and_then(|team| by_team.get(&team))
            .map(Vec::as_slice)
    {
        for (i, &other) in coins.iter().enumerate() {
            if i.is_multiple_of(128) && should_stop() {
                return interrupted(best, excluded_zero);
            }
            if other == active {
                continue;
            }
            let (a, b) = if candidates[active].pt >= candidates[other].pt {
                (active, other)
            } else {
                (other, active)
            };
            if let Some((x, y)) = pair_counts(gap, candidates[a].pt, candidates[b].pt)
                && best.as_ref().is_some_and(|p| x + y < p.plays)
            {
                offer(
                    &mut best,
                    Plan::from_counts(&[(a, x), (b, y)], candidates, entry_team),
                );
            }
        }
    }
    if best.as_ref().is_some_and(|p| p.changes == 1) {
        return finish_result(best.unwrap(), excluded_zero);
    }
    if let Some(entry) = entry_team {
        coins.sort_by_key(|&id| (candidates[id].team != entry, Reverse(candidates[id].pt)));
    }
    // Check cheap two-yield plans first. The subsequent residue search admits
    // any number of yields, even when no pair works.
    let mut attempts = 0_u32;
    'pairs: for (position, &a) in coins.iter().enumerate() {
        for &b in &coins[position + 1..] {
            if attempts.is_multiple_of(128) && should_stop() {
                return interrupted(best, excluded_zero);
            }
            if attempts >= 2_048 {
                break 'pairs;
            }
            attempts += 1;
            let (high, low) = if candidates[a].pt >= candidates[b].pt {
                (a, b)
            } else {
                (b, a)
            };
            if let Some((x, y)) = pair_counts(gap, candidates[high].pt, candidates[low].pt) {
                let plan = Plan::from_counts(&[(high, x), (low, y)], candidates, entry_team);
                if plan.changes <= 1 {
                    return finish_result(plan, excluded_zero);
                }
                offer(&mut best, plan);
            }
        }
    }
    match minimum_team_path(gap, &by_team, candidates, entry_team, should_stop) {
        Reachability::Found(counts) => {
            let plan = Plan::from_counts(&counts, candidates, entry_team);
            return RouteSearch::Found {
                minimum_finish_changes_proven: all_candidates_seen || plan.changes == 0,
                legs: plan.legs,
            };
        }
        Reachability::Unreachable => return missing(),
        Reachability::Limited => {}
    }
    let path = coin_path(gap, &coins, candidates, should_stop);
    if let Reachability::Found(ref counts) = path {
        offer(&mut best, Plan::from_counts(counts, candidates, entry_team));
    }
    let Some(plan) = best else {
        return if matches!(path, Reachability::Unreachable) {
            missing()
        } else {
            RouteSearch::Unknown
        };
    };
    finish_result(plan, excluded_zero)
}

/// Find a representation containing as many copies of the certified strongest
/// yield as possible. Removing five or fifteen such copies always leaves an
/// executable zero-boost finish. No weaker team needs a boosted play.
fn strongest_counts(
    gap: u64,
    high: usize,
    coins: &[usize],
    candidates: &[RouteCandidate],
    should_stop: &mut impl FnMut() -> bool,
) -> Reachability {
    let pt = candidates[high].pt;
    if gap.is_multiple_of(pt) {
        return Reachability::Found(vec![(high, gap / pt)]);
    }
    let pair = |other: usize| {
        pair_counts(gap, pt, candidates[other].pt).map(|(x, y)| vec![(high, x), (other, y)])
    };
    if coins.len() <= 2 {
        return coins
            .iter()
            .find(|&&id| id != high)
            .and_then(|&other| pair(other))
            .map_or(Reachability::Unreachable, Reachability::Found);
    }
    let unit = coins.iter().fold(0, |g, &id| gcd(g, candidates[id].pt));
    if !gap.is_multiple_of(unit) {
        return Reachability::Unreachable;
    }
    let anchor = *coins.iter().min_by_key(|&&id| candidates[id].pt).unwrap();
    if candidates[anchor].pt / unit <= MAX_RESIDUES
        && let Some(table) =
            build_residues(gap, coins, candidates, unit, anchor, false, should_stop)
    {
        if matches!(table.path(gap), Reachability::Unreachable) {
            return Reachability::Unreachable;
        }
        if let Some(copies) = table.max_copies(gap, pt, should_stop)
            && let Reachability::Found(mut counts) = table.path(gap - copies * pt)
        {
            counts.push((high, copies));
            return Reachability::Found(counts);
        }
    }
    // A bounded residue table may be unavailable. Keep any witnessed strong-
    // team pair without treating an unsearched remainder as impossible.
    let mut best = None;
    for (i, &other) in coins.iter().enumerate() {
        if i.is_multiple_of(128) && should_stop() {
            break;
        }
        if other != high
            && let Some(counts) = pair(other)
            && best
                .as_ref()
                .is_none_or(|prev: &Counts| counts[0].1 > prev[0].1)
        {
            best = Some(counts);
        }
    }
    best.map_or(Reachability::Limited, Reachability::Found)
}

/// The automatic handoff may end immediately with one zero-boost play. An
/// explicit finish-only request instead always minimizes changes first.
fn auto_finish(
    remaining: u64,
    candidates: &[RouteCandidate],
    incoming: Option<usize>,
    lower_bound: u64,
    complete: bool,
    witness: Option<Plan>,
    should_stop: &mut impl FnMut() -> bool,
) -> RouteSearch {
    if remaining > 0
        && let Some((id, c)) = candidates
            .iter()
            .enumerate()
            .filter(|(_, c)| c.pt == remaining)
            .min_by_key(|(_, c)| Some(c.team) != incoming)
    {
        let no_switch = incoming.is_none_or(|team| team == c.team);
        let excluded_zero = !no_switch && complete && {
            let active: Vec<_> = candidates
                .iter()
                .enumerate()
                .filter(|(_, c)| Some(c.team) == incoming && c.pt > 0 && c.pt <= remaining)
                .map(|(id, _)| id)
                .collect();
            matches!(
                coin_path(remaining, &active, candidates, should_stop),
                Reachability::Unreachable
            )
        };
        return finish_result(
            Plan::from_counts(&[(id, 1)], candidates, incoming),
            excluded_zero,
        );
    }
    if witness.as_ref().is_some_and(|p| p.changes == 0) {
        return finish_result(witness.unwrap(), false);
    }
    let result = plan_finish(
        remaining,
        candidates,
        incoming,
        lower_bound,
        complete,
        should_stop,
    );
    let Some(witness) = witness else {
        return result;
    };
    if let RouteSearch::Found {
        ref legs,
        minimum_finish_changes_proven,
    } = result
    {
        let mut active = incoming;
        let changes = legs
            .iter()
            .filter(|leg| {
                let next = candidates[leg.candidate].team;
                let changed = active.is_some_and(|old| old != next);
                active = Some(next);
                changed
            })
            .count();
        if (changes, legs.iter().map(|l| l.plays).sum::<u64>()) <= (witness.changes, witness.plays)
        {
            return result;
        }
        if changes == witness.changes && minimum_finish_changes_proven {
            return RouteSearch::Found {
                legs: witness.legs,
                minimum_finish_changes_proven: true,
            };
        }
    }
    finish_result(witness, false)
}

/// Only the externally certified global maximum may spend fire. A partial
/// roster without this certificate can still return a witnessed zero-boost route.
pub(crate) fn plan_route_with_approach(
    gap: u64,
    candidates: &[RouteCandidate],
    entry_team: Option<usize>,
    approach_pt: Option<u64>,
    lower_bound: u64,
    all_candidates_seen: bool,
    should_stop: &mut impl FnMut() -> bool,
) -> RouteSearch {
    if gap > 0 && gap < lower_bound {
        return RouteSearch::Impossible;
    }
    let close = |stop: &mut _| {
        auto_finish(
            gap,
            candidates,
            entry_team,
            lower_bound,
            all_candidates_seen,
            None,
            stop,
        )
    };
    let Some(pt) = approach_pt.filter(|&p| p > 0 && p <= gap / 5) else {
        return close(should_stop);
    };
    let mut by_pt = BTreeMap::new();
    for (id, c) in candidates.iter().enumerate() {
        if c.pt > pt {
            return close(should_stop);
        }
        if id.is_multiple_of(1024) && should_stop() {
            return RouteSearch::Unknown;
        }
        if c.pt > 0 {
            let held = by_pt.entry(c.pt).or_insert(id);
            if Some(c.team) == entry_team {
                *held = id;
            }
        }
    }
    let Some(&high) = by_pt.get(&pt) else {
        return close(should_stop);
    };
    let coins: Vec<_> = by_pt.into_values().rev().collect();
    let mut counts = match strongest_counts(gap, high, &coins, candidates, should_stop) {
        Reachability::Found(counts) => counts,
        Reachability::Unreachable => {
            return if all_candidates_seen {
                RouteSearch::Impossible
            } else {
                RouteSearch::Unknown
            };
        }
        Reachability::Limited => return close(should_stop),
    };
    let mut copies = 0;
    counts.retain(|&(id, n)| {
        if id == high {
            copies += n;
        }
        id != high && n > 0
    });
    let mut prefix = Vec::new();
    let mut remaining = gap;
    for (boost, factor) in [(3, 15), (2, 10), (1, 5)] {
        let plays = copies / factor;
        copies %= factor;
        if plays > 0 {
            prefix.push(RouteLeg {
                candidate: high,
                boost,
                plays,
            });
            remaining -= plays * factor * pt;
        }
    }
    counts.push((high, copies));
    let incoming = if prefix.is_empty() {
        entry_team
    } else {
        Some(candidates[high].team)
    };
    let witness = Plan::from_counts(&counts, candidates, incoming);
    let closing = auto_finish(
        remaining,
        candidates,
        incoming,
        lower_bound,
        all_candidates_seen,
        Some(witness),
        should_stop,
    );
    let RouteSearch::Found {
        legs,
        minimum_finish_changes_proven,
    } = closing
    else {
        return closing;
    };
    prefix.extend(legs);
    RouteSearch::Found {
        legs: prefix,
        minimum_finish_changes_proven,
    }
}

/// For a self-contained roster, its own maximum defines the approach team.
/// Production searches with partial rosters supply the certificate explicitly.
pub(crate) fn plan_route(
    gap: u64,
    candidates: &[RouteCandidate],
    entry_team: Option<usize>,
    finish_only: bool,
    lower_bound: u64,
    all_candidates_seen: bool,
    should_stop: &mut impl FnMut() -> bool,
) -> RouteSearch {
    if finish_only {
        plan_finish(
            gap,
            candidates,
            entry_team,
            lower_bound,
            all_candidates_seen,
            should_stop,
        )
    } else {
        plan_route_with_approach(
            gap,
            candidates,
            entry_team,
            all_candidates_seen
                .then(|| candidates.iter().map(|c| c.pt).max())
                .flatten(),
            lower_bound,
            all_candidates_seen,
            should_stop,
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn roster(entries: &[(u64, usize)]) -> Vec<RouteCandidate> {
        entries
            .iter()
            .map(|&(pt, team)| RouteCandidate { pt, team })
            .collect()
    }

    /// Independent bounded subset oracle. Try all allowed teams, then all
    /// positive sums through the test gap; the least number of distinct teams
    /// used determines the minimum changes once plays of each team are grouped.
    fn oracle(gap: usize, entries: &[RouteCandidate], incoming: Option<usize>) -> Option<usize> {
        if gap == 0 {
            return Some(0);
        }
        let mut teams: Vec<_> = entries.iter().map(|v| v.team).collect();
        teams.sort_unstable();
        teams.dedup();
        let mut optimum = None;
        for mask in 1_usize..(1 << teams.len()) {
            let mut reached = vec![false; gap + 1];
            reached[0] = true;
            for (index, team) in teams.iter().enumerate() {
                if mask & (1 << index) != 0 {
                    for coin in entries.iter().filter(|coin| coin.team == *team) {
                        let pt = coin.pt as usize;
                        for sum in pt..=gap {
                            reached[sum] |= reached[sum - pt];
                        }
                    }
                }
            }
            if reached[gap] {
                let already_present = incoming.is_none()
                    || teams
                        .iter()
                        .enumerate()
                        .any(|(i, t)| Some(*t) == incoming && mask & (1 << i) != 0);
                let changes = mask.count_ones() as usize - usize::from(already_present);
                optimum = Some(optimum.map_or(changes, |prev: usize| prev.min(changes)));
            }
        }
        optimum
    }

    fn inspect(
        legs: &[RouteLeg],
        coins: &[RouteCandidate],
        entry: Option<usize>,
        finish_only: bool,
    ) -> (u64, u64, Option<usize>, usize) {
        let mut sum = 0;
        let mut finish_sum = 0;
        let mut finish = false;
        let mut previous = entry;
        let mut handoff = entry;
        let mut changes = 0;
        for &leg in legs {
            let coin = coins[leg.candidate];
            assert!(leg.plays > 0);
            finish |= leg.boost == 0;
            if finish || finish_only {
                assert_eq!(leg.boost, 0);
            }
            let gain = coin.pt * [1, 5, 10, 15][leg.boost as usize] * leg.plays;
            if finish {
                finish_sum += gain;
                changes += usize::from(previous.is_some_and(|last| last != coin.team));
            } else {
                handoff = Some(coin.team);
            }
            sum += gain;
            previous = Some(coin.team);
        }
        (sum, finish_sum, handoff, changes)
    }

    #[test]
    fn comparison_with_bounded_independent_oracle() {
        let mut state = 4789_u32;
        for _ in 0..36 {
            let mut next = || {
                state = state.wrapping_mul(1664525).wrapping_add(1013904223);
                state
            };
            let coins: Vec<_> = (0..7)
                .map(|_| RouteCandidate {
                    pt: u64::from(next() % 15 + 2),
                    team: (next() % 6) as usize,
                })
                .collect();
            for gap in 1..=45 {
                for incoming in [None, Some(coins[0].team), Some(8)] {
                    for finish_only in [true, false] {
                        let optimum = oracle(gap, &coins, incoming);
                        let route = plan_route(
                            gap as u64,
                            &coins,
                            incoming,
                            finish_only,
                            1,
                            true,
                            &mut || false,
                        );
                        match route {
                            RouteSearch::Found {
                                legs,
                                minimum_finish_changes_proven: proven,
                            } => {
                                assert!(optimum.is_some());
                                let (sum, remaining, handoff, changes) =
                                    inspect(&legs, &coins, incoming, finish_only);
                                assert_eq!(sum, gap as u64);
                                if finish_only {
                                    assert_eq!(Some(changes), optimum);
                                    assert!(proven);
                                }
                                if proven {
                                    assert_eq!(
                                        Some(changes),
                                        oracle(remaining as usize, &coins, handoff)
                                    );
                                }
                            }
                            RouteSearch::Impossible => assert!(optimum.is_none()),
                            RouteSearch::Unknown => panic!("small complete input must settle"),
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn proof_distinguishes_exhaustive_inputs_from_sampled_or_interrupted_ones() {
        let coins = roster(&[(6, 0), (10, 1), (15, 2)]);
        for (gap, complete, result) in [
            (1, false, RouteSearch::Impossible),
            (11, false, RouteSearch::Unknown),
            (11, true, RouteSearch::Impossible),
        ] {
            assert_eq!(
                plan_route(gap, &coins, None, false, 5, complete, &mut || false),
                result
            );
        }
        assert_eq!(
            plan_route(31, &coins, None, true, 5, true, &mut || true),
            RouteSearch::Unknown
        );
        if let RouteSearch::Found {
            legs,
            minimum_finish_changes_proven,
        } = plan_route(31, &coins, None, true, 5, false, &mut || false)
        {
            assert_eq!(inspect(&legs, &coins, None, true).3, 2);
            assert!(!minimum_finish_changes_proven);
        } else {
            panic!("three different teams are required");
        }
    }

    #[test]
    fn boost_compression_and_handoff_use_verified_yields() {
        let coins = roster(&[(689, 0), (337, 1)]);
        let RouteSearch::Found { legs, .. } =
            plan_route(41452, &coins, None, false, 130, true, &mut || false)
        else {
            panic!()
        };
        assert_eq!(inspect(&legs, &coins, None, false).0, 41452);
        assert_eq!(
            legs.iter()
                .map(|l| (coins[l.candidate].pt, l.boost, l.plays))
                .collect::<Vec<_>>(),
            [(689, 3, 3), (337, 0, 31)]
        );
        for (boost, gap) in [(1, 1685), (2, 3370), (3, 5055)] {
            let RouteSearch::Found { legs, .. } = plan_route_with_approach(
                gap,
                &coins[1..],
                None,
                Some(337),
                130,
                false,
                &mut || false,
            ) else {
                panic!()
            };
            assert_eq!(
                legs,
                vec![RouteLeg {
                    candidate: 0,
                    boost,
                    plays: 1
                }]
            );
        }
        let coins = roster(&[(200, 4), (280, 5)]);
        let RouteSearch::Found { legs, .. } =
            plan_route(1600, &coins, Some(4), true, 50, false, &mut || false)
        else {
            panic!()
        };
        assert_eq!(
            legs,
            vec![RouteLeg {
                candidate: 0,
                boost: 0,
                plays: 8
            }]
        );
    }

    #[test]
    fn automatic_planning_compares_unboosted_finishes_at_the_same_handoff() {
        // Three Pt can be boosted once but the remaining single Pt is impossible.
        // Both genuine routes are zero-boost finishes from the four-Pt team.
        let coins = roster(&[(8, 1), (4, 0), (3, 2)]);
        let RouteSearch::Found { legs, .. } =
            plan_route(16, &coins, Some(0), false, 1, true, &mut || false)
        else {
            panic!()
        };
        assert_eq!(
            legs,
            vec![RouteLeg {
                candidate: 1,
                boost: 0,
                plays: 4
            }]
        );
    }

    #[test]
    fn two_play_complement_precedes_a_three_play_pair_with_equal_changes() {
        let coins = roster(&[(791, 0), (205, 1), (550, 2), (651, 3)]);
        assert_eq!(791 + 2 * 205, 1201);
        let RouteSearch::Found { legs, .. } =
            plan_route(1201, &coins, None, true, 1, false, &mut || false)
        else {
            panic!()
        };
        assert_eq!(legs.iter().map(|l| l.plays).sum::<u64>(), 2);
        assert_eq!(inspect(&legs, &coins, None, true).3, 1);
    }

    #[test]
    fn huge_gaps_cost_no_gap_sized_table() {
        let coins = roster(&[(163, 0), (174, 1), (181, 2)]);
        let gap = 9_007_199_254_740_991;
        let RouteSearch::Found { legs, .. } =
            plan_route(gap, &coins, None, false, 50, true, &mut || false)
        else {
            panic!()
        };
        assert_eq!(inspect(&legs, &coins, None, false).0, gap);
        assert!(legs.len() < 10);
        let a = u64::MAX - 1;
        assert_eq!(pair_counts(u64::MAX, a, 1), Some((1, 1)));
    }

    #[test]
    fn only_the_certified_strongest_team_may_spend_fire() {
        let coins = roster(&[(333, 0), (2000, 1), (500, 2), (100, 3)]);
        for (gap, expected) in [
            (72_000, vec![(2_000, 3, 2), (2_000, 1, 1), (2_000, 0, 1)]),
            (8_000, vec![(2_000, 0, 4)]),
            (30_000, vec![(2_000, 3, 1)]),
            (20_000, vec![(2_000, 2, 1)]),
        ] {
            let RouteSearch::Found { legs, .. } =
                plan_route_with_approach(gap, &coins, None, Some(2000), 1, true, &mut || false)
            else {
                panic!()
            };
            assert_eq!(
                legs.iter()
                    .map(|l| (coins[l.candidate].pt, l.boost, l.plays))
                    .collect::<Vec<_>>(),
                expected
            );
        }
        let small = roster(&[(50, 0), (750, 1)]);
        for (pool, certificate) in [
            (&small[..], Some(750)),
            (&small[..1], Some(750)),
            (&small[..1], None),
        ] {
            let RouteSearch::Found { legs, .. } =
                plan_route_with_approach(250, pool, None, certificate, 1, false, &mut || false)
            else {
                panic!()
            };
            assert_eq!(
                legs,
                [RouteLeg {
                    candidate: 0,
                    boost: 0,
                    plays: 5
                }]
            );
        }
    }

    #[test]
    fn use_the_handoff_team_to_shorten_a_one_switch_finish() {
        let coins = roster(&[(155, 0), (563, 1), (828, 2)]);
        let RouteSearch::Found {
            legs,
            minimum_finish_changes_proven,
        } = plan_route(3875, &coins, Some(2), true, 1, true, &mut || false)
        else {
            panic!()
        };
        assert_eq!(
            legs,
            [
                RouteLeg {
                    candidate: 2,
                    boost: 0,
                    plays: 4
                },
                RouteLeg {
                    candidate: 1,
                    boost: 0,
                    plays: 1
                },
            ]
        );
        assert!(minimum_finish_changes_proven);
    }

    #[test]
    fn automatic_single_play_can_switch_while_explicit_finish_minimizes_switches() {
        let coins = roster(&[(50, 0), (250, 1)]);
        for (automatic, expected, proven) in [
            (
                true,
                RouteLeg {
                    candidate: 1,
                    boost: 0,
                    plays: 1,
                },
                false,
            ),
            (
                false,
                RouteLeg {
                    candidate: 0,
                    boost: 0,
                    plays: 5,
                },
                true,
            ),
        ] {
            let RouteSearch::Found {
                legs,
                minimum_finish_changes_proven,
            } = plan_route(250, &coins, Some(0), !automatic, 1, true, &mut || false)
            else {
                panic!()
            };
            assert_eq!(legs, [expected]);
            assert_eq!(minimum_finish_changes_proven, proven);
        }
    }

    #[test]
    fn strongest_repeats_match_an_independent_exhaustive_residual_oracle() {
        for yields in [[5, 9, 16], [7, 8, 19], [9, 13, 24], [12, 18, 27]] {
            let coins: Vec<_> = yields
                .iter()
                .enumerate()
                .map(|(team, &pt)| RouteCandidate { pt, team })
                .collect();
            let mut reachable = [false; 401];
            reachable[0] = true;
            for &pt in &yields {
                for total in pt as usize..reachable.len() {
                    reachable[total] |= reachable[total - pt as usize];
                }
            }
            let highest = yields[2];
            for gap in 1..reachable.len() as u64 {
                let route = plan_route_with_approach(
                    gap,
                    &coins,
                    None,
                    Some(highest),
                    1,
                    true,
                    &mut || false,
                );
                if !reachable[gap as usize] {
                    assert_eq!(route, RouteSearch::Impossible);
                    continue;
                }
                let RouteSearch::Found { legs, .. } = route else {
                    panic!()
                };
                let (mut counts, mut closed) = ([0_u64; 4], false);
                for l in &legs {
                    if l.boost == 0 {
                        closed = true;
                        continue;
                    }
                    assert!(!closed);
                    assert_eq!(coins[l.candidate].pt, highest);
                    counts[l.boost as usize] += l.plays;
                }
                let max = (0..=gap / highest)
                    .rev()
                    .find(|&n| reachable[(gap - n * highest) as usize])
                    .unwrap();
                assert_eq!(
                    (counts[3], counts[2], counts[1]),
                    (max / 15, max % 15 / 10, max % 15 % 10 / 5)
                );
                assert_eq!(inspect(&legs, &coins, None, false).0, gap);
            }
        }
    }
}
