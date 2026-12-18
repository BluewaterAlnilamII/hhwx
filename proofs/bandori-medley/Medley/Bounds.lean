import Bounds
import Medley.Branches

/-! Exact inequalities in common integer units. Choosing a common unit
clears positive dyadic denominators. Directed arithmetic and how Rust builds
the envelopes are separate implementation obligations. -/
namespace Bandori.Medley
open Bandori.Single
open Bandori.Single.Formations

namespace Upper

/-- A covering interval cannot reduce the growth ordinal. -/
theorem growth {w u : Scoring.Window Nat}
    (sub : ∀ n, Scoring.covered w n → Scoring.covered u n) (past : List Scoring.Note) :
    Scoring.earlier w past ≤ Scoring.earlier u past := by
  induction past with
  | nil => exact Nat.le_refl _
  | cons n ns ih =>
    cases h : Scoring.covered w n
    · simp only [Scoring.earlier, h, Bool.false_eq_true, if_false]
      split <;> omega
    · simpa [Scoring.earlier, h, sub n h] using ih

/-- Applies also to capped growth. The larger interval may cover extra notes,
so its own contributions must be nonnegative. -/
theorem growth_window (s t : Song) (l : Nat) (w u : Scoring.Window Nat)
    (cover : ∀ n, Scoring.covered w n → Scoring.covered u n)
    (pos : ∀ n k, 0 ≤ t.extra u.skill k n (t.base l n))
    (mono : ∀ n i j, i ≤ j → s.extra w.skill i n (s.base l n) ≤ t.extra u.skill j n (t.base l n))
    (past : List Scoring.Note) (n : Scoring.Note) :
    Scoring.extraAt s l w past n ≤ Scoring.extraAt t l u past n := by
  unfold Scoring.extraAt
  by_cases h : Scoring.covered w n
  · rw [if_pos h, if_pos (cover n h)]
    exact mono _ _ _ (Nat.succ_le_succ (growth cover past))
  · rw [if_neg h]
    split
    · exact pos _ _
    · exact Int.le_refl _

private theorem swap (xs ys : List Nat) (f : Nat → Nat → Int) :
    total (fun x => total (f x) ys) xs = total (fun y => total (fun x => f x y) xs) ys := by
  induction xs with
  | nil =>
    induction ys with
    | nil => rfl
    | cons y ys ih => simpa [total] using ih
  | cons x xs ih =>
    rw [total, ih]
    clear ih
    induction ys with
    | nil => simp [total]
    | cons y ys ih => simp only [total] at *; omega

def charges (cap : Nat → Nat → Int) (seat : Nat) :=
  total (fun w => weightAt w seat * cap w seat) (List.range 5)

def perDraw (cap : Nat → Nat → Int) (o : Order) :=
  total (fun w => total (fun seat => if o[w]? = some seat then cap w seat else 0)
    (List.range 5)) (List.range 5)

/-- A queued order need only be bounded locally. No independence of
overlapping *possible* intervals is required. The encore belongs to center. -/
theorem marginals (s : Song) (p : Order) (base encore : Int) (cap : Nat → Nat → Int)
    (localHi : ∀ ow ∈ distribution, Scoring.perOrderScore (solo s) (center p)
      (ow.1.map fun i => p[i]?.getD 0) ≤ base + encore + perDraw cap ow.1) :
    numerator s p ≤ 1024 * (base + encore) + total (charges cap) (List.range 5) := by
  have le : numerator s p ≤ weighted (fun o => base + encore + perDraw cap o) distribution :=
    total_le fun ow h => Int.mul_le_mul_of_nonneg_left (localHi ow h) (Int.ofNat_zero_le ow.2)
  have eq : weighted (perDraw cap) distribution = total (charges cap) (List.range 5) :=
    (fixed_window_numerator cap).trans (swap _ _ (fun w i => weightAt w i * cap w i))
  rw [weighted_add, weighted_constant, eq] at le
  exact le

/-- Ordinary atoms enclose the positive part after subtracting a common
price. Only one seat is charged the leader increment. -/
theorem prices (cap : Nat → Nat → Int) (base encore extra : Int) (price ordinary : Nat → Int)
    (ord : ∀ i ∈ [0,1,3,4], max 0 (charges cap i - price i) ≤ ordinary i)
    (lead : max 0 (charges cap 2 + 1024 * encore - ordinary 2) ≤ extra) :
    1024 * (base + encore) + total (charges cap) (List.range 5) ≤
    1024 * base + total price [0,1,3,4] + total ordinary (List.range 5) + extra := by
  have h0 := ord 0 (by simp)
  have h1 := ord 1 (by simp)
  have h3 := ord 3 (by simp)
  have h4 := ord 4 (by simp)
  rw [show List.range 5 = [0,1,2,3,4] from rfl]
  simp only [total]
  omega

theorem individual {groups k bin weight m a b p c}
    (h : Bounds.Completion groups k 1 bin weight)
    (term : a*a*p + b*b*c ≤ weight)
    (cell : Bounds.suffix groups k 1 bin = some m) :
    4 * (a*b) * (a*b) * (p*c) ≤ m*m := by
  have hs := Bounds.suffix_covers h
  rw [cell] at hs
  exact Bounds.correlated_product _ _ _ _ _ (Nat.le_trans term hs)

/-- Chord through the two directed endpoints, with the offset kept on
the left to avoid truncated subtraction. -/
theorem chord {l x m : Nat} (lo : l ≤ x) (hi : x ≤ m) :
    x*x + l*m ≤ (l+m)*x := by
  have h := Nat.mul_le_mul_left (x-l) hi
  rw [Nat.sub_mul, Nat.sub_mul] at h
  rw [Nat.add_mul, Nat.mul_comm m x]
  have := Nat.mul_le_mul_right m lo
  have := Nat.mul_le_mul_right x lo
  omega

theorem joint_product (p₀ k₀ p k a b l m : Nat)
    (lo : l ≤ a*a*p + b*b*k) (hi : a*a*p + b*b*k ≤ m) :
    4*(a*b)*(a*b)*((p₀+p)*(k₀+k)) + l*m ≤
    4*(a*b)*(a*b)*(p₀*k₀ + p₀*k + p*k₀) + (l+m)*(a*a*p + b*b*k) := by
  have h := Nat.le_trans
    (Nat.add_le_add_right (Bounds.correlated_product a b p k _ (Nat.le_refl _)) (l*m))
    (chord lo hi)
  rw [Nat.add_mul p₀, Nat.mul_add p₀, Nat.mul_add p, ← Nat.add_assoc, Nat.mul_add _ _ (p*k),
    Nat.add_assoc _ (_ * (p*k)) (l*m)]
  exact Nat.add_le_add_left h _

end Upper

def individualHint (r : Request) (u : Slot → Int) : Hint :=
  .upper (r.op.sum (u .first) (u .second) (u .third))

/-- Applies to settled rows, or to optimistic numerator bounds before floor. -/
theorem individual_encloses {r : Request} {b : Block} {u : Slot → Int}
    (bound : ∀ p, b.contains r.pool p → ∀ s,
      numerator (chart r p s) (placement r p s) ≤ 1024 * u s + 1023) :
    Encloses r b (individualHint r u) := by
  intro p hp
  have le (s) : points r p s ≤ u s := by
    have := bound p hp s
    unfold points settled
    omega
  exact r.op.sum_mono (le .first) (le .second) (le .third)

end Bandori.Medley
