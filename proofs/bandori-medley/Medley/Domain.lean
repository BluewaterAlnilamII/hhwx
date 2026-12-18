import Search

/-! Exact card and area domains. A group contains just the eligible instances
of one character. Physical IDs, including temporary ones, are globally unique. -/
namespace Bandori.Medley
open Bandori.Single.Search

abbrev Team := List Nat
abbrev Area := List Nat
abbrev Groups := List (List Nat)

inductive Slot where | first | second | third
  deriving DecidableEq, Repr

structure Pool where
  areas : List Area
  groups : Groups

structure Pick where
  area : Area
  a : Team
  b : Team
  c : Team
  deriving DecidableEq, Repr

def Pick.team (p : Pick) : Slot → Team
  | .first => p.a
  | .second => p.b
  | .third => p.c

def Pick.cards (p : Pick) := p.a ++ p.b ++ p.c

/-- No character test across songs. Only the physical IDs are disjoint. -/
def separate (x y : Team) : Bool := x.all fun i => !(y.contains i)

theorem separate_iff (x y : Team) :
    separate x y = true ↔ ∀ i ∈ x, i ∉ y := by simp [separate]

def Pick.Legal (p : Pick) (r : Pool) : Prop :=
  p.area ∈ r.areas ∧ Selects r.groups 5 p.a ∧ Selects r.groups 5 p.b ∧
  Selects r.groups 5 p.c ∧ separate p.a p.b ∧ separate p.a p.c ∧ separate p.b p.c

/-- Increasing character prefix. A taken group cannot recur in the same row. -/
def rows : Groups → Nat → List Team
  | _, 0 => [[]]
  | [], _+1 => []
  | g :: gs, k+1 => rows gs (k+1) ++ g.flatMap fun i => (rows gs k).map (i :: ·)

theorem rows_iff (gs k xs) : xs ∈ rows gs k ↔ Selects gs k xs := by
  induction gs generalizing k xs with
  | nil =>
    cases k with
    | zero =>
      simp only [rows, List.mem_singleton]
      exact ⟨fun h => h.symm ▸ selects_empty _, selects_zero⟩
    | succ k => exact ⟨by simp [rows], fun h => by cases h⟩
  | cons g gs ih =>
    cases k with
    | zero =>
      simp only [rows, List.mem_singleton]
      exact ⟨fun h => h.symm ▸ selects_empty _, selects_zero⟩
    | succ k =>
      simp only [rows, List.mem_append, List.mem_flatMap, List.mem_map, ih]
      constructor
      · rintro (skip | ⟨i, hi, rest, ht, rfl⟩)
        · exact .skip skip
        · exact .take hi ht
      · intro h
        cases h with
        | skip hs => exact Or.inl hs
        | take hi hs => exact Or.inr ⟨_, hi, _, hs, rfl⟩

/-- An owner restriction, a required character or a prefix can be tested
on one row. Removing the unused destination is a cross-row condition. -/
structure Block where
  area : Area
  accept : Slot → Team → Bool
  required : List Nat

def Block.contains (b : Block) (r : Pool) (p : Pick) : Prop :=
  p.Legal r ∧ p.area = b.area ∧ b.accept .first p.a ∧ b.accept .second p.b ∧
  b.accept .third p.c ∧ ∀ i ∈ b.required, i ∈ p.cards

def Block.root (q : Area) : Block := ⟨q, fun _ _ => true, []⟩

theorem root_iff (q r p) : (Block.root q).contains r p ↔ p.Legal r ∧ p.area = q := by
  simp [Block.root, Block.contains]

def Block.allowed (b : Block) (gs : Groups) (s : Slot) :=
  (rows gs 5).filter (b.accept s)

def Block.compatible (b : Block) (x y z : Team) :=
  separate x z && separate y z && b.required.all (fun i => decide (i ∈ x ++ y ++ z))

/-- The indexed slot is written last. Intersect the two non-overlap masks
with the postings of each still missing required instance. -/
def Block.indexed (b : Block) (x y z : Team) :=
  separate x z && separate y z &&
    (b.required.filter fun i => decide (i ∉ x ++ y)).all (fun i => decide (i ∈ z))

theorem indexed_iff (b : Block) (x y z) :
    b.indexed x y z = true ↔ b.compatible x y z = true := by
  simp only [Block.indexed, Block.compatible, Bool.and_eq_true, List.all_eq_true,
    List.mem_filter, decide_eq_true_eq, and_congr_right_iff]
  intro _
  constructor
  · intro h i hi
    by_cases hxy : i ∈ x ++ y
    · exact List.mem_append_left _ hxy
    · exact List.mem_append_right _ (h i ⟨hi, hxy⟩)
  · rintro h i ⟨hi, hxy⟩
    exact (List.mem_append.mp (h i hi)).resolve_left hxy

def Block.join (b : Block) (gs : Groups) (useIndex : Bool) : List Pick :=
  (b.allowed gs .first).flatMap fun x =>
    (b.allowed gs .second).flatMap fun y =>
      if separate x y then
        ((b.allowed gs .third).filter fun z =>
          if useIndex then b.indexed x y z else b.compatible x y z).map (Pick.mk b.area x y)
      else []

theorem join_iff (b : Block) (r : Pool) (q : b.area ∈ r.areas) (indexed : Bool) (p : Pick) :
    p ∈ b.join r.groups indexed ↔ b.contains r p := by
  have compat (x y z) :
      (if indexed then b.indexed x y z else b.compatible x y z) = true ↔
        b.compatible x y z = true := by cases indexed <;> simp [indexed_iff]
  simp only [Block.join, List.mem_flatMap, Block.allowed, List.mem_filter, rows_iff]
  constructor
  · rintro ⟨x, ⟨hx, ax⟩, y, ⟨hy, ay⟩, hp⟩
    split at hp
    · rename_i hxy
      obtain ⟨z, hz, rfl⟩ := List.mem_map.mp hp
      obtain ⟨hz, hc⟩ := List.mem_filter.mp hz
      obtain ⟨hz, az⟩ := List.mem_filter.mp hz
      have hr := (compat x y z).mp hc
      simp only [Block.compatible, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hr
      obtain ⟨⟨hxz, hyz⟩, req⟩ := hr
      exact ⟨⟨q, hx, hy, (rows_iff _ _ _).mp hz, hxy, hxz, hyz⟩, rfl,
        ax, ay, az, req⟩
    · contradiction
  · obtain ⟨q', x, y, z⟩ := p
    rintro ⟨⟨_, hx, hy, hz, hxy, hxz, hyz⟩, eq, ax, ay, az, req⟩
    change q' = b.area at eq
    subst q'
    refine ⟨x, ⟨hx, ax⟩, y, ⟨hy, ay⟩, ?_⟩
    change separate x y = true at hxy
    rw [if_pos hxy]
    apply List.mem_map.mpr
    refine ⟨z, List.mem_filter.mpr ⟨List.mem_filter.mpr ⟨(rows_iff _ _ _).mpr hz, az⟩,
      (compat x y z).mpr ?_⟩, rfl⟩
    simp only [Block.compatible, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq]
    exact ⟨⟨hxz, hyz⟩, req⟩

def space (r : Pool) := r.areas.flatMap fun q => (Block.root q).join r.groups false

theorem space_iff (r : Pool) (p : Pick) : p ∈ space r ↔ p.Legal r := by
  constructor
  · intro h
    obtain ⟨_, hq, hm⟩ := List.mem_flatMap.mp h
    exact ((join_iff _ r hq _ _).mp hm).1
  · intro h
    exact List.mem_flatMap.mpr ⟨p.area, h.1, (join_iff _ r h.1 _ _).mpr
      ((root_iff _ _ _).mpr ⟨h, rfl⟩)⟩

theorem no_assignment (r : Pool) : space r = [] ↔ ¬ ∃ p : Pick, p.Legal r := by
  simp only [← space_iff]
  cases space r <;> simp

end Bandori.Medley
