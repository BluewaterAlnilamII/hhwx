import Medley.Settlement

namespace Bandori.Medley
open Bandori.Single
open Bandori.Single.Formations
open Bandori.Single.Scoring

/-- Range of a signed total. Intermediate prefixes obey the same bound. -/
theorem sum_range {xs : List α} (f : α → Int) (u m : Int) (pos : 0 ≤ u)
    (len : (xs.length : Int) ≤ m)
    (term : ∀ x ∈ xs, -u ≤ f x ∧ f x ≤ u) :
    -(m*u) ≤ total f xs ∧ total f xs ≤ m*u := by
  have scaled (ys : List α) (h : ∀ x ∈ ys, -u ≤ f x ∧ f x ≤ u) :
      -((ys.length : Int)*u) ≤ total f ys ∧ total f ys ≤ (ys.length : Int)*u := by
    induction ys with
    | nil => simp [total]
    | cons y ys ih =>
      have hy := h y (by simp)
      have ht := ih (fun x hx => h x (List.mem_cons_of_mem y hx))
      simp only [total, List.length_cons, Int.natCast_succ, Int.add_mul, Int.one_mul]
      omega
  have := Int.mul_le_mul_of_nonneg_right len pos
  have := scaled xs term
  omega

theorem signed_accumulator : 1024 * (7 * ((2^32-1 : Int) * (2^32-1))) < 2^77 ∧
    (2: Int)^77 < 2^127 := by decide

private def limit : Int := 2^32 - 1

/-- Even with signed extra scores, every admitted v6 numerator fits in
signed i128. The increment premise applies to covered notes of reachable windows. -/
theorem numerator_range (s : Bandori.Medley.Song) (p : Order)
    (len : (s.notes.length : Int) ≤ 2^32 - 1)
    (base : ∀ n ∈ s.notes, 0 ≤ s.base (center p) n ∧ s.base (center p) n ≤ 2^32 - 1)
    (increment : ∀ o ∈ paths 5, ∀ w ∈ windows (solo s) (center p)
        (o.map fun i => p[i]?.getD 0), ∀ n ∈ s.notes, covered w n → ∀ k,
        -(2^32 - 1) ≤ s.extra w.skill (k+1) n (s.base (center p) n) ∧
        s.extra w.skill (k+1) n (s.base (center p) n) ≤ 2^32 - 1) :
    -(2^77) < numerator s p ∧ numerator s p < 2^77 := by
  have b := sum_range (xs := s.notes) (s.base (center p)) limit limit (by decide) len
    (fun n hn => ⟨by have := (base n hn).1; unfold limit; omega, (base n hn).2⟩)
  have row (w : Window Nat)
      (hw : ∀ n ∈ s.notes, covered w n → ∀ k, -limit ≤ s.extra w.skill (k+1) n (s.base (center p) n) ∧
        s.extra w.skill (k+1) n (s.base (center p) n) ≤ limit) :
      -(limit*limit) ≤ windowExtra (solo s) (center p) w 0 s.notes ∧
      windowExtra (solo s) (center p) w 0 s.notes ≤ limit*limit := by
    have bounded (ns : List Note) (sub : ns ⊆ s.notes) (k : Nat) :
        -((ns.length : Int) * limit) ≤ windowExtra (solo s) (center p) w k ns ∧
        windowExtra (solo s) (center p) w k ns ≤ (ns.length : Int) * limit := by
      induction ns generalizing k with
      | nil => simp [windowExtra]
      | cons n ns ih =>
        have step := ih (fun _ hn => sub (.tail _ hn))
        simp only [windowExtra, List.length_cons, Int.natCast_succ, Int.add_mul, Int.one_mul]
        split
        · rename_i hit
          have inc := hw n (sub (.head _)) hit k
          have := step (k+1)
          simp only [solo] at *
          omega
        · have := step k
          have : 0 ≤ limit := by decide
          omega
    have := bounded s.notes (fun _ h => h) 0
    have := Int.mul_le_mul_of_nonneg_right (show (s.notes.length : Int) ≤ limit from len)
      (show 0 ≤ limit by decide)
    omega
  have per (o) (ho : o ∈ paths 5) :
      -(7 * (limit*limit)) ≤ perOrderScore (solo s) (center p) (o.map fun i => p[i]?.getD 0) ∧
      perOrderScore (solo s) (center p) (o.map fun i => p[i]?.getD 0) ≤ 7 * (limit*limit) := by
    have h := sum_range (xs := windows (solo s) (center p) (o.map fun i => p[i]?.getD 0))
      (fun w => windowExtra (solo s) (center p) w 0 s.notes) (limit*limit) 6
      (by decide) (by rw [six_windows]; decide) (fun w hw => row w (increment o ho w hw))
    unfold perOrderScore windowScore
    simp only [solo] at h ⊢
    omega
  have all := sum_range (xs := paths 5)
    (fun o => perOrderScore (solo s) (center p) (o.map fun i => p[i]?.getD 0))
    (7*(limit*limit)) 1024 (by decide) (by rw [random_path_count]; decide) per
  unfold numerator distribution
  rw [weighted_counts]
  unfold limit at all
  have := signed_accumulator.1
  omega

end Bandori.Medley
