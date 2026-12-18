import Scoring

/-! The v6 per-song optimization. Indices refer to the five physical IDs in
ascending order. Leader-dependent power is already reflected in Song.base. -/
namespace Bandori.Medley
open Bandori.Single
open Bandori.Single.Formations

abbrev Song := Scoring.Song Nat
def center (p : Order) := p[2]?.getD 0
def solo (s : Song) : Song := { s with encore := id }

def numerator (s : Song) (p : Order) : Int :=
  weighted (fun o => Scoring.perOrderScore (solo s) (center p)
    (o.map fun i => p[i]?.getD 0)) distribution

def pathNotes (s : Song) (p : Order) : Int :=
  total (fun o => Scoring.noteScore (solo s) (center p)
    (Scoring.windows (solo s) (center p) (o.map fun i => p[i]?.getD 0))
    [] s.notes) (paths 5)

theorem numerator_eq_notes (s p) : numerator s p = pathNotes s p :=
  Scoring.weighted_score_eq_path_notes (solo s) (center p) p

def settled (s : Song) (p : Order) := numerator s p / 1024

def forLeader (s : Song) (l : Nat) : Option Order :=
  best (numerator s) wordKey (soloFormations (· == l))

def finalists (s : Song) :=
  (List.range 5).filterMap (forLeader s)

def winner (s : Song) : Order :=
  (best (settled s) center (finalists s)).getD []

private theorem center_lt {p} (hp : Legal p) : center p < 5 := by
  have h : 2 < p.length := by rw [hp.1]; decide
  simpa [center, List.getElem?_eq_getElem h] using hp.2.1 p[2] (List.getElem_mem h)

theorem leader_finalist (s) {p} (hp : Legal p) :
    ∃ a ∈ finalists s, center a = center p ∧ AtLeast (numerator s) wordKey a p := by
  have he : (p[2]?.getD 0 == center p) = true := by simp [center]
  cases h : forLeader s (center p) with
  | none =>
    have h0 := (best_none _ _ _).mp h
    have hm := (mem_solo (· == center p) p).mpr ⟨hp, he⟩
    rw [h0] at hm
    contradiction
  | some a =>
    have ha := best_solo _ _ _ _ h
    exact ⟨a, List.mem_filterMap.mpr ⟨center p, List.mem_range.mpr (center_lt hp), h⟩,
      eq_of_beq ha.2.1, ha.2.2 p hp he⟩

theorem winner_spec (s : Song) :
    Legal (winner s) ∧
    (∀ p, Legal p → AtLeast (settled s) center (winner s) p) ∧
    (∀ p, Legal p → center p = center (winner s) →
      AtLeast (numerator s) wordKey (winner s) p) := by
  obtain ⟨b, hb, _⟩ := leader_finalist s (p := [0,1,2,3,4]) (by simp [Legal])
  cases h : best (settled s) center (finalists s) with
  | none =>
    rw [(best_none _ _ _).mp h] at hb
    contradiction
  | some a =>
    have w : winner s = a := by simp [winner, h]
    rw [w]
    obtain ⟨ha, hmax⟩ := best_spec _ _ _ _ h
    obtain ⟨l, _, hl⟩ := List.mem_filterMap.mp ha
    obtain ⟨hleg, he, hs⟩ := best_solo _ _ _ _ hl
    have hc : center a = l := eq_of_beq he
    refine ⟨hleg, ?_, fun p hp hcenter => hs p hp (beq_iff_eq.mpr (hcenter.trans hc))⟩
    intro p hp
    obtain ⟨x, hx, heq, hxmax⟩ := leader_finalist s hp
    have hn : numerator s p ≤ numerator s x := by unfold AtLeast at hxmax; omega
    have hd : settled s p ≤ settled s x := Int.ediv_le_ediv (by decide) hn
    have ha' := hmax x hx
    unfold AtLeast at *
    omega

/-- Compare against all legal placements evaluated directly on the 1024
paths, with Euclidean division before the comparison between leaders. -/
theorem song_optimal (s) {p} (hp : Legal p) :
    pathNotes s p / 1024 ≤ settled s (winner s) := by
  rw [← numerator_eq_notes]
  change settled s p ≤ _
  have h := (winner_spec s).2.1 p hp
  unfold AtLeast at h
  omega

end Bandori.Medley
