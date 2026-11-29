use bandori_medley_model::{
    ExactProbabilityV1, MedleySongV1, ResolvedScoreSkillV1, SkillBehaviorV1,
};

const PERFECT_RATE: f64 = 1.1;
const GREAT_RATE: f64 = 0.8;

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum ExactScoreFailure {
    InvalidSong,
    ArithmeticNonFinite,
    ArithmeticOverflow,
}

#[derive(Clone)]
struct ComboGroup {
    start: usize,
    end: usize,
    rate: f64,
    fever: f64,
}

/// Chart-only work is shared by every candidate and area configuration in a run.
pub(crate) struct PreparedSong<'input> {
    song: &'input MedleySongV1,
    combo_groups: Vec<ComboGroup>,
    medley_windows: bool,
    coefficient: f64,
    trigger_times: [f64; 6],
    window_starts: [usize; 6],
    perfect_rate: f64,
    judgment_multiplier: f64,
}

struct PreparedSkill {
    ends: [usize; 6],
    // Only the note-count-dependent prefix varies. Rate-up is constant from
    // covered note 100; continued PERFECT may vary for the entire window.
    varying_multipliers: Vec<f64>,
    constant_multiplier: f64,
}

pub(crate) struct PreparedSongScoreRange {
    pub(crate) minimum_score: i128,
    pub(crate) average_score: f64,
    pub(crate) maximum_score: i128,
    pub(crate) best_order: [usize; 5],
    pub(crate) maximum_score_order_count: u16,
    #[cfg(test)]
    pub(crate) order_scores: Vec<i128>,
}

pub(crate) fn visit_skill_orders(
    depth: usize,
    order: &mut [usize; 5],
    used: &mut [bool; 5],
    visitor: &mut impl FnMut([usize; 5]),
) {
    if depth == order.len() {
        visitor(*order);
        return;
    }
    for member in 0..5 {
        if used[member] {
            continue;
        }
        used[member] = true;
        order[depth] = member;
        visit_skill_orders(depth + 1, order, used, visitor);
        used[member] = false;
    }
}

pub(crate) fn exact_probability_to_f64(probability: ExactProbabilityV1) -> f64 {
    let denominator = 10_u64.pow(u32::from(probability.decimal_scale));
    probability.numerator as f64 / denominator as f64
}

fn combo_rate(combo: u32) -> f64 {
    match combo {
        0..=20 => 1.0,
        21..=50 => 1.01,
        51..=100 => 1.02,
        101..=300 => 1.01 + f64::from((combo - 1) / 50) * 0.01,
        301..=3_000 => 1.04 + f64::from((combo - 1) / 100) * 0.01,
        _ => 1.34,
    }
}

pub(crate) fn single_combo_rate(combo: u32) -> f64 {
    match combo {
        0..=20 => 1.0,
        21..=50 => 1.01,
        51..=100 => 1.02,
        101..=150 => 1.03,
        151..=200 => 1.04,
        201..=250 => 1.05,
        251..=300 => 1.06,
        301..=400 => 1.07,
        401..=500 => 1.08,
        501..=600 => 1.09,
        601..=700 => 1.1,
        _ => 1.11,
    }
}

fn floor_to_u32(value: f64) -> Result<u32, ExactScoreFailure> {
    if !value.is_finite() || value < 0.0 {
        return Err(ExactScoreFailure::ArithmeticNonFinite);
    }
    let floored = value.floor();
    if floored > f64::from(u32::MAX) {
        return Err(ExactScoreFailure::ArithmeticOverflow);
    }
    Ok(floored as u32)
}

fn skill_multiplier(
    skill: ResolvedScoreSkillV1,
    covered_note_count: usize,
    perfect_rate: f64,
    judge: f64,
) -> f64 {
    let percent_multiplier = |percent: f64| 1.0 + percent / 100.0;
    let weighted = |perfect: f64, great: f64| {
        if perfect == great {
            perfect
        } else {
            (PERFECT_RATE * perfect * perfect_rate + GREAT_RATE * great * (1.0 - perfect_rate))
                / judge
        }
    };
    match skill.behavior {
        SkillBehaviorV1::Neutral => 1.0,
        SkillBehaviorV1::Score {
            mut score_up_percent,
        } => {
            if skill.is_rate_up_with_perfect {
                score_up_percent += 0.5 * covered_note_count.min(100) as f64 * perfect_rate;
            }
            percent_multiplier(score_up_percent)
        }
        SkillBehaviorV1::ScoreOnPerfect { score_up_percent } => {
            weighted(percent_multiplier(score_up_percent), 1.0)
        }
        SkillBehaviorV1::PerfectOnly { score_up_percent } => {
            weighted(percent_multiplier(score_up_percent), 0.0)
        }
        SkillBehaviorV1::ContinuedPerfect {
            active_score_up_percent,
            fallback_score_up_percent,
        } => {
            let active = percent_multiplier(active_score_up_percent);
            let fallback = percent_multiplier(fallback_score_up_percent);
            fallback + perfect_rate.powf(covered_note_count as f64) * (active - fallback)
        }
        SkillBehaviorV1::GreatOrWorseHalf { score_up_percent } => {
            weighted(percent_multiplier(score_up_percent), 0.5)
        }
    }
}

impl<'input> PreparedSong<'input> {
    pub(crate) fn trigger_times(&self) -> [f64; 6] {
        self.trigger_times
    }

    /// Single-song scheduling only. The medley path keeps its original triggers.
    pub(crate) fn with_activation_times(
        &self,
        starts: [f64; 6],
    ) -> Result<Self, ExactScoreFailure> {
        if starts
            .iter()
            .zip(self.trigger_times)
            .any(|(&s, t)| !s.is_finite() || s < t)
        {
            return Err(ExactScoreFailure::ArithmeticNonFinite);
        }
        Ok(Self {
            song: self.song,
            combo_groups: self.combo_groups.clone(),
            medley_windows: self.medley_windows,
            coefficient: self.coefficient,
            trigger_times: starts,
            window_starts: std::array::from_fn(|w| {
                self.window_starts[w].max(
                    self.song
                        .notes
                        .partition_point(|note| note.time_seconds < starts[w]),
                )
            }),
            perfect_rate: self.perfect_rate,
            judgment_multiplier: self.judgment_multiplier,
        })
    }

    /// Uses the same note floors and skill multipliers for a queued activation.
    /// Start-time ties benefit; the original trigger entity itself never does.
    pub(crate) fn single_window_extra(
        &self,
        bases: &[u32],
        skill: ResolvedScoreSkillV1,
        slot: usize,
        start_time: f64,
    ) -> Result<(i128, f64), ExactScoreFailure> {
        let end_time = start_time + skill.duration_seconds;
        if !end_time.is_finite() || start_time < self.trigger_times[slot] {
            return Err(ExactScoreFailure::ArithmeticNonFinite);
        }
        let start = self.window_starts[slot].max(
            self.song
                .notes
                .partition_point(|n| n.time_seconds < start_time),
        );
        let end = self
            .song
            .notes
            .partition_point(|n| n.time_seconds <= end_time);
        let varying = match skill.behavior {
            SkillBehaviorV1::Score { .. } => {
                skill.is_rate_up_with_perfect && self.perfect_rate > 0.0
            }
            SkillBehaviorV1::ContinuedPerfect {
                active_score_up_percent,
                fallback_score_up_percent,
            } => {
                self.perfect_rate > 0.0
                    && self.perfect_rate < 1.0
                    && active_score_up_percent != fallback_score_up_percent
            }
            _ => false,
        };
        let mut result = (0_i128, 0.0);
        for (group, &base) in self.combo_groups.iter().zip(bases) {
            let first = start.max(group.start);
            let last = end.min(group.end);
            if first >= last {
                continue;
            }
            let alpha = ((self.coefficient * group.rate) * self.judgment_multiplier) * group.fever;
            let mut add = |count: usize, copies: usize| -> Result<(), ExactScoreFailure> {
                let multiplier =
                    skill_multiplier(skill, count, self.perfect_rate, self.judgment_multiplier);
                result.0 += (i128::from(floor_to_u32(f64::from(base) * multiplier)?)
                    - i128::from(base))
                    * copies as i128;
                // Keep the room estimate's per-note addition order.
                for _ in 0..copies {
                    result.1 += alpha * (multiplier - 1.0);
                }
                Ok(())
            };
            if varying {
                for note in first..last {
                    add(note - start + 1, 1)?;
                }
            } else {
                add(1, last - first)?;
            }
        }
        if !result.1.is_finite() {
            return Err(ExactScoreFailure::ArithmeticNonFinite);
        }
        Ok(result)
    }

    pub(crate) fn new(
        song: &'input MedleySongV1,
        start_combo: u32,
        perfect_rate: f64,
    ) -> Result<Self, ExactScoreFailure> {
        Self::with_single_rules(song, start_combo, perfect_rate, None)
    }

    pub(crate) fn single(
        song: &'input MedleySongV1,
        perfect_rate: f64,
        fever: &[bool],
    ) -> Result<Self, ExactScoreFailure> {
        if fever.len() != song.notes.len() {
            return Err(ExactScoreFailure::InvalidSong);
        }
        Self::with_single_rules(song, 0, perfect_rate, Some(fever))
    }

    fn with_single_rules(
        song: &'input MedleySongV1,
        start_combo: u32,
        perfect_rate: f64,
        single_fever: Option<&[bool]>,
    ) -> Result<Self, ExactScoreFailure> {
        let mut trigger_times = [0.0; 6];
        let mut window_starts = [0; 6];
        let mut count = 0;
        for (index, note) in song
            .notes
            .iter()
            .enumerate()
            .filter(|(_, note)| note.is_skill_trigger)
        {
            let Some(time) = trigger_times.get_mut(count) else {
                return Err(ExactScoreFailure::InvalidSong);
            };
            *time = note.time_seconds;
            window_starts[count] = index + 1;
            count += 1;
        }
        if count != 6 || song.notes.is_empty() {
            return Err(ExactScoreFailure::InvalidSong);
        }
        let note_count =
            u32::try_from(song.notes.len()).map_err(|_| ExactScoreFailure::ArithmeticOverflow)?;
        let end_combo = start_combo
            .checked_add(note_count)
            .ok_or(ExactScoreFailure::ArithmeticOverflow)?;
        let mut combo_groups: Vec<ComboGroup> = Vec::new();
        for (index, combo) in (start_combo + 1..=end_combo).enumerate() {
            let rate = if single_fever.is_some() {
                single_combo_rate(combo)
            } else {
                combo_rate(combo)
            };
            let fever = if single_fever.is_some_and(|flags| flags[index]) {
                2.0
            } else {
                1.0
            };
            if let Some(group) = combo_groups
                .last_mut()
                .filter(|group| group.rate == rate && group.fever == fever)
            {
                group.end = index + 1;
            } else {
                combo_groups.push(ComboGroup {
                    start: index,
                    end: index + 1,
                    rate,
                    fever,
                });
            }
        }
        Ok(Self {
            song,
            combo_groups,
            medley_windows: single_fever.is_none(),
            coefficient: (3.0 + 0.03 * (f64::from(song.play_level) - 5.0)) / f64::from(note_count),
            trigger_times,
            window_starts,
            perfect_rate,
            judgment_multiplier: PERFECT_RATE * perfect_rate + GREAT_RATE * (1.0 - perfect_rate),
        })
    }

    pub(crate) fn base_scores(&self, parameter: f64) -> Result<Vec<u32>, ExactScoreFailure> {
        let base = parameter * self.coefficient;
        self.combo_groups
            .iter()
            .map(|group| {
                floor_to_u32(((base * group.rate) * self.judgment_multiplier) * group.fever)
            })
            .collect()
    }

    /// Overlapping medley windows can apply two discounts to the same base note.
    /// Rounding then need not be monotone, so these skills cannot supply pruning bounds.
    pub(crate) fn uniform_score_is_monotone(&self, skill: ResolvedScoreSkillV1) -> bool {
        !self.medley_windows
            || !matches!(
                skill.behavior,
                SkillBehaviorV1::PerfectOnly { .. } | SkillBehaviorV1::GreatOrWorseHalf { .. }
            )
            || skill_multiplier(skill, 1, self.perfect_rate, self.judgment_multiplier) >= 1.0
            || self
                .trigger_times
                .windows(2)
                .all(|pair| pair[0] + skill.duration_seconds < pair[1])
    }

    /// A uniform skill has one activation schedule and one integer score for all orders.
    pub(crate) fn uniform_manual_score(
        &self,
        skill: ResolvedScoreSkillV1,
        parameter: f64,
    ) -> Result<u64, ExactScoreFailure> {
        let bases = self.base_scores(parameter)?;
        let mut total = self.base_total(&bases);
        let mut start = self.trigger_times[0];
        for (slot, trigger) in self.trigger_times.iter().copied().enumerate() {
            if self.medley_windows {
                start = trigger;
            } else if slot != 0 {
                start = trigger.max(
                    (start + skill.duration_seconds) + crate::single_score::SKILL_WAIT_SECONDS,
                );
            }
            total += self.single_window_extra(&bases, skill, slot, start)?.0;
        }
        u64::try_from(total).map_err(|_| ExactScoreFailure::ArithmeticOverflow)
    }

    /// AUTO forces PERFECT for skills and uses the regional
    /// constant for every note. All arithmetic before either integer truncation
    /// is single precision, including the separate crescendo addition.
    pub(crate) fn auto_note_base(
        &self,
        parameter: f64,
        factor: f32,
    ) -> Result<u32, ExactScoreFailure> {
        let count = self.song.notes.len();
        let level_rate = 1.0_f32 + (i32::from(self.song.play_level) - 5) as f32 * 0.01;
        let note_base = ((parameter as f32 * level_rate) / count as f32) * 3.0;
        floor_to_u32(f64::from(note_base * factor))
    }

    pub(crate) fn uniform_auto_score(
        &self,
        skill: ResolvedScoreSkillV1,
        parameter: f64,
        factor: f32,
    ) -> Result<u64, ExactScoreFailure> {
        self.uniform_auto_score_from_base(skill, self.auto_note_base(parameter, factor)?)
    }

    pub(crate) fn uniform_auto_score_from_base(
        &self,
        skill: ResolvedScoreSkillV1,
        base: u32,
    ) -> Result<u64, ExactScoreFailure> {
        let total = u64::from(base) * self.song.notes.len() as u64;
        let percent = match skill.behavior {
            SkillBehaviorV1::Neutral => return Ok(total),
            SkillBehaviorV1::Score { score_up_percent }
            | SkillBehaviorV1::ScoreOnPerfect { score_up_percent }
            | SkillBehaviorV1::PerfectOnly { score_up_percent }
            | SkillBehaviorV1::GreatOrWorseHalf { score_up_percent } => score_up_percent,
            SkillBehaviorV1::ContinuedPerfect {
                active_score_up_percent,
                ..
            } => active_score_up_percent,
        } as f32;
        let multiplier = 1.0 + percent / 100.0;
        let adjusted = |rate: f32| floor_to_u32(f64::from(base as f32 * rate)).map(u64::from);
        let mut sum = total;
        let mut start = self.trigger_times[0];
        for (slot, trigger) in self.trigger_times.iter().copied().enumerate() {
            if slot != 0 {
                start = trigger.max(
                    (start + skill.duration_seconds) + crate::single_score::SKILL_WAIT_SECONDS,
                );
            }
            // Notes in a frame are judged before the skill queue advances.
            // In chart time this excludes every note tied with the activation.
            let first = self.song.notes.partition_point(|n| n.time_seconds <= start);
            let last = self
                .song
                .notes
                .partition_point(|n| n.time_seconds <= start + skill.duration_seconds);
            let covered = last - first;
            if covered == 0 {
                continue;
            }
            sum -= u64::from(base) * covered as u64;
            if skill.is_rate_up_with_perfect {
                // The supported crescendo skill gains 0.5 percentage points on
                // the current PERFECT, up to 50 points, resetting on activation.
                let capped = |n: usize| multiplier + (n.min(100) as f32 * 0.5) / 100.0;
                let prefix = covered.min(99);
                for n in 1..=prefix {
                    sum += adjusted(capped(n))?;
                }
                if covered > prefix {
                    sum += adjusted(capped(100))? * (covered - prefix) as u64;
                }
            } else {
                sum += adjusted(multiplier)? * covered as u64;
            }
        }
        Ok(sum)
    }

    fn base_total(&self, bases: &[u32]) -> i128 {
        self.combo_groups
            .iter()
            .zip(bases)
            .map(|(group, score)| i128::from(*score) * (group.end - group.start) as i128)
            .sum()
    }

    /// Shared integer window scorer; callers choose their order distribution.
    pub(crate) fn contributions(
        &self,
        skills: [ResolvedScoreSkillV1; 5],
        parameter: f64,
    ) -> Result<(i128, [[i128; 5]; 6]), ExactScoreFailure> {
        let prepared = self.prepare_skills(skills)?;
        let base = self.base_scores(parameter)?;
        let total = self.base_total(&base);
        Ok((
            total,
            self.window_contributions(&base, &prepared, [true; 5])?,
        ))
    }

    /// The established cooperative room estimate deliberately omits note floors.
    pub(crate) fn no_floor_contributions(
        &self,
        skills: [ResolvedScoreSkillV1; 5],
    ) -> Result<(f64, [[f64; 5]; 6]), ExactScoreFailure> {
        let prepared = self.prepare_skills(skills)?;
        let mut total = 0.0;
        let mut windows = [[0.0; 5]; 6];
        for group in &self.combo_groups {
            let base = ((self.coefficient * group.rate) * self.judgment_multiplier) * group.fever;
            total += base * (group.end - group.start) as f64;
            for (member, skill) in prepared.iter().enumerate() {
                for (slot, window) in windows.iter_mut().enumerate() {
                    let start = self.window_starts[slot];
                    for note in start.max(group.start)..skill.ends[slot].min(group.end) {
                        let multiplier = skill
                            .varying_multipliers
                            .get(note - start)
                            .copied()
                            .unwrap_or(skill.constant_multiplier);
                        window[member] += base * (multiplier - 1.0);
                    }
                }
            }
        }
        Ok((total, windows))
    }

    fn prepare_skills(
        &self,
        skills: [ResolvedScoreSkillV1; 5],
    ) -> Result<[PreparedSkill; 5], ExactScoreFailure> {
        let mut prepared = std::array::from_fn(|_| PreparedSkill {
            ends: [0; 6],
            varying_multipliers: Vec::new(),
            constant_multiplier: 1.0,
        });
        for (member, skill) in skills.into_iter().enumerate() {
            let result = &mut prepared[member];
            for (slot, end_index) in result.ends.iter_mut().enumerate() {
                let end = self.trigger_times[slot] + skill.duration_seconds;
                if !end.is_finite() {
                    return Err(ExactScoreFailure::ArithmeticNonFinite);
                }
                *end_index = self
                    .song
                    .notes
                    .partition_point(|note| note.time_seconds <= end);
            }
            let maximum_count = (0..6)
                .map(|slot| result.ends[slot] - self.window_starts[slot])
                .max()
                .unwrap_or(0);
            let varying_count = match skill.behavior {
                SkillBehaviorV1::Score { .. }
                    if skill.is_rate_up_with_perfect && self.perfect_rate > 0.0 =>
                {
                    maximum_count.min(99)
                }
                SkillBehaviorV1::ContinuedPerfect {
                    active_score_up_percent,
                    fallback_score_up_percent,
                } if self.perfect_rate > 0.0
                    && self.perfect_rate < 1.0
                    && active_score_up_percent != fallback_score_up_percent =>
                {
                    maximum_count
                }
                _ => 0,
            };
            result.varying_multipliers = (1..=varying_count)
                .map(|count| {
                    skill_multiplier(skill, count, self.perfect_rate, self.judgment_multiplier)
                })
                .collect();
            result.constant_multiplier = skill_multiplier(
                skill,
                varying_count + 1,
                self.perfect_rate,
                self.judgment_multiplier,
            );
        }
        Ok(prepared)
    }

    fn window_contributions(
        &self,
        base_scores: &[u32],
        skills: &[PreparedSkill; 5],
        leaders: [bool; 5],
    ) -> Result<[[i128; 5]; 6], ExactScoreFailure> {
        let mut totals = [[0_i128; 5]; 6];
        for (member, skill) in skills.iter().enumerate() {
            for (slot, total) in totals.iter_mut().enumerate() {
                if slot == 5 && !leaders[member] {
                    continue;
                }
                let start = self.window_starts[slot];
                let end = skill.ends[slot];
                for (group, base) in self.combo_groups.iter().zip(base_scores) {
                    let first = start.max(group.start);
                    let last = end.min(group.end);
                    if first >= last {
                        continue;
                    }
                    let extra = |multiplier| {
                        floor_to_u32(f64::from(*base) * multiplier)
                            .map(|score| i128::from(score) - i128::from(*base))
                    };
                    let varying_end = (start + skill.varying_multipliers.len()).min(last);
                    if first < varying_end {
                        for multiplier in
                            &skill.varying_multipliers[first - start..varying_end - start]
                        {
                            total[member] += extra(*multiplier)?;
                        }
                    }
                    let constant_start = first.max(varying_end);
                    if constant_start < last {
                        total[member] +=
                            extra(skill.constant_multiplier)? * (last - constant_start) as i128;
                    }
                }
            }
        }
        Ok(totals)
    }

    /// Enumerate the fixed 5! first-five orders after reusing production base
    /// and independent-window contributions. The sixth trigger repeats leader.
    pub(crate) fn score_range(
        &self,
        skills: [ResolvedScoreSkillV1; 5],
        parameter: f64,
        leader: usize,
    ) -> Result<PreparedSongScoreRange, ExactScoreFailure> {
        if leader >= 5 {
            return Err(ExactScoreFailure::InvalidSong);
        }
        let prepared_skills = self.prepare_skills(skills)?;
        let base_scores = self.base_scores(parameter)?;
        let base_total: i128 = self
            .combo_groups
            .iter()
            .zip(&base_scores)
            .map(|(group, score)| i128::from(*score) * (group.end - group.start) as i128)
            .sum();
        let mut leaders = [false; 5];
        leaders[leader] = true;
        let windows = self.window_contributions(&base_scores, &prepared_skills, leaders)?;
        let first_five: i128 = windows[..5].iter().flatten().sum();
        let average_score =
            ((5 * (base_total + windows[5][leader]) + first_five) as f64 / 5.0).floor();

        let mut minimum_score = i128::MAX;
        let mut maximum_score = i128::MIN;
        let mut best_order = [0, 1, 2, 3, 4];
        let mut maximum_score_order_count = 0_u16;
        #[cfg(test)]
        let mut order_scores = Vec::with_capacity(120);
        visit_skill_orders(0, &mut [0; 5], &mut [false; 5], &mut |order| {
            let first_five_score: i128 = (0..5).map(|slot| windows[slot][order[slot]]).sum();
            let score = base_total + first_five_score + windows[5][leader];
            minimum_score = minimum_score.min(score);
            if score > maximum_score {
                maximum_score = score;
                best_order = order;
                maximum_score_order_count = 1;
            } else if score == maximum_score {
                maximum_score_order_count += 1;
            }
            #[cfg(test)]
            order_scores.push(score);
        });
        debug_assert!(maximum_score_order_count > 0);

        Ok(PreparedSongScoreRange {
            minimum_score,
            average_score,
            maximum_score,
            best_order,
            maximum_score_order_count,
            #[cfg(test)]
            order_scores,
        })
    }

    /// Each member occupies each of the first five slots in 24/120 orders.
    /// Independent integer extras therefore need only a denominator of five.
    /// i128 covers u32 note counts/scores, signed extras and this numerator.
    pub(crate) fn score_leaders(
        &self,
        skills: [ResolvedScoreSkillV1; 5],
        parameters: [f64; 5],
    ) -> Result<[f64; 5], ExactScoreFailure> {
        let skills = self.prepare_skills(skills)?;
        let mut averages = [0.0; 5];
        for leader in 0..5 {
            if parameters[..leader]
                .iter()
                .any(|value| value.to_bits() == parameters[leader].to_bits())
            {
                continue;
            }
            // Leader placement can change parameter summation's last bit.
            let leaders = parameters.map(|value| value.to_bits() == parameters[leader].to_bits());
            let base_scores = self.base_scores(parameters[leader])?;
            let base_total: i128 = self
                .combo_groups
                .iter()
                .zip(&base_scores)
                .map(|(group, score)| i128::from(*score) * (group.end - group.start) as i128)
                .sum();
            let windows = self.window_contributions(&base_scores, &skills, leaders)?;
            let first_five: i128 = windows[..5].iter().flatten().sum();
            for index in (0..5).filter(|index| leaders[*index]) {
                averages[index] =
                    ((5 * (base_total + windows[5][index]) + first_five) as f64 / 5.0).floor();
            }
        }
        Ok(averages)
    }
}

#[cfg(test)]
mod tests {
    use bandori_medley_model::{FixedMedleyEvaluationInputV1, ScoringNoteV1, SkillBehaviorV1};
    use bandori_medley_reference::evaluate_fixed_medley;

    use super::*;

    const LEADER_MEMBER_ORDERS: [[usize; 5]; 5] = [
        [1, 2, 0, 3, 4],
        [0, 2, 1, 3, 4],
        [0, 1, 2, 3, 4],
        [0, 1, 3, 2, 4],
        [0, 1, 4, 2, 3],
    ];

    const FIXTURE: &str =
        include_str!("../../bandori-medley-model/tests/fixtures/valid-fixed-medley-v1.json");

    #[test]
    fn first_song_uniform_manual_score_matches_medley_across_long_combos_and_overlaps() {
        let mut input: FixedMedleyEvaluationInputV1 = serde_json::from_str(FIXTURE).unwrap();
        let mut skill = input.cards[0].skill;
        skill.duration_seconds = 4.0;
        skill.behavior = SkillBehaviorV1::PerfectOnly {
            score_up_percent: 50.0,
        };
        let song = &mut input.songs[0];
        song.notes = (0..1200)
            .map(|i| ScoringNoteV1 {
                note_id: i,
                time_seconds: f64::from(i) / 10.0,
                is_skill_trigger: [0, 20, 300, 700, 800, 1100].contains(&i),
            })
            .collect();
        for (accuracy, monotone) in [(0.25, false), (1.0, true)] {
            let prepared = PreparedSong::new(song, 0, accuracy).unwrap();
            assert_eq!(prepared.uniform_score_is_monotone(skill), monotone);
            let expected = prepared.score_range([skill; 5], 280_000.0, 2).unwrap();
            let score = prepared.uniform_manual_score(skill, 280_000.0).unwrap();
            assert_eq!(i128::from(score), expected.minimum_score);
            assert_eq!(i128::from(score), expected.maximum_score);
            let free = PreparedSong::single(song, accuracy, &[false; 1200]).unwrap();
            assert_ne!(score, free.uniform_manual_score(skill, 280_000.0).unwrap());
        }
    }

    #[test]
    fn auto_uses_both_float32_truncations_and_excludes_all_activation_time_ties() {
        let mut input: FixedMedleyEvaluationInputV1 = serde_json::from_str(FIXTURE).unwrap();
        let mut skill = input.cards[0].skill;
        let song = &mut input.songs[0];
        song.play_level = 19;
        song.notes = (0..36)
            .map(|i| ScoringNoteV1 {
                note_id: i,
                time_seconds: f64::from(i),
                is_skill_trigger: i % 6 == 0,
            })
            .collect();
        skill.duration_seconds = 3.0;
        skill.behavior = SkillBehaviorV1::Neutral;
        skill.is_rate_up_with_perfect = false;
        let prepared = PreparedSong::single(song, 0.0, &[false; 36]).unwrap();
        // Just below 145 in double precision; the client produces 145 exactly.
        assert_eq!(
            prepared.uniform_auto_score(skill, 2035.0877052631579, 0.75),
            Ok(36 * 145)
        );
        song.play_level = 5;
        skill.behavior = SkillBehaviorV1::ScoreOnPerfect {
            score_up_percent: 110.0,
        };
        let prepared = PreparedSong::single(song, 0.0, &[false; 36]).unwrap();
        // 30.75 truncates to 30; 30 * 2.1f truncates to 62.
        assert_eq!(
            prepared.uniform_auto_score(skill, 492.0, 0.75),
            Ok(18 * (30 + 62))
        );

        let rows = [
            (0.0, true),
            (0.0, false),
            (0.25, true),
            (1.0, false),
            (1.0_f64.next_up(), false),
            (1.75, false),
            (1.75_f64.next_up(), false),
            (2.75, false),
            (2.75_f64.next_up(), false),
            (5.0, true),
            (9.0, true),
            (13.0, true),
            (17.0, true),
        ];
        song.notes = rows
            .into_iter()
            .enumerate()
            .map(|(i, (t, trigger))| ScoringNoteV1 {
                note_id: i as u32,
                time_seconds: t,
                is_skill_trigger: trigger,
            })
            .collect();
        skill.duration_seconds = 1.0;
        skill.behavior = SkillBehaviorV1::PerfectOnly {
            score_up_percent: 100.0,
        };
        for accuracy in [0.0, 0.73, 1.0] {
            let prepared = PreparedSong::single(song, accuracy, &[false; 13]).unwrap();
            // The trigger at .25 benefits from the preceding skill, then waits
            // until 1.75. Only .25, 1, 1.75+ulp and 2.75 get doubled.
            assert_eq!(
                prepared.uniform_auto_score(skill, 1300.0, 0.5),
                Ok(17 * 150)
            );
            assert_eq!(
                prepared.uniform_auto_score(skill, 1300.0, 0.75),
                Ok(17 * 225)
            );
        }
    }

    #[test]
    fn auto_matches_a_note_by_note_perfect_skill_reference_across_the_crescendo_cap() {
        let mut input: FixedMedleyEvaluationInputV1 = serde_json::from_str(FIXTURE).unwrap();
        let song = &mut input.songs[0];
        song.play_level = 27;
        song.notes = (0..800)
            .map(|i| ScoringNoteV1 {
                note_id: i,
                time_seconds: f64::from(i / 2) / 16.0,
                is_skill_trigger: [0, 80, 270, 400, 540, 680].contains(&i),
            })
            .collect();
        let prepared = PreparedSong::single(song, 0.32, &[false; 800]).unwrap();
        let mut skill = input.cards[0].skill;
        skill.duration_seconds = 3.75;
        let cases = [
            (
                SkillBehaviorV1::Score {
                    score_up_percent: 100.0,
                },
                true,
                2.0_f32,
            ),
            (
                SkillBehaviorV1::ScoreOnPerfect {
                    score_up_percent: 80.0,
                },
                false,
                1.8,
            ),
            (
                SkillBehaviorV1::GreatOrWorseHalf {
                    score_up_percent: 80.0,
                },
                false,
                1.8,
            ),
            (
                SkillBehaviorV1::ContinuedPerfect {
                    active_score_up_percent: 80.0,
                    fallback_score_up_percent: 1.0,
                },
                false,
                1.8,
            ),
        ];
        for (behavior, crescendo, active) in cases {
            skill.behavior = behavior;
            skill.is_rate_up_with_perfect = crescendo;
            let mut windows = Vec::new();
            for note in song.notes.iter().filter(|note| note.is_skill_trigger) {
                let previous_end: f64 = windows.last().map_or(-1.0, |&(_, end)| end);
                let begin = note.time_seconds.max(previous_end + 0.75);
                windows.push((begin, begin + 3.75));
            }
            for regional in [0.5_f32, 0.75] {
                let power = 290_431.125_f64;
                let base = ((power as f32 * 1.22_f32 / 800.0) * 3.0 * regional) as u32;
                let mut counts = [0; 6];
                let mut total = 0;
                for note in &song.notes {
                    let mut rate = 1.0;
                    if let Some(i) = windows.iter().position(|&(start, end)| {
                        note.time_seconds > start && note.time_seconds <= end
                    }) {
                        counts[i] += 1;
                        let rise = if crescendo {
                            (counts[i] as f32 * 0.5).min(50.0)
                        } else {
                            0.0
                        };
                        rate = active + rise / 100.0;
                    }
                    total += (base as f32 * rate) as u64;
                }
                assert!(counts.into_iter().any(|n| n > 100));
                assert_eq!(
                    prepared.uniform_auto_score(skill, power, regional),
                    Ok(total)
                );
            }
        }
    }

    #[test]
    fn queued_windows_share_medley_multipliers_floors_and_inclusive_endpoints() {
        let mut input: FixedMedleyEvaluationInputV1 = serde_json::from_str(FIXTURE).unwrap();
        let song = &mut input.songs[0];
        song.notes = (0..721)
            .map(|i| ScoringNoteV1 {
                note_id: i,
                time_seconds: f64::from(i / 2) * 0.125,
                is_skill_trigger: [0, 120, 240, 360, 480, 600].contains(&i),
            })
            .collect();
        let behaviors = [
            SkillBehaviorV1::Neutral,
            SkillBehaviorV1::Score {
                score_up_percent: 130.0,
            },
            SkillBehaviorV1::ScoreOnPerfect {
                score_up_percent: 130.0,
            },
            SkillBehaviorV1::PerfectOnly {
                score_up_percent: 130.0,
            },
            SkillBehaviorV1::GreatOrWorseHalf {
                score_up_percent: 130.0,
            },
            SkillBehaviorV1::ContinuedPerfect {
                active_score_up_percent: 140.0,
                fallback_score_up_percent: 60.0,
            },
        ];
        for p in [0.0, 0.73, 1.0] {
            let prepared = PreparedSong::new(song, 0, p).unwrap();
            let bases = prepared.base_scores(300_000.125).unwrap();
            for behavior in behaviors {
                for duration in [0.0, 1.5, 7.0, 8.0] {
                    let mut skill = input.cards[0].skill;
                    skill.behavior = behavior;
                    skill.duration_seconds = duration;
                    skill.is_rate_up_with_perfect =
                        matches!(behavior, SkillBehaviorV1::Score { .. });
                    let (_, fixed) = prepared.contributions([skill; 5], 300_000.125).unwrap();
                    let (_, rates) = prepared.no_floor_contributions([skill; 5]).unwrap();
                    for slot in 0..6 {
                        let (extra, rate) = prepared
                            .single_window_extra(&bases, skill, slot, prepared.trigger_times[slot])
                            .unwrap();
                        assert_eq!(extra, fixed[slot][0]);
                        assert_eq!(rate.to_bits(), rates[slot][0].to_bits());
                    }
                }
            }
        }
        // Delayed starts include both simultaneous notes; ends include both,
        // but advancing the start by one representable value excludes its pair.
        let prepared = PreparedSong::new(song, 0, 1.0).unwrap();
        let bases = prepared.base_scores(300_000.125).unwrap();
        let mut skill = input.cards[0].skill;
        skill.behavior = SkillBehaviorV1::Score {
            score_up_percent: 100.0,
        };
        skill.is_rate_up_with_perfect = false;
        skill.duration_seconds = 0.125;
        let at = prepared
            .single_window_extra(&bases, skill, 0, 0.25)
            .unwrap()
            .0;
        assert_eq!(at, 4 * i128::from(bases[0]));
        let after = prepared
            .single_window_extra(&bases, skill, 0, 0.25_f64.next_up())
            .unwrap()
            .0;
        assert_eq!(after, 2 * i128::from(bases[0]));
    }

    #[test]
    #[ignore = "real-chart microbenchmark; run scripts/benchmark-bandori-medley-score.mjs"]
    fn benchmark_real_song_scores() {
        use std::{hint::black_box, time::Instant};

        #[derive(serde::Deserialize)]
        #[serde(rename_all = "camelCase")]
        struct Case {
            label: String,
            song: MedleySongV1,
            skills: [ResolvedScoreSkillV1; 5],
            deck_total_parameter: f64,
            perfect_rate: f64,
            start_combo: u32,
        }
        let path = std::env::var("HHWX_MEDLEY_SCORE_BENCHMARK_INPUT").unwrap();
        let cases: Vec<Case> =
            serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap();
        for case in cases {
            let prepared =
                PreparedSong::new(&case.song, case.start_combo, case.perfect_rate).unwrap();
            let score = || {
                prepared
                    .score_leaders(
                        black_box(case.skills),
                        black_box([case.deck_total_parameter; 5]),
                    )
                    .unwrap()
                    .into_iter()
                    .fold(f64::NEG_INFINITY, f64::max)
            };
            for _ in 0..2_000 {
                black_box(score());
            }
            let mut samples = Vec::with_capacity(7);
            for _ in 0..7 {
                let start = Instant::now();
                for _ in 0..10_000 {
                    black_box(score());
                }
                samples.push(start.elapsed().as_secs_f64() * 1e9 / 10_000.0);
            }
            samples.sort_by(f64::total_cmp);
            let skills = prepared.prepare_skills(case.skills).unwrap();
            let mut window_floors = 0_usize;
            for skill in &skills {
                for slot in 0..6 {
                    let start = prepared.window_starts[slot];
                    for group in &prepared.combo_groups {
                        let first = start.max(group.start);
                        let last = skill.ends[slot].min(group.end);
                        if first >= last {
                            continue;
                        }
                        let varying_end = (start + skill.varying_multipliers.len()).min(last);
                        window_floors += varying_end.saturating_sub(first);
                        window_floors += usize::from(first.max(varying_end) < last);
                    }
                }
            }
            println!(
                "MEDLEY_SCORE_BENCH:{}",
                serde_json::json!({
                    "label": case.label,
                    "scores": prepared.score_leaders(case.skills, [case.deck_total_parameter; 5]).unwrap(),
                    "medianNs": samples[3], "samplesNs": samples,
                    "baseFloors": prepared.combo_groups.len(), "windowFloors": window_floors,
                    "multiplierEvaluations": skills.iter().map(|skill| skill.varying_multipliers.len() + 1).sum::<usize>(),
                })
            );
        }
    }

    fn assert_leader_parity(
        input: &FixedMedleyEvaluationInputV1,
        slot: usize,
        start_combo: u32,
        parameters: [f64; 5],
    ) {
        let team = &input.teams[slot];
        let skills = team
            .member_instance_ids
            .map(|instance_id| input.cards[instance_id as usize].skill);
        let prepared = PreparedSong::new(
            &input.songs[slot],
            start_combo,
            exact_probability_to_f64(input.perfect_rate),
        )
        .unwrap();
        let averages = prepared.score_leaders(skills, parameters).unwrap();
        for leader in 0..5 {
            let mut reordered = input.clone();
            reordered.teams[slot].member_instance_ids =
                LEADER_MEMBER_ORDERS[leader].map(|position| team.member_instance_ids[position]);
            reordered.teams[slot].deck_total_parameter = parameters[leader];
            let expected = evaluate_fixed_medley(&reordered).unwrap();
            let raw_mean = expected.songs[slot]
                .permutation_expected_score_bits
                .iter()
                .map(|bits| bits.to_f64())
                .sum::<f64>()
                / 120.0;
            assert_eq!(expected.songs[slot].average_score(), raw_mean.floor());
            assert_eq!(
                averages[leader].to_bits(),
                expected.songs[slot].average_score().to_bits()
            );
        }
    }

    fn assert_reference_parity(input: &FixedMedleyEvaluationInputV1) {
        let mut start_combo = 0_u32;
        for slot in 0..3 {
            let team = &input.teams[slot];
            let parameter = team.deck_total_parameter;
            assert_leader_parity(
                input,
                slot,
                start_combo,
                [
                    parameter,
                    parameter.next_up(),
                    parameter,
                    parameter + 1.0,
                    parameter,
                ],
            );
            start_combo += input.songs[slot].notes.len() as u32;
        }
    }

    #[test]
    fn production_song_scores_match_reference_bits() {
        let mut input: FixedMedleyEvaluationInputV1 =
            serde_json::from_str(FIXTURE).expect("fixed fixture decodes");
        assert_reference_parity(&input);
        // A parameter group must not evaluate a sixth-window member who is
        // leader only in another group: that hypothetical note can overflow.
        input.perfect_rate = ExactProbabilityV1 {
            numerator: 1,
            decimal_scale: 0,
        };
        input.songs[0].play_level = 5;
        for (note, time) in input.songs[0]
            .notes
            .iter_mut()
            .zip([0.0, 10.0, 20.0, 30.0, 40.0, 50.0, 51.0])
        {
            note.time_seconds = time;
        }
        for (member, instance_id) in input.teams[0].member_instance_ids.into_iter().enumerate() {
            let skill = &mut input.cards[instance_id as usize].skill;
            skill.duration_seconds = 1.0;
            skill.behavior = if member == 0 {
                SkillBehaviorV1::Score {
                    score_up_percent: 100.0,
                }
            } else {
                SkillBehaviorV1::Neutral
            };
        }
        let low = 4_555_268_344.242_423_f64;
        let high = low.next_up();
        assert_leader_parity(&input, 0, 0, [low, high, high, high, high]);
    }

    #[test]
    fn score_range_matches_all_120_reference_orders() {
        let mut input: FixedMedleyEvaluationInputV1 = serde_json::from_str(FIXTURE).unwrap();
        let team = input.teams[0];
        let behaviors = [
            SkillBehaviorV1::Score {
                score_up_percent: 30.0,
            },
            SkillBehaviorV1::ScoreOnPerfect {
                score_up_percent: 70.0,
            },
            SkillBehaviorV1::ContinuedPerfect {
                active_score_up_percent: 100.0,
                fallback_score_up_percent: 40.0,
            },
            SkillBehaviorV1::GreatOrWorseHalf {
                score_up_percent: 80.0,
            },
            SkillBehaviorV1::PerfectOnly {
                score_up_percent: 110.0,
            },
        ];
        for (position, (instance_id, behavior)) in team
            .member_instance_ids
            .into_iter()
            .zip(behaviors)
            .enumerate()
        {
            let skill = &mut input.cards[instance_id as usize].skill;
            skill.duration_seconds = 1.0 + position as f64;
            skill.behavior = behavior;
            skill.is_rate_up_with_perfect = position == 0;
        }

        let reference = evaluate_fixed_medley(&input).unwrap();
        let prepared = PreparedSong::new(
            &input.songs[0],
            0,
            exact_probability_to_f64(input.perfect_rate),
        )
        .unwrap();
        let skills = team
            .member_instance_ids
            .map(|instance_id| input.cards[instance_id as usize].skill);
        let range = prepared
            .score_range(skills, team.deck_total_parameter, 2)
            .unwrap();
        let reference_scores = &reference.songs[0].permutation_expected_score_bits;
        assert_eq!(range.order_scores.len(), 120);
        assert_eq!(reference_scores.len(), 120);
        for (actual, expected) in range.order_scores.iter().zip(reference_scores) {
            assert_eq!((*actual as f64).to_bits(), expected.to_f64().to_bits());
        }

        let expected_minimum = range.order_scores.iter().copied().min().unwrap();
        let expected_maximum = range.order_scores.iter().copied().max().unwrap();
        let expected_maximum_count = range
            .order_scores
            .iter()
            .filter(|score| **score == expected_maximum)
            .count() as u16;
        let mut orders = Vec::with_capacity(120);
        visit_skill_orders(0, &mut [0; 5], &mut [false; 5], &mut |order| {
            orders.push(order)
        });
        let expected_best_order = orders[range
            .order_scores
            .iter()
            .position(|score| *score == expected_maximum)
            .unwrap()];
        assert_eq!(range.minimum_score, expected_minimum);
        assert_eq!(range.maximum_score, expected_maximum);
        assert_eq!(range.maximum_score_order_count, expected_maximum_count);
        assert_eq!(range.best_order, expected_best_order);
        assert_eq!(
            range.average_score.to_bits(),
            reference.songs[0].average_score().to_bits()
        );
    }

    #[test]
    fn probability_formulas_and_additive_overlap_match_reference_bits() {
        let mut input: FixedMedleyEvaluationInputV1 = serde_json::from_str(FIXTURE).unwrap();
        let team = input.teams[0];
        let behaviors = [
            SkillBehaviorV1::ScoreOnPerfect {
                score_up_percent: 80.0,
            },
            SkillBehaviorV1::PerfectOnly {
                score_up_percent: 110.0,
            },
            SkillBehaviorV1::Score {
                score_up_percent: 60.0,
            },
            SkillBehaviorV1::ContinuedPerfect {
                active_score_up_percent: 100.0,
                fallback_score_up_percent: 40.0,
            },
            SkillBehaviorV1::GreatOrWorseHalf {
                score_up_percent: 90.0,
            },
        ];
        for (position, (instance_id, behavior)) in team
            .member_instance_ids
            .into_iter()
            .zip(behaviors)
            .enumerate()
        {
            let skill = &mut input.cards[instance_id as usize].skill;
            skill.duration_seconds = 2.0 + position as f64;
            skill.behavior = behavior;
            skill.is_rate_up_with_perfect = position == 2;
        }
        for (numerator, decimal_scale) in [(0, 0), (6, 1), (1, 0)] {
            input.perfect_rate = ExactProbabilityV1 {
                numerator,
                decimal_scale,
            };
            assert_reference_parity(&input);
        }
        // Separated windows exercise the common first-five contribution path.
        for song in &mut input.songs {
            song.notes = (0..12)
                .map(|note_id| ScoringNoteV1 {
                    note_id,
                    time_seconds: f64::from(note_id / 2) * 10.0 + f64::from(note_id % 2),
                    is_skill_trigger: note_id % 2 == 0,
                })
                .collect();
        }
        input.perfect_rate = ExactProbabilityV1 {
            numerator: 6,
            decimal_scale: 1,
        };
        assert_reference_parity(&input);
    }
}
