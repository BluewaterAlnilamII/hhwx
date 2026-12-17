//! Display the normal score for the selected, deterministic AUTO plays.
use serde::Serialize;

use super::{ControlLive, PlayMode, Segment};
use crate::candidate::resolved_skill;
use crate::score_control_teams::normal_auto_power;
use crate::{SearchIncompleteReasonV1 as Failure, SingleSearchInputV1};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct NormalScore {
    model_score: u64,
    window: [u64; 2],
}

pub(super) fn add_scores(
    input: &SingleSearchInputV1,
    factor: f32,
    segments: &mut [Segment],
) -> Result<(), Failure> {
    let mut prepared = None;
    for segment in segments
        .iter_mut()
        .filter(|s| s.play_mode == PlayMode::Auto)
    {
        let ids = segment.member_instance_ids;
        let cards = ids.map(|i| &input.cards[i as usize]);
        if cards.iter().all(|c| c.event_parameter == [0.0; 3]) {
            continue;
        }
        if prepared.is_none() {
            prepared = Some(
                ControlLive::Free
                    .prepare(input)
                    .map_err(|_| Failure::InvalidData)?,
            );
        }
        let song = prepared.as_ref().ok_or(Failure::InvalidData)?;
        let skill = resolved_skill(
            cards[0],
            cards.iter().all(|c| c.band_id == cards[0].band_id),
            cards.iter().all(|c| c.attribute == cards[0].attribute),
        );
        let config = &input.area_configurations[segment.configuration_index];
        let power = normal_auto_power(input, &config.selected_area_item_ids, ids);
        let model_score = song
            .uniform_auto_score(skill, power, factor)
            .map_err(|_| Failure::ArithmeticOverflow)?;

        // Preserve the exact distance to each Pt boundary for this AUTO run.
        // A different lineup or play cannot reuse this score difference.
        let delta = segment
            .model_score
            .checked_sub(model_score)
            .ok_or(Failure::InternalFailure)?;
        let upper = segment
            .max_score
            .and_then(|s| s.checked_sub(delta))
            .ok_or(Failure::InternalFailure)?;
        segment.normal_score = Some(NormalScore {
            model_score,
            window: [segment.min_score.saturating_sub(delta), upper],
        });
    }
    Ok(())
}
