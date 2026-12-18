import Medley.Bounds
import Medley.Joint

namespace Bandori.Medley
open Joint

def estimate (finish : Nat → Int) : Option Nat → Hint
  | some w => .upper (finish w)
  | none => .impossible

def MonotoneFinish (finish : Nat → Int) := ∀ a b, a ≤ b → finish a ≤ finish b

private theorem estimate_covers {v w cell f} (mono : MonotoneFinish f)
    (h : Covers w cell) (le : v ≤ f w) : (estimate f cell).covers v := by
  obtain ⟨m,rfl,hm⟩ := h
  exact Int.le_trans le (mono _ _ hm)

/-- Evidence is local to a block, including blocks defined by one rejected
destination. The DP premises concern the embedding of a real completion
in the relaxation, never the computed maximum, the incumbent or optimality. -/
inductive Evidence (r : Request) : Block → Hint → Prop where
  | unknown (b) : Evidence r b .unknown
  | empty {b : Block} (no : ∀ p, ¬ b.contains r.pool p) : Evidence r b .impossible
  | songs {b : Block} {u : Slot → Int}
      (localHi : ∀ p, b.contains r.pool p → ∀ s,
        numerator (chart r p s) (placement r p s) ≤ 1024 * u s + 1023) :
      Evidence r b (individualHint r u)
  | joint {b : Block} {add gs x y f} (up : Up add) (mono : MonotoneFinish f)
      (embedding : ∀ p, b.contains r.pool p →
        ∃ w, Path gs x y w ∧ score r p ≤ f w) :
      Evidence r b (estimate f (whole add gs x y))
  | conditional {b : Block} {add pre mid post x y f} (up : Up add) (mono : MonotoneFinish f)
      (embedding : ∀ p, b.contains r.pool p → ∃ (e : Edge) (a v c : Nat),
        Path pre x e.src a ∧ e ∈ mid ∧ v ≤ e.weight ∧ Path post e.dst y c ∧
        score r p ≤ f (a + v + c)) :
      Evidence r b (estimate f (through add pre post mid x y))
  | alternatives {b : Block} {h : Hint} (parts : List Block) (hint : Block → Hint)
      (cover : ∀ p, b.contains r.pool p → ∃ c ∈ parts, c.contains r.pool p)
      (localHi : ∀ c ∈ parts, Evidence r c (hint c))
      (aggregate : ∀ c ∈ parts, ∀ v, (hint c).covers v → h.covers v) : Evidence r b h
  | inheritFrom {b c : Block} {h} (parent : Evidence r b h)
      (shrink : ∀ p, c.contains r.pool p → b.contains r.pool p) : Evidence r c h
  | tighten {b i j} (left : Evidence r b i) (right : Evidence r b j) :
      Evidence r b (i.tighten j)

theorem Evidence.sound {r b h} (e : Evidence r b h) : Encloses r b h := by
  induction e with
  | unknown => exact fun _ _ => True.intro
  | empty no => exact fun p hp => (no p hp).elim
  | songs h => exact individual_encloses h
  | joint up mono embed =>
    intro p hp
    obtain ⟨_, path, hs⟩ := embed p hp
    exact estimate_covers mono (whole_ge up path) hs
  | conditional up mono embed =>
    intro p hp
    obtain ⟨_, _, _, _, hl, mem, hi, hr, hs⟩ := embed p hp
    exact estimate_covers mono (through_ge up hl mem hi hr) hs
  | alternatives _ _ cover _ aggregate ih =>
    intro p hp
    obtain ⟨c,mem,hc⟩ := cover p hp
    exact aggregate c mem _ (ih c mem p hc)
  | inheritFrom _ sub ih => exact inherit_bound sub ih
  | tighten _ _ left right =>
    exact fun p hp => (tighten_iff ..).mpr ⟨left p hp, right p hp⟩

/-- A sufficient per-song certificate from the five marginal columns. -/
structure SeatCeiling (s : Song) (p : List Nat) (u : Int) where
  base : Int
  encore : Int
  extra : Int
  cap : Nat → Nat → Int
  price : Nat → Int
  ordinary : Nat → Int
  perOrder : ∀ ow ∈ Single.Formations.distribution,
    Single.Scoring.perOrderScore (solo s) (center p) (ow.1.map fun i => p[i]?.getD 0) ≤
      base + encore + Upper.perDraw cap ow.1
  normal : ∀ i ∈ [0,1,3,4], max 0 (Upper.charges cap i - price i) ≤ ordinary i
  leader : max 0 (Upper.charges cap 2 + 1024 * encore - ordinary 2) ≤ extra
  settled : 1024 * base + Single.Formations.total price [0,1,3,4] +
    Single.Formations.total ordinary (List.range 5) + extra ≤ 1024 * u + 1023

theorem from_seats {r : Request} {b : Block} {u : Slot → Int}
    (localHi : ∀ p, b.contains r.pool p → ∀ s,
      SeatCeiling (chart r p s) (placement r p s) (u s)) :
    Evidence r b (individualHint r u) := by
  apply Evidence.songs
  intro p hp s
  let c := localHi p hp s
  exact Int.le_trans (Upper.marginals _ _ _ _ _ c.perOrder)
    (Int.le_trans (Upper.prices _ _ _ _ _ _ c.normal c.leader) c.settled)

def Block.unused (b : Block) (i : Nat) :=
  let skip := fun xs : Team => !(xs.contains i)
  ((b.test .first skip).test .second skip).test .third skip

def Block.require (b : Block) (i : Nat) : Block := { b with required := i :: b.required }

theorem unused_iff (b : Block) (i r p) :
    (b.unused i).contains r p ↔ b.contains r p ∧ i ∉ p.cards := by
  simp [Block.unused, test_iff, Pick.team, Pick.cards, and_assoc]

theorem require_iff (b : Block) (i r p) :
    (b.require i).contains r p ↔ b.contains r p ∧ i ∈ p.cards := by
  simp [Block.require, Block.contains, and_assoc, and_comm, and_left_comm]

/-- A card's unused option is a property of all three rows. A proof about
one destination alone cannot justify removing unused. -/
theorem require_safe {r b i h} (inc) (e : Evidence r (Block.unused b i) h)
    (hc : cut r inc h) {p} (hp : b.contains r.pool p) :
    Beaten r inc p ∨ (b.require i).contains r.pool p := by
  by_cases hmem : i ∈ p.cards
  · exact .inr ((require_iff ..).mpr ⟨hp,hmem⟩)
  · exact .inl (cut_safe hc (e.sound p ((unused_iff ..).mpr ⟨hp,hmem⟩)))

end Bandori.Medley
