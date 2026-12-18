import Medley.Settlement

namespace Bandori.Medley
open Bandori.Single
open Bandori.Single.Formations

/-- Local premise for using a matrix instead of queued order evaluation.
Only reachable draws and the active leader must match. -/
def DrawModel (s : Song) (l : Nat) (base : Int) (bonus : Order → Order → Int) :=
  ∀ p, Legal p → center p = l → ∀ ow ∈ distribution,
    Scoring.perOrderScore (solo s) (center p) (ow.1.map fun i => p[i]?.getD 0) =
      base + bonus p ow.1

def MatrixModel (s : Song) (l : Nat) (base : Int) (m : Nat → Nat → Int) :=
  ∀ p, Legal p → center p = l → numerator s p = 1024 * base + (scoreOrder m 0 p).value

private theorem weighted_eq (hist : Histogram) (f g : Order → Int)
    (localEq : ∀ ow ∈ hist, f ow.1 = g ow.1) : weighted f hist = weighted g hist := by
  induction hist with
  | nil => rfl
  | cons a xs ih =>
    have h := ih (fun ow hw => localEq ow (.tail _ hw))
    simp only [weighted, total, localEq a (.head _)] at *
    rw [h]

private theorem represented {s l base bonus m} (fit : DrawModel s l base bonus)
    (eq : ∀ p, (scoreOrder m 0 p).value = total (bonus p) (paths 5)) :
    MatrixModel s l base m := by
  intro p hp hl
  have h : numerator s p = weighted (fun o => base + bonus p o) distribution := by
    exact weighted_eq distribution
      (fun o => Scoring.perOrderScore (solo s) (center p) (o.map fun i => p[i]?.getD 0))
      (fun o => base + bonus p o) (fit p hp hl)
  rw [h, weighted_add, weighted_constant, distribution, weighted_counts, eq]

theorem fixed_model {s l base window encore}
    (fit : DrawModel s l base (fun p o => fixedOrderScore window encore o 0 p)) :
    MatrixModel s l base (marginalEntry window encore) :=
  represented fit (fixed_assignment_equals_paths window encore 0)

theorem delayed_model {s l base window last}
    (fit : DrawModel s l base (fun p o => delayedEncoreOrderScore window last o 0 p)) :
    MatrixModel s l base (delayedEncoreEntry window last) :=
  represented fit (delayed_encore_assignment_equals_paths window last 0)

private theorem same_word {a b : Order} (len : a.length = b.length)
    (ha : ∀ i ∈ a, i < 5) (hb : ∀ i ∈ b, i < 5) (key : wordKey a = wordKey b) : a = b := by
  induction a generalizing b with
  | nil => exact (List.length_eq_zero_iff.mp len.symm).symm
  | cons i a ih =>
    cases b with
    | nil => contradiction
    | cons j b =>
      simp only [List.length_cons, Nat.succ.injEq] at len
      have ta := fun x (hx : x ∈ a) => ha x (.tail _ hx)
      have tb := fun x (hx : x ∈ b) => hb x (.tail _ hx)
      rcases Nat.lt_trichotomy i j with h | h | h
      · have := wordKey_first_difference i j a b len ta h
        omega
      · subst j
        simp only [wordKey, len, Nat.add_left_cancel_iff] at key
        rw [ih len ta tb key]
      · have := wordKey_first_difference j i b a len.symm tb h
        omega

/-- A per-leader matrix result is identical to the winner over the original
queued order objective. This includes ties before the song floor. -/
theorem assignment_agrees {s l base m a} (model : MatrixModel s l base m)
    (ha : a ∈ suffixAssignment m (· == l) 5 0 (List.range 5)) :
    forLeader s l = some a.order := by
  obtain ⟨la, ea, opt⟩ := solo_assignment_winner _ _ _ ha
  cases h : forLeader s l with
  | none =>
    have hm := (mem_solo (· == l) a.order).mpr ⟨la,ea⟩
    rw [(best_none _ _ _).mp h] at hm
    contradiction
  | some p =>
    obtain ⟨lp, ep, high⟩ := best_solo _ _ _ _ h
    have x := high a.order la ea
    have y := opt p lp ep
    obtain ⟨v, k⟩ := assignment_fields ha
    unfold AtLeast at x y
    rw [v, k, scoreOrder_key] at y
    rw [model _ lp (eq_of_beq ep), model _ la (eq_of_beq ea)] at x
    exact congrArg some (same_word (lp.1.trans la.1.symm) lp.2.1 la.2.1 (by omega))

end Bandori.Medley
