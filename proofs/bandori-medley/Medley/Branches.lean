import Medley.Ranking

/-! Local search operations. Subproblems denote sets of completions. Keeping
the untouched siblings on the stack models restoring the parent checkpoint. -/
namespace Bandori.Medley

def Block.test (b : Block) (s : Slot) (f : Team → Bool) : Block :=
  { b with accept := fun t xs => b.accept t xs && if t = s then f xs else true }

theorem test_iff (b r p s f) :
    (Block.test b s f).contains r p ↔ b.contains r p ∧ f (p.team s) := by
  cases s <;> simp [Block.test, Block.contains, Pick.team, and_assoc, and_left_comm, and_comm]

def Block.split (b : Block) (s : Slot) (f : Team → Bool) :=
  [b.test s f, b.test s (fun xs => !(f xs))]

/-- Binary prefix tests include resolving a required group, taking a
particular physical ID, or skipping all earlier optional groups. -/
theorem split_iff (b : Block) (s f r p) :
    (∃ c ∈ b.split s f, Block.contains c r p) ↔ b.contains r p := by
  cases h : f (p.team s) <;> simp [Block.split, test_iff, h]

def Block.destinations (b : Block) (i : Nat) : List Block :=
  let unused := fun xs : Team => !(xs.contains i)
  [b.test .first (·.contains i), b.test .second (·.contains i),
   b.test .third (·.contains i), ((b.test .first unused).test .second unused).test .third unused]

theorem destinations_iff (b : Block) (i r p) :
    (∃ c ∈ b.destinations i, Block.contains c r p) ↔ b.contains r p := by
  simp only [Block.destinations, List.mem_cons, List.not_mem_nil, or_false,
    exists_eq_or_imp, exists_eq_left, test_iff]
  by_cases h : b.contains r p
  · cases ha : (p.team .first).contains i <;> cases hb : (p.team .second).contains i <;>
      cases hc : (p.team .third).contains i <;> simp [*, test_iff]
  · simp [h, test_iff]

/-- When the effective mask has just one live owner the row test is forced.
No separate reservation for the very same character needs another card. -/
theorem forced_iff (b : Block) (r s i) (forced : ∀ p, b.contains r p → i ∈ p.team s)
    (p) : (b.test s (·.contains i)).contains r p ↔ b.contains r p := by
  rw [test_iff]
  exact ⟨And.left, fun h => ⟨h, by simpa using forced p h⟩⟩

inductive Hint where
  | unknown
  | impossible
  | upper (value : Int)
  deriving DecidableEq, Repr

def Hint.covers : Hint → Int → Prop
  | .unknown, _ => True
  | .impossible, _ => False
  | .upper u, v => v ≤ u

def Hint.tighten : Hint → Hint → Hint
  | .unknown, h | h, .unknown => h
  | .impossible, _ | _, .impossible => .impossible
  | .upper a, .upper b => .upper (min a b)

theorem tighten_iff (x y v) : (Hint.tighten x y).covers v ↔ x.covers v ∧ y.covers v := by
  cases x <;> cases y <;> simp [Hint.tighten, Hint.covers] <;> omega

def Encloses (r : Request) (b : Block) (h : Hint) : Prop :=
  ∀ p, b.contains r.pool p → h.covers (score r p)

theorem inherit_bound {r b c h} (sub : ∀ p, Block.contains c r.pool p → Block.contains b r.pool p)
    (parent : Encloses r b h) : Encloses r c h :=
  fun p hp => parent p (sub p hp)

def cut (r : Request) (inc : Option Pick) : Hint → Bool
  | .impossible => true
  | .unknown => false
  | .upper u => match inc with
    | none => false
    | some p => decide (u < score r p)

theorem equal_survives (r p) : cut r (some p) (.upper (score r p)) = false := by
  simp [cut]

theorem unknown_survives (r inc) : cut r inc .unknown = false := rfl

def Beaten (r : Request) (inc : Option Pick) (p : Pick) : Prop :=
  ∃ a, inc = some a ∧ wins r a p

theorem cut_safe {r inc h p} (hc : cut r inc h = true) (hs : h.covers (score r p)) :
    Beaten r inc p := by
  cases h with
  | unknown => contradiction
  | impossible => contradiction
  | upper u =>
    cases inc with
    | none => contradiction
    | some best =>
      simp only [cut, decide_eq_true_eq] at hc
      change score r p ≤ u at hs
      exact ⟨best, rfl, by omega, fun eq => (by omega : False).elim⟩

/-- Filter a song by a destination or occupancy test, without losing ties.
The hint applies only to rows failing this test, not the entire block. -/
def Block.restrict (b : Block) (r : Request) (inc : Option Pick) (s : Slot)
    (keep : Team → Bool) (h : Hint) : Block :=
  if cut r inc h then b.test s keep else b

def Conditional (r : Request) (b : Block) (s : Slot) (keep : Team → Bool) (h : Hint) :=
  Encloses r (b.test s fun xs => !(keep xs)) h

theorem restrict_safe {r b s keep h} (inc) (safe : Conditional r b s keep h)
    {p} (hp : b.contains r.pool p) :
    Beaten r inc p ∨ (b.restrict r inc s keep h).contains r.pool p := by
  unfold Block.restrict
  split
  · rename_i hc
    cases he : keep (p.team s)
    · exact .inl (cut_safe hc (safe p ((test_iff ..).mpr ⟨hp, by simp [he]⟩)))
    · exact .inr ((test_iff ..).mpr ⟨hp, he⟩)
  · exact .inr hp

end Bandori.Medley
