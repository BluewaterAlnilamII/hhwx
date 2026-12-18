import Medley.Settlement
import Medley.Domain

namespace Bandori.Medley
open Bandori.Single
open Bandori.Single.Formations

/-- Finite integer-valued binary64 results represented by their integer
values. Do not commute or reassociate rounded additions. -/
structure Arithmetic where
  cast : Int → Int
  add : Int → Int → Int
  castMono : ∀ {a b}, a ≤ b → cast a ≤ cast b
  addMono : ∀ {a b c d}, a ≤ c → b ≤ d → add a b ≤ add c d

def Arithmetic.sum (op : Arithmetic) (a b c : Int) :=
  op.add (op.add (op.cast a) (op.cast b)) (op.cast c)

theorem Arithmetic.sum_mono (op : Arithmetic) {a b c x y z}
    (ha : a ≤ x) (hb : b ≤ y) (hc : c ≤ z) : op.sum a b c ≤ op.sum x y z :=
  op.addMono (op.addMono (op.castMono ha) (op.castMono hb)) (op.castMono hc)

structure Request where
  pool : Pool
  op : Arithmetic
  /-- Fixed slot incl. carried combo, ordered area IDs, ascending member IDs. -/
  data : Slot → Area → Team → Song

def chart (r : Request) (p : Pick) (s : Slot) :=
  r.data s p.area (p.team s).mergeSort

def placement (r : Request) (p : Pick) (s : Slot) := winner (chart r p s)

def points (r : Request) (p : Pick) (s : Slot) :=
  settled (chart r p s) (placement r p s)

def score (r : Request) (p : Pick) :=
  r.op.sum (points r p .first) (points r p .second) (points r p .third)

def direct (r : Request) (p : Pick) (seats : Slot → Order) :=
  let one := fun s => pathNotes (chart r p s) (seats s) / 1024
  r.op.sum (one .first) (one .second) (one .third)

theorem attained (r p) : score r p = direct r p (placement r p) := by
  simp only [score, points, settled, numerator_eq_notes, direct]

theorem optimal_seats (r p) (seats : Slot → Order) (h : ∀ s, Legal (seats s)) :
    direct r p seats ≤ score r p :=
  r.op.sum_mono (song_optimal _ (h .first)) (song_optimal _ (h .second))
    (song_optimal _ (h .third))

def displayed (r : Request) (p : Pick) (s : Slot) :=
  (placement r p s).map fun i => (p.team s).mergeSort[i]?.getD 0

private theorem seat_perm (xs : Order) (h : Legal xs) : xs.Perm (List.range 5) :=
  perm_of_distinct_subset h.2.2 (fun _ hm => List.mem_range.mpr (h.2.1 _ hm)) (by simpa using h.1)

theorem displayed_perm (r : Request) {p : Pick} (h : p.Legal r.pool) (s : Slot) :
    (displayed r p s).Perm (p.team s) := by
  have selected : Search.Selects r.pool.groups 5 (p.team s) := by
    cases s
    · exact h.2.1
    · exact h.2.2.1
    · exact h.2.2.2.1
  let ids := (p.team s).mergeSort
  let card := fun i : Nat => ids[i]?.getD 0
  have eq : (List.range 5).map card = ids := by
    apply List.ext_getElem (by simp [ids, Search.selects_length selected])
    intro i _ hi
    simp [card, List.getElem?_eq_getElem hi]
  have perm := (seat_perm _ (winner_spec (chart r p s)).1).map card
  rw [eq] at perm
  exact perm.trans (List.mergeSort_perm _ _)

/-- Flatten only fixed-width arrays. Area vectors can have different lengths. -/
def members (r : Request) (p : Pick) :=
  displayed r p .first ++ displayed r p .second ++ displayed r p .third

def precedes (r : Request) (a b : Pick) : Prop :=
  a.area ≤ b.area ∧ (a.area = b.area → members r a ≤ members r b)

def wins (r : Request) (a b : Pick) : Prop :=
  score r b ≤ score r a ∧ (score r a = score r b → precedes r a b)

instance (r a b) : Decidable (wins r a b) := by unfold wins precedes; infer_instance

local instance : Std.Total (fun i j : Nat => ¬ i < j) := ⟨by intros; omega⟩
local instance : Std.Irrefl (fun i j : Nat => i < j) := ⟨Nat.lt_irrefl⟩
local instance : Std.Asymm (fun i j : Nat => i < j) := ⟨by intros; omega⟩
local instance : Std.Antisymm (fun i j : Nat => ¬ i < j) := ⟨by intros; omega⟩
local instance : Trans (fun i j : Nat => ¬ i < j) (fun i j : Nat => ¬ i < j)
    (fun i j : Nat => ¬ i < j) := ⟨by intros; omega⟩

theorem wins_total (r a b) : wins r a b ∨ wins r b a := by
  rcases Int.lt_trichotomy (score r a) (score r b) with h | h | h
  · exact .inr ⟨Int.le_of_lt h, fun he => False.elim (by omega)⟩
  · by_cases he : a.area = b.area
    · rcases List.le_total (members r a) (members r b) with hm | hm
      · exact .inl ⟨by omega, fun _ => ⟨by rw [he]; exact List.le_refl _, fun _ => hm⟩⟩
      · exact .inr ⟨by omega, fun _ => ⟨by rw [he]; exact List.le_refl _, fun _ => hm⟩⟩
    · rcases List.le_total a.area b.area with ha | ha
      · exact .inl ⟨by omega, fun _ => ⟨ha, fun e => (he e).elim⟩⟩
      · exact .inr ⟨by omega, fun _ => ⟨ha, fun e => (he e.symm).elim⟩⟩
  · exact .inl ⟨Int.le_of_lt h, fun he => False.elim (by omega)⟩

theorem wins_refl (r a) : wins r a a := (wins_total r a a).elim id id

theorem wins_trans {r a b c} (h : wins r a b) (k : wins r b c) : wins r a c := by
  refine ⟨Int.le_trans k.1 h.1, ?_⟩
  intro eq
  have ha := h.1
  have hb := k.1
  obtain ⟨ab, x⟩ := h.2 (by omega)
  obtain ⟨bc, y⟩ := k.2 (by omega)
  refine ⟨List.le_trans ab bc, ?_⟩
  intro e
  have same := List.le_antisymm ab (by rw [e]; exact bc)
  exact List.le_trans (x same) (y (same.symm.trans e))

theorem same_identity {r a b} (h : wins r a b) (k : wins r b a) :
    score r a = score r b ∧ a.area = b.area ∧ members r a = members r b := by
  have eq := Int.le_antisymm k.1 h.1
  have ab := h.2 eq
  have ba := k.2 eq.symm
  have e := List.le_antisymm ab.1 ba.1
  exact ⟨eq, e, List.le_antisymm (ab.2 e) (ba.2 e.symm)⟩

end Bandori.Medley
