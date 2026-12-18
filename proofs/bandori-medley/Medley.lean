import Medley.Checks
import Medley.Formation
import Medley.Optimality
import Medley.Range

/-! Global top-1 for the normalized, fixed-order medley problem.

* `medley_exact` compares the result to every legal physical assignment and
  every triple of placements scored note by note over all 1,024 paths.
* `medley_exact_none` characterizes exact infeasibility.
* `exhaustive_agreement` compares all ranked fields to a flat enumeration.
* `completion_exists` constructs a complete run even without any bounds.

These are theorems about this model. See the search contract for the mapping
to Rust, local arithmetic and relaxation obligations, and differential tests.
-/
namespace Bandori.Medley

/-- Reference traversal with no branches, warm start, budget or upper bounds. -/
def reference (r : Request) := scan r none (space r.pool)

theorem reference_spec (r) :
    Feasible r (reference r) ∧ ∀ p, Pick.Legal p r.pool → Beaten r (reference r) p := by
  obtain ⟨ok, winsAll⟩ := scan_spec (r := r) (inc := none) (xs := space r.pool)
    (by simp [Feasible]) (fun _ h => (space_iff ..).mp h)
  exact ⟨ok, fun p hp => winsAll p (.inr ((space_iff ..).mpr hp))⟩

def ranked (r : Request) (out : Option Pick) :=
  out.map fun p => (score r p, p.area, members r p)

theorem exhaustive_agreement {r cs out} (safe : Justified r cs (start r))
    (done : run r cs (start r) = .exact out) :
    ranked r out = ranked r (reference r) := by
  obtain ⟨legal, covers⟩ := dominates safe done
  obtain ⟨feasible, all⟩ := reference_spec r
  cases out with
  | none =>
    cases ref : reference r with
    | none => rfl
    | some b =>
      obtain ⟨_,eq,_⟩ := covers b (feasible b ref)
      contradiction
  | some a =>
    obtain ⟨b,ref,hb⟩ := all a (legal a rfl)
    obtain ⟨c,eq,hc⟩ := covers b (feasible b ref)
    cases eq
    obtain ⟨scoreEq,areaEq,membersEq⟩ := same_identity hc hb
    rw [ref]
    change some (score r a, a.area, members r a) = some (score r b, b.area, members r b)
    rw [scoreEq, areaEq, membersEq]

end Bandori.Medley
