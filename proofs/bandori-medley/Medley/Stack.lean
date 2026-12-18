import Medley.Certificates

namespace Bandori.Medley

def Feasible (r : Request) (inc : Option Pick) :=
  ∀ a, inc = some a → a.Legal r.pool

def record (r : Request) (inc : Option Pick) (p : Pick) : Option Pick :=
  match inc with
  | none => some p
  | some a => if wins r a p then some a else some p

def scan (r : Request) (inc : Option Pick) (xs : List Pick) := xs.foldl (record r) inc

theorem record_spec (r inc p) :
    (record r inc p = some p ∨ record r inc p = inc) ∧
    Beaten r (record r inc p) p ∧
    ∀ a, Beaten r inc a → Beaten r (record r inc p) a := by
  cases inc with
  | none =>
    exact ⟨.inl rfl, ⟨p, rfl, wins_refl ..⟩, by simp [Beaten]⟩
  | some q =>
    by_cases h : wins r q p
    · rw [record, if_pos h]
      exact ⟨.inr rfl, ⟨q, rfl, h⟩, fun _ => id⟩
    · rw [record, if_neg h]
      refine ⟨.inl rfl, ⟨p, rfl, wins_refl ..⟩, ?_⟩
      rintro a ⟨b, eq, hb⟩
      cases eq
      exact ⟨p, rfl, wins_trans ((wins_total r q p).resolve_left h) hb⟩

theorem scan_spec {r inc} {xs : List Pick} (hi : Feasible r inc)
    (hx : ∀ x ∈ xs, Pick.Legal x r.pool) :
    Feasible r (scan r inc xs) ∧
    ∀ a, Beaten r inc a ∨ a ∈ xs → Beaten r (scan r inc xs) a := by
  induction xs generalizing inc with
  | nil => exact ⟨hi, fun _ h => h.resolve_right (by simp)⟩
  | cons p ps ih =>
    obtain ⟨old, new, mono⟩ := record_spec r inc p
    have hv : Feasible r (record r inc p) := by
      intro a ha
      rcases old with h | h
      · rw [h] at ha
        cases ha
        exact hx p (.head _)
      · exact hi a (h.symm.trans ha)
    obtain ⟨hf, ho⟩ := ih hv (fun x h => hx x (.tail _ h))
    refine ⟨hf, fun a h => ho a ?_⟩
    rcases h with hit | mem
    · exact .inl (mono a hit)
    · rcases List.mem_cons.mp mem with rfl | t
      · exact .inl new
      · exact .inr t

/-- The stack records immutable residual domains. Node heuristics can choose
the next test freely. Unvisited siblings still refer to the parent domain. -/
structure State where
  inc : Option Pick
  todo : List Block

def Live (r : Request) (bs : List Block) (p : Pick) := ∃ b ∈ bs, Block.contains b r.pool p

structure Invariant (r : Request) (st : State) : Prop where
  legal : Feasible r st.inc
  pending : ∀ p, Pick.Legal p r.pool → Beaten r st.inc p ∨ Live r st.todo p

def start (r : Request) : State := ⟨none, r.pool.areas.map Block.root⟩

theorem initial (r) : Invariant r (start r) := by
  refine ⟨by simp [Feasible, start], ?_⟩
  intro p hp
  exact .inr ⟨_, List.mem_map.mpr ⟨p.area, hp.1, rfl⟩, (root_iff ..).mpr ⟨hp, rfl⟩⟩

theorem update {r inc bs xs} (inv : Invariant r ⟨inc,bs⟩)
    (leg : ∀ p ∈ xs, Pick.Legal p r.pool) : Invariant r ⟨scan r inc xs, bs⟩ := by
  obtain ⟨hf, ho⟩ := scan_spec inv.legal leg
  exact ⟨hf, fun p hp => (inv.pending p hp).imp_left (fun h => ho p (.inl h))⟩

private theorem pop {r inc b bs next} (inv : Invariant r ⟨inc,b :: bs⟩)
    (keep : ∀ p, Block.contains b r.pool p → Beaten r inc p ∨ Live r next p) :
    Invariant r ⟨inc, next ++ bs⟩ := by
  refine ⟨inv.legal, ?_⟩
  intro p hp
  rcases inv.pending p hp with h | ⟨c, hc, h⟩
  · exact .inl h
  rcases List.mem_cons.mp hc with rfl | tail
  · rcases keep p h with h' | ⟨d, hd, hd'⟩
    · exact .inl h'
    · exact .inr ⟨d, List.mem_append_left _ hd, hd'⟩
  · exact .inr ⟨c, List.mem_append_right _ tail, h⟩

def Block.solutions (b : Block) (pool : Pool) (index : Bool) :=
  if b.area ∈ pool.areas then b.join pool.groups index else []

theorem solutions_iff (b : Block) (pool index p) :
    p ∈ b.solutions pool index ↔ b.contains pool p := by
  unfold Block.solutions
  split
  · exact join_iff _ _ (by assumption) _ _
  · rename_i hn
    exact ⟨by simp, fun h => (hn (h.2.1 ▸ h.1.1)).elim⟩

theorem close_block {r inc b bs} (inv : Invariant r ⟨inc,b :: bs⟩) (index) :
    Invariant r ⟨scan r inc (b.solutions r.pool index), bs⟩ := by
  have leg : ∀ p ∈ b.solutions r.pool index, Pick.Legal p r.pool :=
    fun p h => ((solutions_iff ..).mp h).1
  have ho := (scan_spec inv.legal leg).2
  apply pop (next := []) (update inv leg)
  exact fun p hp => .inl (ho p (.inr ((solutions_iff ..).mpr hp)))

inductive Command where
  | probe (p : Pick)
  | branch (s : Slot) (test : Team → Bool)
  | owner (id : Nat)
  | restrict (s : Slot) (keep : Team → Bool) (hint : Hint)
  | require (id : Nat) (hint : Hint)
  | prune (hint : Hint)
  | close (indexed : Bool)
  | stop

def step (r : Request) (b : Block) (tail : List Block) (inc : Option Pick) : Command → State
  | .probe p => ⟨scan r inc [p], b :: tail⟩
  | .branch s f => ⟨inc, b.split s f ++ tail⟩
  | .owner i => ⟨inc, b.destinations i ++ tail⟩
  | .restrict s f h => ⟨inc, b.restrict r inc s f h :: tail⟩
  | .require i h => ⟨inc, (if cut r inc h then b.require i else b) :: tail⟩
  | .prune h => ⟨inc, if cut r inc h then tail else b :: tail⟩
  | .close index => ⟨scan r inc (b.solutions r.pool index), tail⟩
  | .stop => ⟨inc, b :: tail⟩

/-- Premises are local to the operation and its current domain. In
particular a heuristic may propose a legal medley outside that domain. -/
def Safe (r : Request) (b : Block) : Command → Prop
  | .probe p => p.Legal r.pool
  | .prune h => Evidence r b h
  | .restrict s f h => Evidence r (b.test s (fun xs => !(f xs))) h
  | .require i h => Evidence r (b.unused i) h
  | _ => True

theorem step_safe {r inc b bs c} (inv : Invariant r ⟨inc,b :: bs⟩)
    (ok : Safe r b c) : Invariant r (step r b bs inc c) := by
  cases c with
  | stop => exact inv
  | probe p =>
    apply update inv
    simpa only [List.mem_singleton, forall_eq] using (show p.Legal r.pool from ok)
  | branch s f =>
    exact pop inv (fun p hp => .inr ((split_iff b s f _ p).mpr hp))
  | owner i =>
    exact pop inv (fun p hp => .inr ((destinations_iff b i _ p).mpr hp))
  | close i => exact close_block inv i
  | require i h =>
    simp only [step]
    split
    · rename_i hc
      apply pop (next := [b.require i]) inv
      intro p hp
      exact (require_safe inc ok hc hp).imp_right (fun hit => ⟨_, .head _, hit⟩)
    · exact inv
  | prune h =>
    simp only [step]
    split
    · rename_i hc
      exact pop (next := []) inv (fun p hp => .inl (cut_safe hc (Evidence.sound ok p hp)))
    · exact inv
  | restrict s f h =>
    apply pop (next := [b.restrict r inc s f h]) inv
    intro p hp
    exact (restrict_safe inc (Evidence.sound ok) hp).imp_right (fun hit => ⟨_, .head _, hit⟩)

/-- Effective masks may be smaller than stored masks. Once unused is
excluded, a singleton effective destination forces the physical card. -/
theorem effective_singleton {b : Block} {r : Request} {s : Slot} {i : Nat}
    (req : i ∈ b.required)
    (sole : ∀ p, b.contains r.pool p → ∀ t, i ∈ p.team t → t = s) :
    ∀ p, b.contains r.pool p → i ∈ p.team s := by
  intro p hp
  have mem := hp.2.2.2.2.2 i req
  have go (t) (ht : i ∈ p.team t) : i ∈ p.team s := (sole p hp t ht) ▸ ht
  simp only [Pick.cards, List.mem_append] at mem
  rcases mem with (ha | hb) | hc
  · exact go .first ha
  · exact go .second hb
  · exact go .third hc

/-- Materialization replaces the group reservation with a particular card.
The rejected block is empty, and the optional capacity stays unchanged. -/
theorem materialize {b : Block} {r : Request} {s : Slot} {i : Nat} {group : List Nat}
    (forced : ∀ p, b.contains r.pool p → i ∈ p.team s) (member : i ∈ group)
    {reservations : Groups} (pending : group ∈ reservations) (selected : Nat) :
    Safe r b (.restrict s (·.contains i) .impossible) ∧
    (∀ p, (b.test s (·.contains i)).contains r.pool p ↔
      (b.test s (fun xs => group.any (fun j => xs.contains j))).contains r.pool p) ∧
    selected + 1 + (reservations.erase group).length = selected + reservations.length := by
  refine ⟨?_, ?_, ?_⟩
  · apply Evidence.empty
    intro p hp
    obtain ⟨h, skip⟩ := (test_iff ..).mp hp
    simp [forced p h] at skip
  · intro p
    rw [forced_iff _ _ _ _ forced, test_iff]
    exact ⟨fun h => ⟨h,List.any_eq_true.mpr ⟨i,member,by simpa using forced p h⟩⟩, And.left⟩
  · rw [List.length_erase_of_mem pending]
    have := List.length_pos_of_mem pending
    omega

end Bandori.Medley
