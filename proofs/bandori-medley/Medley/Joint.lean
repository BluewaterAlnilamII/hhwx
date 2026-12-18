import Medley.Branches

/-! Three-team allocation over integral units. A layer lists the permitted
local transitions for one character, after any matching relaxation. -/
namespace Bandori.Medley.Joint

inductive Role where | absent | member | leader
  deriving DecidableEq

structure Axis where
  optional : Nat
  leaders : Nat
  deriving DecidableEq

def advance (x : Axis) (reserved : Bool) (role : Role) : Axis :=
  ⟨if reserved || role == .absent then x.optional else x.optional + 1,
   if role == .leader then x.leaders + 1 else x.leaders⟩

theorem reserved_once (x r) : (advance x true r).optional = x.optional := by
  simp [advance]

abbrev Counts := Axis × Axis × Axis

def terminal (a b c : Nat) : Counts := (⟨a,1⟩, ⟨b,1⟩, ⟨c,1⟩)

structure Edge where
  src : Counts
  reserved : Bool × Bool × Bool
  roles : Role × Role × Role
  weight : Nat

def Edge.dst (e : Edge) : Counts :=
  (advance e.src.1 e.reserved.1 e.roles.1,
   advance e.src.2.1 e.reserved.2.1 e.roles.2.1,
   advance e.src.2.2 e.reserved.2.2 e.roles.2.2)

abbrev Layer := List Edge
abbrev Table := Counts → Option Nat
abbrev AddUp := Nat → Nat → Nat

def Up (add : AddUp) := ∀ a b, a + b ≤ add a b

/-- Independent of DP values. A local matching may have less weight than
the chosen representative for its role pattern. -/
inductive Path : List Layer → Counts → Counts → Nat → Prop where
  | nil (x) : Path [] x x 0
  | cons {layer layers goal w v} {e : Edge}
      (mem : e ∈ layer) (localHi : v ≤ e.weight) (tail : Path layers e.dst goal w) :
      Path (layer :: layers) e.src goal (v + w)

def peak (value : Edge → Option Nat) : Layer → Option Nat
  | [] => none
  | e :: es => match value e, peak value es with
    | none, y => y
    | x, none => x
    | some x, some y => some (max x y)

def Covers (w : Nat) (cell : Option Nat) := ∃ cap, cell = some cap ∧ w ≤ cap

theorem peak_ge {f e es w} (mem : e ∈ es) (h : Covers w (f e)) : Covers w (peak f es) := by
  induction es with
  | nil => contradiction
  | cons d ds ih =>
    rw [peak]
    rcases List.mem_cons.mp mem with rfl | ht
    · obtain ⟨m, hm, hle⟩ := h
      rw [hm]
      cases peak f ds <;> simp [Covers] <;> omega
    · obtain ⟨m, hm, hle⟩ := ih ht
      rw [hm]
      cases f d <;> simp [Covers] <;> omega

def seed (x : Counts) : Table := fun y => if x = y then some 0 else none

def push (add : AddUp) (t : Table) (g : Layer) : Table := fun y =>
  peak (fun e => if e.dst = y then (t e.src).map (fun v => add v e.weight) else none) g

def pull (add : AddUp) (g : Layer) (t : Table) : Table := fun x =>
  peak (fun e => if e.src = x then (t e.dst).map (add e.weight) else none) g

def forward (add : AddUp) (gs : List Layer) (t : Table) := gs.foldl (push add) t
def backward (add : AddUp) (gs : List Layer) (t : Table) := gs.foldr (pull add) t

theorem forward_ge {add gs x y w} (up : Up add) (path : Path gs x y w)
    {t : Table} {v} (start : Covers v (t x)) :
    Covers (v + w) (forward add gs t y) := by
  induction path generalizing t v with
  | nil => exact start
  | @cons g gs z w k e mem hi _ ih =>
    rw [← Nat.add_assoc]
    apply ih (t := push add t g)
    apply peak_ge mem
    obtain ⟨n, hn, hle⟩ := start
    exact ⟨add n e.weight, by simp [hn], Nat.le_trans (Nat.add_le_add hle hi) (up _ _)⟩

theorem backward_ge {add gs x y w} (up : Up add) (path : Path gs x y w) :
    Covers w (backward add gs (seed y) x) := by
  induction path with
  | nil => simp [backward, seed, Covers]
  | @cons g gs z w k e mem hi _ ih =>
    change Covers _ (pull add g (backward add gs (seed z)) _)
    apply peak_ge mem
    obtain ⟨n, hn, hle⟩ := ih
    exact ⟨add e.weight n, by simp [hn], Nat.le_trans (Nat.add_le_add hi hle) (up _ _)⟩

def whole (add : AddUp) (gs : List Layer) (x y : Counts) :=
  forward add gs (seed x) y

theorem whole_ge {add gs x y w} (up : Up add) (path : Path gs x y w) :
    Covers w (whole add gs x y) := by
  simpa [whole] using forward_ge up path (t := seed x) (v := 0) (by simp [seed, Covers])

/-- Only the middle layer is conditioned. Prefix and suffix may both be
relaxed. They must meet at the actual source and target of the same edge. -/
def through (add : AddUp) (pre post : List Layer) (mid : Layer) (x y : Counts) :=
  peak (fun e => do
    let a ← forward add pre (seed x) e.src
    let b ← backward add post (seed y) e.dst
    return add (add a b) e.weight) mid

theorem through_ge {add pre post mid x y a b c} {e : Edge} (up : Up add)
    (left : Path pre x e.src a) (mem : e ∈ mid) (hi : b ≤ e.weight)
    (right : Path post e.dst y c) :
    Covers (a + b + c) (through add pre post mid x y) := by
  obtain ⟨l, hl, hle⟩ := whole_ge up left
  obtain ⟨r, hr, hre⟩ := backward_ge up right
  unfold whole at hl
  apply peak_ge mem
  refine ⟨add (add l r) e.weight, by simp [hl, hr], ?_⟩
  have := up l r
  have := up (add l r) e.weight
  omega

/-- Identical boundary tables permit reusing all later transitions. -/
theorem reuse {x y : Table} (h : ∀ state, x state = y state) (add gs) :
    forward add gs x = forward add gs y ∧ backward add gs x = backward add gs y := by
  rw [funext h]
  exact ⟨rfl,rfl⟩

private theorem distinct_le {xs ys : List Nat} (unique : xs.Nodup) (sub : xs ⊆ ys) :
    xs.length ≤ ys.length := by
  induction xs generalizing ys with
  | nil => simp
  | cons x xs ih =>
    obtain ⟨hn, hu⟩ := List.nodup_cons.mp unique
    have mem : x ∈ ys := sub (.head _)
    have len := ih (ys := ys.erase x) hu (fun a ha =>
      (List.mem_erase_of_ne (fun (eq : a = x) => hn (eq ▸ ha))).mpr (sub (.tail _ ha)))
    rw [List.length_erase_of_mem mem] at len
    have := List.length_pos_of_mem mem
    simp only [List.length_cons]
    omega

/-- For an unforced card omitted from the local union: two other occupied
roles and at most one conditional exclusion cannot block four distinct IDs. -/
theorem exchange (weight : Nat → Nat) (i : Nat) (top blocked : List Nat)
    (four : top.length = 4) (unique : top.Nodup) (few : blocked.length ≤ 3)
    (rank : ∀ j ∈ top, weight i ≤ weight j) :
    ∃ j ∈ top, j ∉ blocked ∧ weight i ≤ weight j := by
  apply Classical.byContradiction
  intro no
  have sub : top ⊆ blocked := by
    intro j hj
    exact Classical.byContradiction (fun hn => no ⟨j,hj,hn,rank j hj⟩)
  have := distinct_le unique sub
  omega

/-- For a conditioned card outside the union, the other two roles use
the absent-role matching plus the same prefix and suffix. -/
theorem outside {add : AddUp} {a b c f rest base card : Nat} (up : Up add)
    (survivors : a + c + rest ≤ base) (own : b ≤ card) (remove : f ≤ b + rest) :
    a + f + c ≤ add base card := by
  have := up base card
  omega

end Bandori.Medley.Joint
