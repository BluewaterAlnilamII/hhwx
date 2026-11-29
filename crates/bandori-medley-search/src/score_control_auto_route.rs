use std::collections::{BTreeMap, BTreeSet};

use super::{
    Counts, MAX_RESIDUES, Reachability, Residues, RouteCandidate, RouteSearch, build_residues, gcd,
    pair_counts, plan_finish, plan_route_with_approach,
};

/// Both yields belong to the same concrete formation and area-item configuration.
#[derive(Clone, Copy, Debug)]
pub(crate) struct AutoRouteCandidate {
    pub manual_pt: u64,
    pub auto_pt: u64,
    pub team: usize,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct AutoRouteLeg {
    pub candidate: usize,
    pub boost: u8,
    pub plays: u64,
    pub auto: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum AutoRouteSearch {
    Found {
        legs: Vec<AutoRouteLeg>,
        minimum_finish_changes_proven: bool,
    },
    Impossible,
    Unknown,
}

// Compare only after the AUTO coverage and paid manual progress are fixed.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, PartialOrd, Ord)]
struct AutoFinishRank {
    changes: usize,
    plays: u64,
}

fn missing(complete: bool) -> AutoRouteSearch {
    if complete {
        AutoRouteSearch::Impossible
    } else {
        AutoRouteSearch::Unknown
    }
}

fn rank(
    legs: &[AutoRouteLeg],
    candidates: &[AutoRouteCandidate],
    mut active: Option<usize>,
) -> AutoFinishRank {
    let mut result = AutoFinishRank::default();
    for leg in legs {
        let team = candidates[leg.candidate].team;
        result.changes += usize::from(active.is_some_and(|last| last != team));
        active = Some(team);
        result.plays += leg.plays;
    }
    result
}

fn from_manual(result: RouteSearch) -> AutoRouteSearch {
    match result {
        RouteSearch::Found {
            legs,
            minimum_finish_changes_proven,
        } => AutoRouteSearch::Found {
            legs: legs
                .into_iter()
                .map(|leg| AutoRouteLeg {
                    candidate: leg.candidate,
                    boost: leg.boost,
                    plays: leg.plays,
                    auto: false,
                })
                .collect(),
            minimum_finish_changes_proven,
        },
        RouteSearch::Impossible => AutoRouteSearch::Impossible,
        RouteSearch::Unknown => AutoRouteSearch::Unknown,
    }
}

/// The q-th layer contains precisely the sums of q real AUTO plays. In the
/// usual game range, store (sum - q * min) / gcd(yields - min) as bits.
/// A huge synthetic range uses sparse layers under the same resource limit.
enum Layer {
    Dense {
        base: u64,
        unit: u64,
        words: Vec<u64>,
    },
    Sparse(BTreeSet<u64>),
}

impl Layer {
    fn contains(&self, value: u64) -> bool {
        match self {
            Self::Sparse(values) => values.contains(&value),
            Self::Dense { base, unit, words } => value
                .checked_sub(*base)
                .filter(|n| n.is_multiple_of(*unit))
                .and_then(|n| usize::try_from(n / unit).ok())
                .is_some_and(|i| {
                    words
                        .get(i / 64)
                        .is_some_and(|word| *word & (1 << (i % 64)) != 0)
                }),
        }
    }

    fn each_descending(&self, upper: u64, mut visit: impl FnMut(u64) -> bool) -> bool {
        match self {
            Self::Sparse(values) => values.range(..=upper).rev().copied().all(visit),
            Self::Dense { base, unit, words } => {
                if upper < *base {
                    return true;
                }
                let last = ((upper - base) / unit).min((words.len() * 64 - 1) as u64) as usize;
                for (w, &word) in words[..=last / 64].iter().enumerate().rev() {
                    let mut bits = if w == last / 64 {
                        word & (u64::MAX >> (63 - last % 64))
                    } else {
                        word
                    };
                    while bits != 0 {
                        let bit = 63 - bits.leading_zeros();
                        let i = w * 64 + bit as usize;
                        if !visit(base + i as u64 * unit) {
                            return false;
                        }
                        bits ^= 1 << bit;
                    }
                }
                true
            }
        }
    }
}

struct AutoSums {
    layers: Vec<Layer>,
    yields: Vec<u64>,
    complete: bool,
}

impl AutoSums {
    fn new(
        gap: u64,
        credits: u8,
        by_pt: &BTreeMap<u64, usize>,
        stop: &mut impl FnMut() -> bool,
    ) -> Self {
        let yields: Vec<_> = by_pt.keys().copied().collect();
        let mut layers = vec![Layer::Dense {
            base: 0,
            unit: 1,
            words: vec![1],
        }];
        let mut complete = true;
        if let (Some(&min), Some(&max)) = (yields.first(), yields.last()) {
            let unit = yields.iter().fold(0, |g, &pt| gcd(g, pt - min)).max(1);
            let limit = u64::from(credits).min(gap / min);
            let width = |q: u64| (max - min).saturating_mul(q).min(gap - min * q) / unit;
            let dense = (1..=limit).all(|q| width(q) < 262_144);
            let mut operations = 0_usize;
            'levels: for q in 1..=limit {
                if stop() {
                    complete = false;
                    break;
                }
                let last = layers.last().unwrap();
                if dense {
                    let Layer::Dense { words: prev, .. } = last else {
                        unreachable!()
                    };
                    let size = width(q) as usize + 1;
                    let mut words = vec![0_u64; size.div_ceil(64)];
                    for &pt in &yields {
                        let shift = (pt - min) / unit;
                        if shift >= size as u64 {
                            break;
                        }
                        let (offset, bits) = (shift as usize / 64, shift as usize % 64);
                        let count = prev.len().min(words.len() - offset);
                        operations += count;
                        if operations >= 16_000_000 || ((operations & 8191) < count && stop()) {
                            complete = false;
                            break 'levels;
                        }
                        for (j, &word) in prev[..count].iter().enumerate() {
                            words[j + offset] |= word << bits;
                            if bits != 0 && j + offset + 1 < words.len() {
                                words[j + offset + 1] |= word >> (64 - bits);
                            }
                        }
                    }
                    if !size.is_multiple_of(64) {
                        *words.last_mut().unwrap() &= (1 << (size % 64)) - 1;
                    }
                    layers.push(Layer::Dense {
                        base: q * min,
                        unit,
                        words,
                    });
                } else {
                    let mut values = BTreeSet::new();
                    let finished = last.each_descending(gap - min, |sum| {
                        for &pt in &yields {
                            if pt > gap - sum {
                                break;
                            }
                            operations += 1;
                            if values.len() >= 65_536
                                || operations >= 1_000_000
                                || (operations.is_multiple_of(1024) && stop())
                            {
                                return false;
                            }
                            values.insert(sum + pt);
                        }
                        true
                    });
                    if !finished {
                        complete = false;
                        break;
                    }
                    layers.push(Layer::Sparse(values));
                }
            }
        }
        Self {
            layers,
            yields,
            complete,
        }
    }

    fn contains(&self, q: usize, value: u64) -> bool {
        self.layers.get(q).is_some_and(|row| row.contains(value))
    }

    fn path(
        &self,
        mut q: usize,
        mut sum: u64,
        by_pt: &BTreeMap<u64, usize>,
        prefer: Option<u64>,
    ) -> Counts {
        let mut counts = Vec::new();
        while q > 0 {
            let legal = |pt: u64| pt <= sum && self.contains(q - 1, sum - pt);
            let pt = prefer
                .filter(|&pt| legal(pt))
                .or_else(|| self.yields.iter().rev().copied().find(|&pt| legal(pt)))
                .unwrap();
            let mut n = 0;
            while q > 0 && pt <= sum && self.contains(q - 1, sum - pt) {
                q -= 1;
                sum -= pt;
                n += 1;
            }
            counts.push((by_pt[&pt], n));
        }
        counts
    }
}

/// A manual team may be played any number of times. An residue table modulo
/// the largest manual yield gives its maximum possible repetition count and
/// a concrete remainder path in O(1) per candidate AUTO sum.
enum ManualIndex {
    Empty,
    Single,
    Pair(usize),
    Residues(Residues, Vec<u32>),
    Limited,
}

struct ManualBank {
    rows: Vec<RouteCandidate>,
    anchor: usize,
    index: ManualIndex,
}

impl ManualBank {
    fn new(
        gap: u64,
        candidates: &[AutoRouteCandidate],
        entry: Option<usize>,
        stop: &mut impl FnMut() -> bool,
    ) -> Self {
        let rows: Vec<_> = candidates
            .iter()
            .map(|c| RouteCandidate {
                pt: c.manual_pt,
                team: c.team,
            })
            .collect();
        let mut by_pt = BTreeMap::new();
        for (i, c) in rows
            .iter()
            .enumerate()
            .filter(|(_, c)| c.pt > 0 && c.pt <= gap)
        {
            let held = by_pt.entry(c.pt).or_insert(i);
            if Some(c.team) == entry {
                *held = i;
            }
        }
        let ids: Vec<_> = by_pt.into_values().rev().collect();
        let anchor = ids.first().copied().unwrap_or_default();
        let index = match ids.as_slice() {
            [] => ManualIndex::Empty,
            [_] => ManualIndex::Single,
            [_, b] => ManualIndex::Pair(*b),
            _ => {
                let unit = ids.iter().fold(0, |g, &i| gcd(g, rows[i].pt));
                let table = (rows[anchor].pt / unit <= MAX_RESIDUES)
                    .then(|| build_residues(gap, &ids, &rows, unit, anchor, false, stop))
                    .flatten();
                if let Some(table) = table {
                    let mut order: Vec<_> = (0..table.distance.len())
                        .filter(|&i| table.previous[i].is_some())
                        .collect();
                    order.sort_unstable_by_key(|&i| table.distance[i]);
                    let mut length = vec![0; table.distance.len()];
                    for i in order {
                        length[i] = length[table.previous[i].unwrap().0] + 1;
                    }
                    ManualIndex::Residues(table, length)
                } else {
                    ManualIndex::Limited
                }
            }
        };
        Self {
            rows,
            anchor,
            index,
        }
    }

    /// (maximum anchor copies, number of manual plays in that witness).
    fn sample(&self, value: u64) -> Option<(u64, u64)> {
        if value == 0 {
            return Some((0, 0));
        }
        if matches!(self.index, ManualIndex::Empty) {
            return None;
        }
        let a = self.rows[self.anchor].pt;
        if value.is_multiple_of(a) {
            return Some((value / a, value / a));
        }
        match &self.index {
            ManualIndex::Pair(b) => {
                pair_counts(value, a, self.rows[*b].pt).map(|(x, y)| (x, x + y))
            }
            ManualIndex::Residues(table, length) => {
                if !value.is_multiple_of(table.unit) {
                    return None;
                }
                let norm = value / table.unit;
                let base = table.distance.len() as u64;
                let id = (norm % base) as usize;
                if id != 0 && table.previous[id].is_none() {
                    return None;
                }
                let x = norm.checked_sub(table.distance[id])? / base;
                Some((x, x + u64::from(length[id])))
            }
            _ => None,
        }
    }

    fn path(&self, value: u64) -> Counts {
        if value == 0 {
            return vec![];
        }
        let (x, n) = self.sample(value).unwrap();
        if x == n {
            return vec![(self.anchor, x)];
        }
        match &self.index {
            ManualIndex::Pair(b) => vec![(self.anchor, x), (*b, n - x)],
            ManualIndex::Residues(table, _) => {
                let Reachability::Found(counts) = table.path(value) else {
                    unreachable!()
                };
                counts
            }
            _ => unreachable!(),
        }
    }
}

/// Any equally productive certified team may be chosen before the first paid
/// play. Once chosen, that exact formation plays the entire boosted prefix.
struct Start {
    entry: Option<usize>,
    high: BTreeMap<usize, usize>,
}

impl Start {
    fn favors(&self, team: usize) -> bool {
        if self.high.is_empty() {
            self.entry == Some(team)
        } else {
            self.high.contains_key(&team)
        }
    }

    fn active(&self, first: Option<usize>) -> Option<usize> {
        if self.high.is_empty() {
            return self.entry;
        }
        first
            .filter(|team| self.high.contains_key(team))
            .or_else(|| self.entry.filter(|team| self.high.contains_key(team)))
            .or_else(|| self.high.keys().next().copied())
    }

    fn rank(&self, legs: &[AutoRouteLeg], c: &[AutoRouteCandidate]) -> AutoFinishRank {
        rank(
            legs,
            c,
            self.active(legs.first().map(|leg| c[leg.candidate].team)),
        )
    }
}

fn by_auto_pt(gap: u64, candidates: &[AutoRouteCandidate], start: &Start) -> BTreeMap<u64, usize> {
    let mut by_pt = BTreeMap::new();
    for (i, c) in candidates
        .iter()
        .enumerate()
        .filter(|(_, c)| c.auto_pt > 0 && c.auto_pt <= gap)
    {
        let held = by_pt.entry(c.auto_pt).or_insert(i);
        if start.favors(c.team) {
            *held = i;
        }
    }
    by_pt
}

struct Finish {
    legs: Vec<AutoRouteLeg>,
    rank: AutoFinishRank,
    proven: bool,
}

impl Finish {
    fn new(legs: Vec<AutoRouteLeg>, c: &[AutoRouteCandidate], start: &Start) -> Self {
        let rank = start.rank(&legs, c);
        Self {
            legs,
            rank,
            proven: rank.changes == 0,
        }
    }
}

fn offer_finish(best: &mut Option<Finish>, next: Finish) {
    if best.as_ref().is_none_or(|old| {
        old.rank
            .cmp(&next.rank)
            .then_with(|| next.proven.cmp(&old.proven))
            .is_gt()
    }) {
        *best = Some(next);
    }
}

/// All manual plays precede the guaranteed AUTO suffix. Place a common
/// formation at the join where this saves a switch without adding one at entry.
fn tail(manual: Counts, autos: Counts, c: &[AutoRouteCandidate], start: &Start) -> Finish {
    let groups = |counts: Counts| {
        let mut result = BTreeMap::<usize, u64>::new();
        for (id, n) in counts {
            if n > 0 {
                *result.entry(id).or_default() += n;
            }
        }
        result.into_iter().collect::<Vec<_>>()
    };
    let mut manual = groups(manual);
    let mut autos = groups(autos);
    if !manual.is_empty() {
        let manual_position: BTreeMap<_, _> = manual
            .iter()
            .enumerate()
            .map(|(j, &(id, _))| (c[id].manual_pt, j))
            .collect();
        let auto_position: BTreeMap<_, _> = autos
            .iter()
            .enumerate()
            .map(|(j, &(id, _))| (c[id].auto_pt, j))
            .collect();
        // Two distinct possible starting denominations suffice: at most one
        // can be reserved as the manual block's last denomination.
        let mut starts = Vec::new();
        for (id, formation) in c.iter().enumerate() {
            if start.favors(formation.team)
                && let Some(&j) = manual_position.get(&formation.manual_pt)
                && starts.first().is_none_or(|&(first, _)| first != j)
            {
                starts.push((j, id));
                if starts.len() == 2 {
                    break;
                }
            }
        }
        let mut first = starts.first().copied();
        let mut bridge = None;
        let has_entry = start.entry.is_some() || !start.high.is_empty();
        let mut cost = usize::from(has_entry && first.is_none()) + usize::from(!autos.is_empty());
        if !autos.is_empty() {
            for (id, formation) in c.iter().enumerate() {
                let (Some(&m), Some(&a)) = (
                    manual_position.get(&formation.manual_pt),
                    auto_position.get(&formation.auto_pt),
                ) else {
                    continue;
                };
                let opener = if manual.len() == 1 {
                    start.favors(formation.team).then_some((m, id))
                } else {
                    starts.iter().copied().find(|&(j, _)| j != m)
                };
                let changes = usize::from(has_entry && opener.is_none());
                if changes < cost {
                    cost = changes;
                    first = opener;
                    bridge = Some((m, a, id));
                    if cost == 0 {
                        break;
                    }
                }
            }
        }
        if let Some((j, id)) = first {
            manual[j].0 = id;
        }
        if let Some((m, a, id)) = bridge {
            manual[m].0 = id;
            autos[a].0 = id;
        }
        manual.sort_by_key(|&(id, _)| {
            (
                bridge.is_some_and(|(_, _, last)| last == id),
                first.is_none_or(|(_, head)| head != id),
            )
        });
    }
    let last = manual.last().map(|&(i, _)| c[i].team);
    autos.sort_by_key(|&(i, _)| {
        (
            last.is_some_and(|team| c[i].team != team),
            !start.favors(c[i].team),
            i,
        )
    });
    let mut legs = Vec::with_capacity(manual.len() + autos.len());
    for (counts, auto) in [(manual, false), (autos, true)] {
        legs.extend(counts.into_iter().map(|(candidate, plays)| AutoRouteLeg {
            candidate,
            plays,
            auto,
            boost: 0,
        }));
    }
    Finish::new(legs, c, start)
}

struct Closing<'a> {
    c: &'a [AutoRouteCandidate],
    start: &'a Start,
    sums: &'a AutoSums,
    complete: bool,
}

fn all_auto_finish(
    gap: u64,
    credits: u8,
    by_pt: &BTreeMap<u64, usize>,
    context: &Closing<'_>,
    stop: &mut impl FnMut() -> bool,
) -> Option<Finish> {
    let &Closing {
        c,
        start,
        sums,
        complete,
        ..
    } = context;
    let max_q = usize::from(credits);
    let mut best = None;
    // A fixed formation has exactly one AUTO yield. A single formation or
    // a remaining one-play hit needs no subset table, even on cancellation.
    for (&pt, &id) in by_pt.iter().rev() {
        if gap.is_multiple_of(pt) && gap / pt <= u64::from(credits) {
            let route = tail(vec![], vec![(id, gap / pt)], c, start);
            offer_finish(&mut best, route);
        }
    }
    if best.as_ref().is_some_and(|p| p.rank.changes == 0) {
        return best;
    }
    let possible: Vec<_> = (1..=max_q).filter(|&q| sums.contains(q, gap)).collect();
    if possible.is_empty() {
        return best;
    }
    for &q in &possible {
        let preferred = by_pt
            .iter()
            .rev()
            .find(|&(_, &i)| start.favors(c[i].team))
            .map(|(&pt, _)| pt);
        offer_finish(
            &mut best,
            tail(vec![], sums.path(q, gap, by_pt, preferred), c, start),
        );
    }
    // Search two denominations by lookup, including two teams whose counts
    // are both >1. This excludes every one-switch solution, even with entry.
    let mut work = 0_usize;
    for (&a, &id) in by_pt {
        for &q in &possible {
            if best
                .as_ref()
                .is_some_and(|p| p.rank.changes <= 1 && p.rank.plays <= q as u64)
            {
                continue;
            }
            for n in 1..q {
                work += 1;
                if work.is_multiple_of(256) && stop() {
                    return best;
                }
                if a > gap / n as u64 {
                    break;
                }
                let rest = gap - a * n as u64;
                let m = (q - n) as u64;
                if rest.is_multiple_of(m)
                    && let Some(&j) = by_pt.get(&(rest / m))
                    && id != j
                {
                    offer_finish(
                        &mut best,
                        tail(vec![], vec![(id, n as u64), (j, m)], c, start),
                    );
                }
            }
        }
    }
    if let Some(p) = &mut best {
        // With complete inputs, every zero/one-switch solution was examined.
        p.proven |= complete && sums.complete && p.rank.changes <= 2;
    }
    if best.as_ref().is_some_and(|p| p.rank.changes <= 2) {
        return best;
    }

    // Enumerate denominations in decreasing order to remove permutations;
    // stop with the best real witness if the quality budget is exhausted.
    let coins: Vec<_> = by_pt.iter().rev().map(|(&a, &id)| (a, id)).collect();
    struct Improve<'a> {
        coins: &'a [(u64, usize)],
        c: &'a [AutoRouteCandidate],
        start: &'a Start,
        sums: &'a AutoSums,
        work: usize,
        best: &'a mut Option<Finish>,
    }
    impl Improve<'_> {
        fn search(
            &mut self,
            gap: u64,
            q: usize,
            first: usize,
            counts: &mut Counts,
            stop: &mut impl FnMut() -> bool,
        ) -> bool {
            if q == 0 {
                if gap == 0 {
                    offer_finish(self.best, tail(vec![], counts.clone(), self.c, self.start));
                }
                return true;
            }
            if counts.len() > self.best.as_ref().unwrap().rank.changes
                || !self.sums.contains(q, gap)
            {
                return true;
            }
            for i in first..self.coins.len() {
                self.work += 1;
                if self.work > 65_536 || (self.work.is_multiple_of(256) && stop()) {
                    return false;
                }
                let (pt, id) = self.coins[i];
                if pt < gap.div_ceil(q as u64) {
                    break;
                }
                let limit = (q as u64).min(gap / pt);
                for n in (1..=limit).rev() {
                    if !self.sums.contains(q - n as usize, gap - n * pt) {
                        continue;
                    }
                    counts.push((id, n));
                    let done = self.search(gap - n * pt, q - n as usize, i + 1, counts, stop);
                    counts.pop();
                    if !done {
                        return false;
                    }
                }
            }
            true
        }
    }
    let mut improve = Improve {
        coins: &coins,
        c,
        start,
        sums,
        work: 0,
        best: &mut best,
    };
    let done = possible
        .into_iter()
        .all(|q| improve.search(gap, q, 0, &mut vec![], stop));
    if let Some(p) = &mut best {
        p.proven |= complete && sums.complete && done;
    }
    best
}

fn paid_legs(units: u64, id: usize, auto: bool) -> Vec<AutoRouteLeg> {
    [
        (3, units / 3),
        (2, u64::from(units % 3 == 2)),
        (1, u64::from(units % 3 == 1)),
    ]
    .into_iter()
    .filter(|(_, plays)| *plays > 0)
    .map(|(boost, plays)| AutoRouteLeg {
        candidate: id,
        boost,
        plays,
        auto,
    })
    .collect()
}

/// Each backward layer covers exactly q zero-Boost AUTO plays. Add the
/// certified AUTO team's paid plays, then query the manual remainder index.
#[allow(clippy::too_many_arguments)]
pub(crate) fn plan_auto_route(
    gap: u64,
    c: &[AutoRouteCandidate],
    entry: Option<usize>,
    manual_peak: Option<u64>,
    auto_peak: Option<u64>,
    credits: u8,
    allow_approach: bool,
    allow_auto_boost: bool,
    lower: u64,
    complete: bool,
    stop: &mut impl FnMut() -> bool,
) -> AutoRouteSearch {
    if gap < lower {
        return AutoRouteSearch::Impossible;
    }
    let initial = Start {
        entry,
        high: BTreeMap::new(),
    };
    let by_pt = by_auto_pt(gap, c, &initial);
    let sums = AutoSums::new(gap, credits, &by_pt, stop);
    let bank = ManualBank::new(gap, c, entry, stop);
    let auto_peak = auto_peak.filter(|&p| allow_auto_boost && p > 0 && p <= gap / 5);
    let manual_peak = manual_peak.filter(|&p| allow_approach && p > 0 && p <= gap / 5);
    let can_compress =
        manual_peak.is_some_and(|p| bank.rows.get(bank.anchor).is_some_and(|c| c.pt == p));
    // A unit is one 1-Boost reward. Three units fit in a single 3-Boost play.
    // Rank by continuous AUTO Pt, then its zero-Boost ending, then paid manual progress.
    let mut choice = None;
    let mut finished = sums.complete && !matches!(bank.index, ManualIndex::Limited);
    let mut work = 0usize;
    'scan: for (q, layer) in sums.layers.iter().enumerate() {
        let remaining_plays = u64::from(credits) - q as u64;
        let max_units = auto_peak.map_or(0, |p| (gap / (5 * p)).min(3 * remaining_plays));
        for units in (0..=max_units).rev() {
            let paid = units * 5 * auto_peak.unwrap_or(0);
            if choice.is_some_and(|(best, _, _)| {
                paid + (by_pt
                    .last_key_value()
                    .map_or(0, |(&p, _)| p)
                    .saturating_mul(q as u64))
                .min(gap - paid)
                    < best
            }) {
                continue;
            }
            // For a fixed number of free plays and paid units, smaller free sums
            // always cover fewer AUTO Pt. Only the first reachable remainder can win.
            let mut interrupted = false;
            layer.each_descending(gap - paid, |free| {
                work += 1;
                if work.is_multiple_of(4096) && stop() {
                    interrupted = true;
                    return false;
                }
                let coverage = paid + free;
                if choice.is_some_and(|(best, zero, _)| (coverage, free) <= (best, zero)) {
                    return false;
                }
                if let Some((copies, _)) = bank.sample(gap - coverage) {
                    let blocks = if can_compress { copies / 5 } else { 0 };
                    choice = Some((coverage, free, blocks));
                    return false;
                }
                true
            });
            if interrupted {
                finished = false;
                break 'scan;
            }
            if choice.is_some_and(|(_, free, _)| free == gap) {
                break 'scan;
            }
        }
    }
    let Some((coverage, free, blocks)) = choice else {
        if !finished && !stop() {
            let fallback =
                plan_route_with_approach(gap, &bank.rows, entry, manual_peak, lower, false, stop);
            if matches!(fallback, RouteSearch::Found { .. }) {
                return from_manual(fallback);
            }
        }
        return missing(complete && finished);
    };
    let paid_auto = coverage - free;
    let auto_units = auto_peak.map_or(0, |p| paid_auto / (5 * p));
    let free_budget = credits - auto_units.div_ceil(3) as u8;
    let manual_remainder = gap - coverage - blocks * 5 * manual_peak.unwrap_or(0);
    let mut start = Start {
        entry,
        high: BTreeMap::new(),
    };
    if blocks > 0 {
        for (i, r) in c
            .iter()
            .enumerate()
            .filter(|(_, r)| Some(r.manual_pt) == manual_peak)
        {
            start.high.insert(r.team, i);
        }
    }
    let assemble = |manual_counts: Counts, stop: &mut _| {
        let mut manual = tail(manual_counts.clone(), vec![], c, &start).legs;
        let active = manual
            .last()
            .map(|l| c[l.candidate].team)
            .or_else(|| start.active(None));
        let mut auto_start = Start {
            entry: active,
            high: BTreeMap::new(),
        };
        if auto_units > 0 {
            for (i, r) in c
                .iter()
                .enumerate()
                .filter(|(_, r)| Some(r.auto_pt) == auto_peak)
            {
                auto_start.high.insert(r.team, i);
            }
        }
        let by_pt = by_auto_pt(free, c, &auto_start);
        let context = Closing {
            c,
            start: &auto_start,
            sums: &sums,
            complete,
        };
        let free_finish = if free == 0 {
            Finish::new(vec![], c, &auto_start)
        } else {
            all_auto_finish(free, free_budget, &by_pt, &context, stop)
                .expect("attainable AUTO layer")
        };
        let mut auto_free = free_finish.legs;
        if auto_units == 0 {
            let counts = auto_free.iter().map(|l| (l.candidate, l.plays)).collect();
            let joined = tail(manual_counts, counts, c, &start).legs;
            let split = joined.partition_point(|l| !l.auto);
            manual = joined[..split].to_vec();
            auto_free = joined[split..].to_vec();
        }
        let mut suffix = Vec::new();
        if auto_units > 0 {
            let id = auto_start
                .active(auto_free.first().map(|l| c[l.candidate].team))
                .unwrap();
            suffix = paid_legs(auto_units, auto_start.high[&id], true);
        }
        suffix.extend(auto_free);
        manual.extend(suffix);
        let mut legs = Vec::new();
        if blocks > 0 {
            let id = start
                .active(manual.first().map(|l| c[l.candidate].team))
                .unwrap();
            legs = paid_legs(blocks, start.high[&id], false);
        }
        legs.extend(manual);
        (legs, free_finish.proven)
    };
    let (mut legs, free_proven) = assemble(bank.path(manual_remainder), stop);
    if manual_remainder > 0
        && rank(&legs, c, entry).changes > 0
        && !stop()
        && let RouteSearch::Found {
            legs: alternative, ..
        } = plan_finish(
            manual_remainder,
            &bank.rows,
            start.active(None),
            lower,
            complete,
            stop,
        )
    {
        let (candidate, _) = assemble(
            alternative
                .into_iter()
                .map(|s| (s.candidate, s.plays))
                .collect(),
            stop,
        );
        if rank(&candidate, c, entry) < rank(&legs, c, entry) {
            legs = candidate;
        }
    }
    let changes = rank(&legs, c, entry).changes;
    let proven = changes == 0 || (coverage == gap && paid_auto == 0 && free_proven);
    AutoRouteSearch::Found {
        legs,
        minimum_finish_changes_proven: proven,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn roster(points: &[(u64, u64)]) -> Vec<AutoRouteCandidate> {
        points
            .iter()
            .enumerate()
            .map(|(team, &(manual_pt, auto_pt))| AutoRouteCandidate {
                manual_pt,
                auto_pt,
                team,
            })
            .collect()
    }

    fn solve(
        gap: u64,
        c: &[AutoRouteCandidate],
        entry: Option<usize>,
        quota: u8,
        finish: bool,
    ) -> AutoRouteSearch {
        plan_auto_route(
            gap,
            c,
            entry,
            c.iter().map(|r| r.manual_pt).max(),
            c.iter().map(|r| r.auto_pt).max(),
            quota,
            !finish,
            !finish,
            0,
            true,
            &mut || false,
        )
    }

    fn legs(result: AutoRouteSearch) -> Vec<AutoRouteLeg> {
        let AutoRouteSearch::Found { legs, .. } = result else {
            panic!("expected a route, got {result:?}");
        };
        legs
    }

    #[test]
    fn paid_auto_earns_its_own_peak_and_competes_by_suffix_coverage() {
        let c = roster(&[(9, 8), (8, 4)]);
        let r = legs(solve(136, &c, None, 3, false));
        assert!(r.iter().all(|leg| leg.auto));
        assert_eq!((r[0].candidate, r[0].boost), (0, 3));
        assert_eq!(r.last().unwrap().boost, 0);
    }

    #[test]
    fn full_auto_wins_a_switch_and_modes_share_one_team() {
        let c = roster(&[(120, 91), (120, 180)]);
        assert_eq!(
            legs(solve(360, &c, Some(0), 2, true)),
            [AutoRouteLeg {
                candidate: 1,
                boost: 0,
                plays: 2,
                auto: true
            }]
        );
        let c = roster(&[(200, 60), (300, 100)]);
        let r = legs(solve(260, &c, Some(0), 2, true));
        assert_eq!(
            r,
            [
                AutoRouteLeg {
                    candidate: 0,
                    boost: 0,
                    plays: 1,
                    auto: false
                },
                AutoRouteLeg {
                    candidate: 0,
                    boost: 0,
                    plays: 1,
                    auto: true
                },
            ]
        );
        let r = legs(solve(300, &c, None, 2, true));
        assert_eq!(
            r.iter()
                .map(|l| (l.candidate, l.auto, l.plays))
                .collect::<Vec<_>>(),
            [(0, false, 1), (1, true, 1)]
        );
    }

    #[test]
    fn a_third_formation_with_both_yields_avoids_a_manual_to_auto_switch() {
        let c = roster(&[(15, 3), (17, 9), (15, 9)]);
        let route = legs(solve(24, &c, None, 1, true));
        assert_eq!(route.len(), 2);
        assert_eq!((route[0].candidate, route[1].candidate), (2, 2));
        assert!(!route[0].auto && route[1].auto);
    }

    #[test]
    fn checked_all_auto_switch_minimum_matches_enumerated_team_sequences() {
        fn visit(
            gap: u64,
            left: u8,
            active: Option<usize>,
            changes: usize,
            plays: u64,
            c: &[AutoRouteCandidate],
            best: &mut Option<(usize, u64)>,
        ) {
            if gap == 0 {
                if best.is_none_or(|old| (changes, plays) < old) {
                    *best = Some((changes, plays));
                }
            } else if left > 0 {
                for r in c.iter().filter(|c| c.auto_pt > 0 && c.auto_pt <= gap) {
                    visit(
                        gap - r.auto_pt,
                        left - 1,
                        Some(r.team),
                        changes + usize::from(active.is_some_and(|team| team != r.team)),
                        plays + 1,
                        c,
                        best,
                    );
                }
            }
        }
        for (c, targets) in [
            (
                roster(&[(12, 3), (15, 7), (13, 13), (14, 10)]),
                (1..=55).collect::<Vec<_>>(),
            ),
            (roster(&[(5, 100), (5, 101), (5, 104), (5, 116)]), vec![421]),
        ] {
            for entry in [None, Some(0), Some(usize::MAX)] {
                for &gap in &targets {
                    let mut optimal = None;
                    visit(gap, 4, entry, 0, 0, &c, &mut optimal);
                    if let Some((changes, plays)) = optimal {
                        let AutoRouteSearch::Found {
                            legs,
                            minimum_finish_changes_proven,
                        } = solve(gap, &c, entry, 4, true)
                        else {
                            panic!("omitted a full AUTO route");
                        };
                        assert!(legs.iter().all(|leg| leg.auto));
                        let result = rank(&legs, &c, entry);
                        assert_eq!(
                            (result.changes, result.plays),
                            (changes, plays),
                            "{gap} {entry:?}: {legs:?}"
                        );
                        assert!(minimum_finish_changes_proven, "{gap} {entry:?}: {legs:?}");
                    }
                }
            }
        }
    }

    #[test]
    fn automatic_peak_spends_one_credit_per_play_and_needs_a_certificate() {
        let c = roster(&[(4, 7)]);
        assert_eq!(
            legs(solve(105, &c, None, 1, false)),
            [AutoRouteLeg {
                candidate: 0,
                boost: 3,
                plays: 1,
                auto: true
            }]
        );
        assert_eq!(solve(105, &c, None, 1, true), AutoRouteSearch::Impossible);
        assert_eq!(
            plan_auto_route(
                105,
                &c,
                None,
                None,
                None,
                1,
                true,
                true,
                0,
                false,
                &mut || false
            ),
            AutoRouteSearch::Unknown
        );
        assert_eq!(
            plan_auto_route(
                13,
                &c,
                None,
                Some(4),
                Some(7),
                1,
                false,
                false,
                0,
                false,
                &mut || false
            ),
            AutoRouteSearch::Unknown
        );
        assert_eq!(
            plan_auto_route(
                13,
                &c,
                None,
                Some(4),
                Some(7),
                1,
                false,
                false,
                0,
                false,
                &mut || true
            ),
            AutoRouteSearch::Unknown
        );
    }

    #[test]
    fn same_coverage_prefers_keeping_the_active_team_in_both_modes() {
        let c = roster(&[(210, 100), (500, 400)]);
        assert_eq!(
            plan_auto_route(
                119,
                &c,
                None,
                None,
                None,
                2,
                false,
                false,
                100,
                true,
                &mut || false
            ),
            AutoRouteSearch::Impossible
        );
        assert_eq!(
            legs(solve(400, &c, Some(0), 4, true)),
            [AutoRouteLeg {
                candidate: 0,
                boost: 0,
                plays: 4,
                auto: true
            },]
        );
        assert_eq!(
            legs(solve(400, &c, Some(0), 4, false)),
            [AutoRouteLeg {
                candidate: 0,
                boost: 0,
                plays: 4,
                auto: true
            },]
        );
    }

    #[test]
    fn real_play_count_bounds_large_automatic_only_points() {
        let huge = 9_007_199_254_740_991;
        let c = roster(&[(0, huge), (0, huge - 2), (0, huge - 9)]);
        assert_eq!(
            legs(solve(huge - 2, &c, None, 10, true)),
            [AutoRouteLeg {
                candidate: 1,
                boost: 0,
                plays: 1,
                auto: true
            }]
        );
        let c = roster(&[(0, 17)]);
        assert_eq!(solve(187, &c, None, 10, true), AutoRouteSearch::Impossible);
        assert_eq!(
            legs(solve(165, &roster(&[(0, 11)]), None, 1, false)),
            [AutoRouteLeg {
                candidate: 0,
                boost: 3,
                plays: 1,
                auto: true
            }]
        );
    }

    /// Forward DP over individual plays, independent of backward AUTO layers and
    /// manual residue arithmetic. Compare the first two priorities for all switches.
    #[test]
    fn all_switch_combinations_match_forward_enumeration() {
        const END: usize = 140;
        for points in [
            &[(3, 2), (7, 4), (7, 5)][..],
            &[(4, 8), (6, 3), (5, 7)],
            &[(4, 8), (8, 7), (6, 8)],
            &[(0, 5), (7, 0), (0, 9)],
            &[(12, 9), (21, 6), (8, 13)],
        ] {
            let c = roster(points);
            let mh = c.iter().map(|r| r.manual_pt as usize).max().unwrap();
            let ah = c.iter().map(|r| r.auto_pt as usize).max().unwrap();
            for approach in [false, true] {
                for paid_auto in [false, true] {
                    let mut manual = [None; END + 1];
                    manual[0] = Some(0);
                    for d in 1..=END {
                        for m in c
                            .iter()
                            .map(|r| r.manual_pt as usize)
                            .filter(|&m| m > 0 && m <= d)
                        {
                            manual[d] = manual[d].max(manual[d - m]);
                        }
                        if approach {
                            for b in 1..=3 {
                                let p = mh * 5 * b;
                                if p <= d {
                                    manual[d] = manual[d].max(manual[d - p].map(|x| x + p));
                                }
                            }
                        }
                    }
                    let mut layers = vec![vec![None; END + 1]; 4];
                    for (d, m) in manual.iter().enumerate() {
                        layers[0][d] = m.map(|v| (0, 0, v));
                    }
                    for q in 1..layers.len() {
                        for d in 1..=END {
                            for r in &c {
                                let a = r.auto_pt as usize;
                                if a == 0 {
                                    continue;
                                }
                                for b in [0, 1, 2, 3] {
                                    if b > 0 && (!paid_auto || a != ah) {
                                        continue;
                                    }
                                    let pt = a * if b == 0 { 1 } else { 5 * b };
                                    if pt <= d
                                        && let Some((t, z, m)) = layers[q - 1][d - pt]
                                    {
                                        layers[q][d] = layers[q][d].max(Some((
                                            t + pt,
                                            z + if b == 0 { pt } else { 0 },
                                            m,
                                        )));
                                    }
                                }
                            }
                        }
                        for d in 1..=END {
                            let expected = layers[..=q].iter().filter_map(|layer| layer[d]).max();
                            let result = plan_auto_route(
                                d as u64,
                                &c,
                                Some(0),
                                Some(mh as u64),
                                Some(ah as u64),
                                q as u8,
                                approach,
                                paid_auto,
                                0,
                                true,
                                &mut || false,
                            );
                            let Some(expected) = expected else {
                                assert_eq!(result, AutoRouteSearch::Impossible);
                                continue;
                            };
                            let legs = legs(result);
                            let mut actual = (0, 0, 0);
                            let (mut total, mut used, mut started, mut free_started) =
                                (0, 0, false, false);
                            for l in legs {
                                let row = c[l.candidate];
                                let pt = if l.auto { row.auto_pt } else { row.manual_pt };
                                let earned = pt as usize
                                    * l.plays as usize
                                    * if l.boost == 0 {
                                        1
                                    } else {
                                        5 * l.boost as usize
                                    };
                                total += earned;
                                if l.auto {
                                    started = true;
                                    used += l.plays;
                                    actual.0 += earned;
                                    if l.boost == 0 {
                                        actual.1 += earned;
                                        free_started = true;
                                    } else {
                                        assert!(paid_auto && !free_started);
                                        assert_eq!(pt as usize, ah);
                                    }
                                } else {
                                    assert!(!started);
                                    if l.boost > 0 {
                                        assert!(approach);
                                        assert_eq!(pt as usize, mh);
                                        actual.2 += earned;
                                    }
                                }
                            }
                            assert_eq!(total, d);
                            assert!(used <= q as u64);
                            assert_eq!(
                                actual, expected,
                                "{points:?} D={d} q={q} switches=({approach},{paid_auto})"
                            );
                        }
                    }
                }
            }
        }
    }
}
