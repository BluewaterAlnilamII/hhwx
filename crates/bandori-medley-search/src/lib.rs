//! Exact Bandori medley search and retained-result hydration.
//!
//! The crate owns its normalized contract and an independent implementation
//! of the documented Bestdori-compatible scoring and search design.

#![forbid(unsafe_code)]

mod candidate;
mod control;
mod error;
mod exact_score;
mod fast_upper;
mod hydration;
mod input;
mod joint_upper;
mod output;
mod parameters;
#[cfg(test)]
mod profiling;
mod score_control;
mod score_control_route;
mod score_control_teams;
mod search;
mod single;
mod single_event;
mod single_score;
mod single_upper;
mod upper_bound;
mod validation;

pub use control::{SearchControl, SearchStopReason};
pub use error::{SearchError, SearchErrorCode};
pub use hydration::{
    HydratedMedleySearchSolutionV1, HydratedMedleySearchTeamV1, MedleySearchHydrationV1,
    MedleySearchTeamParameterBreakdownV1, hydrate_medley_search_solutions,
};
pub use input::{
    AreaItemConfigurationV1, CardAttributeV1, MedleySearchInputV1, SearchAreaItemV1,
    SearchCardSkillContextsV1, SearchCardV1,
};
pub use output::{
    MedleySearchDiagnosticsV1, MedleySearchOutcomeV1, MedleySearchSolutionV1, MedleySearchTeamV1,
    SearchIncompleteReasonV1,
};
pub use score_control::{ScoreControlResult, decode_score_control_input, search_score_control};
pub use search::search_medley;
pub use single::{
    SINGLE_INPUT_VERSION, SINGLE_RULES_VERSION, SingleSearchDiagnosticsV1, SingleSearchInputV1,
    SingleSearchOutcomeV1, SingleSearchSolutionV1, SingleTargetV1, decode_single_search_input_json,
    hydrate_single_search_solutions, search_single,
};
pub use single_event::SingleEventRuleV1;
pub use single_score::SingleScoreDetailsV1;

/// Schema identifier for the first normalized medley search input.
pub const SEARCH_INPUT_SCHEMA_VERSION: &str = "hhwx-medley-search-input-v1";

/// Decode strict JSON and validate the complete normalized search input.
pub fn decode_medley_search_input_json(json: &str) -> Result<MedleySearchInputV1, SearchError> {
    let input: MedleySearchInputV1 = serde_json::from_str(json)
        .map_err(|error| SearchError::decode_failed(error.to_string()))?;
    input.validate()?;
    Ok(input)
}
