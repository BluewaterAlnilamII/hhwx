import Medley.Stack

/-! A script records traversal choices, not candidate scores. Scores, cuts,
incumbent changes and terminal status are computed by the model. -/
namespace Bandori.Medley
open Bandori.Single.Formations

inductive Outcome where
  | exact (best : Option Pick)
  | incomplete (soFar : Option Pick)

def run (r : Request) : List Command → State → Outcome
  | .stop :: _, st => .incomplete st.inc
  | [], ⟨inc, []⟩ => .exact inc
  | [], ⟨inc, _ :: _⟩ => .incomplete inc
  | _ :: _, ⟨inc, []⟩ => .exact inc
  | c :: cs, ⟨inc, b :: bs⟩ => run r cs (step r b bs inc c)

/-- Only operations actually reached require evidence. -/
def Justified (r : Request) : List Command → State → Prop
  | [], _ => True
  | .stop :: _, _ => True
  | _ :: _, ⟨_, []⟩ => True
  | c :: cs, ⟨inc, b :: bs⟩ => Safe r b c ∧ Justified r cs (step r b bs inc c)

theorem stopped (r cs st) : run r (.stop :: cs) st = .incomplete st.inc := by
  obtain ⟨_, _ | _⟩ := st <;> rfl

theorem unfinished (r inc b bs) :
    run r [] ⟨inc, b :: bs⟩ = .incomplete inc := rfl

theorem drained {r cs st result} (inv : Invariant r st)
    (safe : Justified r cs st) (done : run r cs st = .exact result) :
    Invariant r ⟨result, []⟩ := by
  induction cs generalizing st with
  | nil =>
    obtain ⟨inc, _ | ⟨b, bs⟩⟩ := st
    · simp [run] at done
      cases done
      exact inv
    · contradiction
  | cons c cs ih =>
    obtain ⟨inc, _ | ⟨b, bs⟩⟩ := st
    · cases c <;> simp [run] at done <;> cases done <;> exact inv
    · cases c <;> first | contradiction | exact ih (step_safe inv safe.1) safe.2 done

theorem dominates {r cs out} (safe : Justified r cs (start r))
    (done : run r cs (start r) = .exact out) :
    Feasible r out ∧ ∀ p, Pick.Legal p r.pool → Beaten r out p := by
  have inv := drained (initial r) safe done
  exact ⟨inv.legal, fun p hp => (inv.pending p hp).resolve_right (by simp [Live])⟩

/-- In particular no proof about the branch visitation order, incumbent
quality, cache hit rate or the contents of a diagnostic list is needed. -/
theorem medley_exact {r cs a} (safe : Justified r cs (start r))
    (done : run r cs (start r) = .exact (some a)) :
    a.Legal r.pool ∧
    (∀ s, Legal (placement r a s) ∧ (displayed r a s).Perm (a.team s)) ∧
    score r a = direct r a (placement r a) ∧
    (∀ p, Pick.Legal p r.pool → ∀ seats : Slot → Order, (∀ s, Legal (seats s)) →
      direct r p seats ≤ score r a) ∧
    (∀ p, Pick.Legal p r.pool → score r p = score r a → precedes r a p) := by
  obtain ⟨legal, all⟩ := dominates safe done
  have ha := legal a rfl
  have win (p) (hp : Pick.Legal p r.pool) : wins r a p := by
    obtain ⟨_, eq, h⟩ := all p hp
    cases eq
    exact h
  exact ⟨ha, fun s => ⟨(winner_spec _).1, displayed_perm _ ha s⟩, attained r a,
    fun p hp seats hs => Int.le_trans (optimal_seats r p seats hs) (win p hp).1,
    fun p hp eq => (win p hp).2 eq.symm⟩

theorem medley_exact_none {r cs out} (safe : Justified r cs (start r))
    (done : run r cs (start r) = .exact out) :
    out = none ↔ ¬ ∃ p : Pick, p.Legal r.pool := by
  obtain ⟨leg, all⟩ := dominates safe done
  constructor
  · rintro rfl ⟨p, hp⟩
    obtain ⟨a, h, _⟩ := all p hp
    contradiction
  · intro hn
    cases out with
    | none => rfl
    | some a => exact (hn ⟨a, leg a rfl⟩).elim

/-- Equality of all externally ranked fields, even across different memory
budgets, feasible probes, partitions, row orders and local join strategies. -/
theorem exact_agrees {r xs ys a b}
    (sx : Justified r xs (start r)) (sy : Justified r ys (start r))
    (hx : run r xs (start r) = .exact (some a)) (hy : run r ys (start r) = .exact (some b)) :
    score r a = score r b ∧ a.area = b.area ∧ members r a = members r b := by
  obtain ⟨ax, x⟩ := dominates sx hx
  obtain ⟨by', y⟩ := dominates sy hy
  obtain ⟨_, h, hab⟩ := x b (by' b rfl)
  obtain ⟨_, k, hba⟩ := y a (ax a rfl)
  cases h
  cases k
  exact same_identity hab hba

/-- Constructive fallback. Exhaustive row closure needs no bound assumptions. -/
theorem exhaust (r : Request) (index : Bool) (bs : List Block) (inc : Option Pick) :
    let cs := List.replicate bs.length (Command.close index)
    Justified r cs ⟨inc,bs⟩ ∧ ∃ out, run r cs ⟨inc,bs⟩ = .exact out := by
  induction bs generalizing inc with
  | nil => exact ⟨True.intro, inc, rfl⟩
  | cons b bs ih =>
    simp only [List.length_cons, List.replicate_succ, Justified, Safe, true_and, run, step]
    exact ih _

theorem completion_exists (r : Request) (index : Bool) :
    ∃ cs out, Justified r cs (start r) ∧ run r cs (start r) = .exact out := by
  obtain ⟨h, out, eq⟩ := exhaust r index (start r).todo (start r).inc
  exact ⟨_, out, h, eq⟩

end Bandori.Medley
