import Search
import Retention
import Formations
import Scoring
import SkillBounds
import Bounds
import RoundedPoints
import Support

/-! Single-song Top N for normalized character groups, enabled equipment
    configurations and per-order scores. Numerical inputs below are ordered
    nonnegative keys in the same representation as the settlement operations.
    The supplied room value is for the same formation as the player's score. -/
namespace Bandori.Single

abbrev Order := Formations.Order

inductive Target where
  | score
  | event (rule : RoundedPoints.Rule Nat) -- base and divisor are ordered numeric keys

structure Values where
  own : Nat
  room : Nat
  bonus : Nat
  support : Nat

def objective (ops : RoundedPoints.Ops Nat) : Target → Values → Nat
  | .score, v => v.own
  | .event rule, v => RoundedPoints.points ops rule v.own v.room v.bonus v.support

structure Plan where
  leader : Nat
  seats : Order

def plans (multi : Bool) (eligible : Nat → Bool) : List Plan :=
  if multi then (Formations.roomFormations eligible).map (fun (l, xs) => ⟨l, xs⟩)
  else (Formations.soloFormations eligible).map (fun xs => ⟨xs[2]?.getD 0, xs⟩)

def Allowed (multi : Bool) (eligible : Nat → Bool) (p : Plan) : Prop :=
  Formations.Legal p.seats ∧ eligible p.leader = true ∧
    (if multi then p.leader < 5 else p.leader = p.seats[2]?.getD 0)

theorem plans_complete (multi eligible p) : p ∈ plans multi eligible ↔ Allowed multi eligible p := by
  obtain ⟨l, xs⟩ := p
  cases multi <;> simp [plans, Allowed, List.mem_map, Formations.mem_solo, Formations.mem_room]
  · constructor
    · rintro ⟨⟨hl, he⟩, rfl⟩; exact ⟨hl, he, rfl⟩
    · rintro ⟨hl, he, rfl⟩; exact ⟨⟨hl, he⟩, rfl⟩
  · constructor
    · rintro ⟨h, he, hl⟩; exact ⟨hl, he, h⟩
    · rintro ⟨hl, he, h⟩; exact ⟨h, he, hl⟩

/-- Numeric boundaries supplied by normalization and the note scorer. A
    weighted numerator is converted once to the score key; at this boundary
    the running program divides the converted integer by 1024 in binary64. -/
structure TeamData where
  eligible : Nat → Bool
  song : Scoring.Song Nat  -- actor skills reference resolved effects by index
  meanKey : Int → Nat
  power : Nat → Nat
  room : Plan → Nat → Nat
  bonus : Nat
  support : Nat

def mean (data : TeamData) (p : Plan) : Nat :=
  data.meanKey (Formations.weighted (fun positions =>
    Scoring.perOrderScore data.song p.leader (positions.map (fun i => p.seats[i]?.getD 0)))
      Formations.distribution)

/-- This identity holds even when earlier actors change every later window. -/
theorem mean_of_paths (d : TeamData) (p : Plan) :
    mean d p = d.meanKey (Formations.total (fun positions =>
      Scoring.noteScore d.song p.leader
        (Scoring.windows d.song p.leader (positions.map (fun i => p.seats[i]?.getD 0)))
        [] d.song.notes) (Formations.paths 5)) := by
  exact congrArg d.meanKey (Scoring.weighted_score_eq_path_notes _ _ _)

/-- Sufficient range for exact conversion of the integer numerator to binary64.
    Division by the power of two 1024 then preserves its ordering. No claim
    about which normalized requests meet this bound is built into the lemma. -/
theorem numerator_range (f : Order → Int)
    (perOrder : ∀ o ∈ Formations.paths 5, 0 ≤ f o ∧ f o ≤ 2^43) :
    let n := Formations.weighted f Formations.distribution
    0 ≤ n ∧ n ≤ 2^53 := by
  have bound (xs : List Order) (h : ∀ o ∈ xs, 0 ≤ f o ∧ f o ≤ 2^43) :
      0 ≤ Formations.total f xs ∧ Formations.total f xs ≤ (xs.length : Int) * 2^43 := by
    induction xs with
    | nil => simp [Formations.total]
    | cons o os ih =>
      have hh := h o (by simp)
      have ht := ih (fun a ha => h a (List.mem_cons_of_mem _ ha))
      simp only [Formations.total, List.length_cons, Int.natCast_succ]
      omega
  simpa only [Formations.distribution, Formations.weighted_counts, Formations.random_path_count]
    using bound (Formations.paths 5) perOrder

private theorem total_scaled_le (notes : List α) (value : α → Int) (scale cap : Int)
    (h : ∀ n ∈ notes, value n * scale ≤ cap) :
    Formations.total value notes * scale ≤ (notes.length : Int) * cap := by
  induction notes with
  | nil => simp [Formations.total]
  | cons n ns ih =>
    have hh := h n (by simp)
    have ht := ih (fun a ha => h a (List.mem_cons_of_mem _ ha))
    simp only [Formations.total, Int.add_mul, List.length_cons, Int.natCast_succ, Int.one_mul]
    omega

/-- In exact units, `product / units` represents power times the level and skill
multipliers. A note has at most seven contributions (base and six windows),
with combo ≤ 111/100, judgment ≤ 11/10 and Fever ≤ 2. Its chart-length
divisor cancels on summation. Under the factor-32 admission budget these
local bounds imply the 53-bit limit for the weighted numerator.

The two inequalities on the input budget and note values are in exact units.
Relating native binary64 evaluation of each to these inequalities is separate. -/
theorem admitted_numerator_range (notes : List α) (note : Order → α → Int)
    (product units : Int) (hnotes : notes ≠ []) (hu : 0 < units) (hp : 0 ≤ product)
    (budget : 32 * product ≤ 2^43 * units)
    (nonneg : ∀ o ∈ Formations.paths 5, 0 ≤ Formations.total (note o) notes)
    (perNote : ∀ o ∈ Formations.paths 5, ∀ n ∈ notes,
      note o n * ((notes.length : Int) * units * 1000) ≤ 7 * 111 * 11 * 2 * product) :
    let num := Formations.weighted (fun o => Formations.total (note o) notes) Formations.distribution
    0 ≤ num ∧ num ≤ 2^53 := by
  apply numerator_range
  intro o ho
  refine ⟨nonneg o ho, ?_⟩
  have hn : 0 < (notes.length : Int) := by
    have := List.length_pos_iff.mpr hnotes
    omega
  have factor : 7 * 111 * 11 * 2 * product ≤ 1000 * (32 * product) := by omega
  apply Int.le_of_mul_le_mul_right (a := (notes.length : Int) * units * 1000)
  · calc
      _ ≤ _ := total_scaled_le notes (note o) _ _ (perNote o ho)
      _ ≤ (notes.length : Int) * (1000 * (2^43 * units)) :=
        Int.mul_le_mul_of_nonneg_left
          (Int.le_trans factor (Int.mul_le_mul_of_nonneg_left budget (by decide))) (by omega)
      _ = _ := by simp only [Int.mul_assoc, Int.mul_comm, Int.mul_left_comm]
  · exact Int.mul_pos (Int.mul_pos hn hu) (by decide)

def measurements (d : TeamData) (p : Plan) (multi : Bool) : Values :=
  let own := mean d p
  ⟨own, if multi then d.room p own else own, d.bonus, d.support⟩

private def centered (leader : Nat) : Order :=
  let rest := (List.range 5).erase leader
  rest.take 2 ++ [leader] ++ rest.drop 2

def result (ops : RoundedPoints.Ops Nat) (goal : Target) (multi : Bool)
    (cfg : Nat) (ids : List Nat) (d : TeamData) (p : Plan) : Search.Candidate :=
  let v := measurements d p multi
  let actors := if multi then centered p.leader else p.seats
  let orderedIds := ids.mergeSort
  ⟨objective ops goal v, v.own, d.power p.leader,
    actors.map (fun i => orderedIds[i]?.getD 0), if multi then p.seats else [], cfg⟩

structure Request where
  configurations : List Nat
  groups : List (List Nat)
  multi : Bool
  data : Nat → List Nat → TeamData

def evaluate (req : Request) (ops : RoundedPoints.Ops Nat) (goal : Target)
    (cfg : Nat) (ids : List Nat) : List Search.Candidate :=
  let d := req.data cfg ids
  (plans req.multi d.eligible).map (result ops goal req.multi cfg ids d)

def Feasible (req : Request) (ops : RoundedPoints.Ops Nat) (goal : Target)
    (s : Search.Candidate) : Prop :=
  ∃ cfg ∈ req.configurations, ∃ ids, Search.Selects req.groups 5 ids ∧
    ∃ p, Allowed req.multi (req.data cfg ids).eligible p ∧
      result ops goal req.multi cfg ids (req.data cfg ids) p = s

private theorem perm_of_distinct_subset {xs ys : List Nat} (unique : xs.Nodup)
    (sub : xs ⊆ ys) (len : xs.length = ys.length) : xs.Perm ys := by
  induction xs generalizing ys with
  | nil => exact List.Perm.of_eq (List.length_eq_zero_iff.mp len.symm).symm
  | cons x xs ih =>
    have mem : x ∈ ys := sub (.head _)
    have rest := List.nodup_cons.mp unique
    refine ((ih rest.2 (ys := ys.erase x) ?_ ?_).cons x).trans (List.perm_cons_erase mem).symm
    · intro a ha
      exact (List.mem_erase_of_ne (fun (eq : a = x) => rest.1 (eq ▸ ha))).mpr (sub (.tail _ ha))
    · simp only [List.length_cons] at len
      rw [List.length_erase_of_mem mem]
      omega

/-- Changing a leader or a room/solo formation permutes the same five physical IDs. -/
private theorem result_roster {multi} {d : TeamData} {p} (legal : Allowed multi d.eligible p)
    (ops goal cfg ids) (five : ids.length = 5) :
    Retention.rosterKey (result ops goal multi cfg ids d p) = ids.mergeSort := by
  let ordered := ids.mergeSort
  let actor := fun i : Nat => ordered[i]?.getD 0
  have rangeIds : (List.range 5).map actor = ordered := by
    apply List.ext_getElem (by simp [ordered, five])
    intro i _ hi
    simp [actor, List.getElem?_eq_getElem hi]
  have seats : (if multi then centered p.leader else p.seats).Perm (List.range 5) := by
    cases multi with
    | false =>
      exact perm_of_distinct_subset legal.1.2.2
        (fun _ h => List.mem_range.mpr (legal.1.2.1 _ h)) (by simpa using legal.1.1)
    | true =>
      have mem : p.leader ∈ List.range 5 := List.mem_range.mpr legal.2.2
      unfold centered
      simpa only [if_true, List.append_assoc, List.singleton_append,
        List.take_append_drop] using
        (List.perm_middle (l₁ := ((List.range 5).erase p.leader).take 2)
          (a := p.leader) (l₂ := ((List.range 5).erase p.leader).drop 2)).trans
          (by simpa only [List.take_append_drop] using (List.perm_cons_erase mem).symm)
  have perm := seats.map actor
  rw [rangeIds] at perm
  let cards := (result ops goal multi cfg ids d p).cards
  have cardPerm : cards.Perm ordered := perm
  have sortedIds (xs : List Nat) : xs.mergeSort.Pairwise (· ≤ ·) := by
    simpa using List.sorted_mergeSort (le := fun a b : Nat => decide (a ≤ b))
      (by simp; omega) (by simp; omega) xs
  exact List.Perm.eq_of_sorted (fun _ _ _ _ => Nat.le_antisymm) (sortedIds cards)
    (sortedIds ids) ((List.mergeSort_perm cards _).trans cardPerm)

/-- A proposal consists of bounds on physical inputs to the objective, in
    their proper units. It need not assume that the incumbent is optimal. -/
structure Ceilings where
  own : Nat
  other : Nat
  bonus : Nat
  support : Nat

def Encloses (ops : RoundedPoints.Ops Nat) (goal : Target) (c : Ceilings) (v : Values) : Prop :=
  v.own ≤ c.own ∧ match goal with
    | .score => True
    | .event rule => RoundedPoints.RoomEnclosure ops rule v.own v.room c.own c.other ∧
        v.bonus ≤ c.bonus ∧ v.support ≤ c.support

def ceiling (ops : RoundedPoints.Ops Nat) : Target → Ceilings → Nat
  | .score, c => c.own
  | .event rule, c => RoundedPoints.upper ops rule c.own c.other c.bonus c.support

theorem target_bounded (ops) (laws : RoundedPoints.Ordered ops)
    (goal c v) (h : Encloses ops goal c v) : objective ops goal v ≤ ceiling ops goal c := by
  cases goal with
  | score => exact h.1
  | event rule =>
    obtain ⟨hs, hr, hb, hp⟩ := h
    exact RoundedPoints.points_le_upper laws rule hs hr hb hp

/-- Combine the two separately maximized suffix tables *in the same bin*
    with the event bound. `encode` converts a product in the envelope's
    fixed units to an ordered score key, monotonically. The leaf hypotheses
    are on its own uncapped score, other-player term, bonus, and support. -/
theorem binned_target_upper (ops) (laws : RoundedPoints.Ordered ops) (rule)
    {pg sg count leaders bin p k pHi kHi}
    (hp : Bounds.Completion pg count 0 bin p) (hk : Bounds.Completion sg count leaders bin k)
    (ptab : Bounds.suffix pg count 0 bin = some pHi)
    (ktab : Bounds.suffix sg count leaders bin = some kHi)
    (fixedP fixedK : Nat) (encode : Nat → Nat)
    (mono : ∀ {a b}, a ≤ b → encode a ≤ encode b)
    (v : Values) (otherHi bonusHi supportHi : Nat)
    (hs : v.own ≤ encode ((fixedP + p) * (fixedK + k)))
    (hr : RoundedPoints.RoomEnclosure ops rule v.own v.room
      (encode ((fixedP + pHi) * (fixedK + kHi))) otherHi)
    (hb : v.bonus ≤ bonusHi) (hsp : v.support ≤ supportHi) :
    objective ops (.event rule) v ≤ RoundedPoints.upper ops rule
      (encode ((fixedP + pHi) * (fixedK + kHi))) otherHi bonusHi supportHi :=
  RoundedPoints.points_le_upper laws rule
    (Nat.le_trans hs (mono (Bounds.binned_product hp hk ptab ktab fixedP fixedK))) hr hb hsp

/-- Apply the distinct-seat table to a score leaf. The scorer supplies its
    bound at the actual seats, with its selected encore counted once. The
    branch may maximize power and leader rate on different completions. -/
theorem cooperative_score_upper (ops cfg) (d : TeamData) (p : Plan)
    {groups fixed rest card} (selected : Search.Selects groups (5 - fixed.length) rest)
    (leaderCard : (fixed ++ rest).mergeSort[p.leader]? = some card) (legal : Formations.Legal p.seats)
    (contexts : Nat → List α) {c} (eligible : c ∈ contexts card)
    (own : Nat → α → Nat → Nat) (encore : Nat → α → Nat) (external add : Nat → Nat → Nat)
    (up : ∀ a b, a+b ≤ add a b) (base externalEncore baseWithEncore : Nat)
    (hb : base + externalEncore ≤ baseWithEncore)
    (powerHi : Nat) (hp : d.power p.leader ≤ powerHi) (encode : Nat → Nat)
    (mono : ∀ {a b}, a ≤ b → encode a ≤ encode b)
    (leaf : mean d p ≤ encode (d.power p.leader * (own card c (p.seats.idxOf 0) +
      (base + externalEncore + Bounds.placed external 0 (Bounds.externalSeats p.seats)) +
      encore card c))) :
    (result ops .score true cfg (fixed ++ rest) d p).target ≤
      (encode (powerHi * Bounds.availableRate (fun id =>
        Bounds.leaderHi (contexts id) (own id) (encore id) (Bounds.externalHi external add)
          baseWithEncore add) fixed groups) : Int) := by
  apply Int.ofNat_le.mpr
  apply Nat.le_trans leaf
  apply mono
  apply Bounds.completion_product _ selected (List.mem_mergeSort.mp (List.mem_of_getElem? leaderCard)) hp
  exact Bounds.room_rate_cover _ _ external add up base externalEncore baseWithEncore hb
    eligible legal

inductive Proposal where
  | unknown
  | impossible
  | bounded (c : Ceilings)

def Proposal.hint (ops : RoundedPoints.Ops Nat) (goal : Target) : Proposal → Search.Hint
  | .unknown => .unknown
  | .impossible => .impossible
  | .bounded c => .upper (ceiling ops goal c)

def Supported (ops : RoundedPoints.Ops Nat) (goal : Target) (p : Search.Candidate → Prop) : Proposal → Prop
  | .unknown => True
  | .impossible => ∀ a, ¬ p a
  | .bounded c => ∀ a, p a → ∃ v, a.target = (objective ops goal v : Int) ∧ Encloses ops goal c v

def policy (ops) (laws : RoundedPoints.Ordered ops) (goal)
    (propose : Search.Tree → Search.Tree → Proposal)
    (localBounds : ∀ l r, Search.Valid l → Search.Valid r →
      Supported ops goal (fun a => Search.Contains l a ∨ Search.Contains r a) (propose l r)) :
    Search.Policy where
  hint l r := (propose l r).hint ops goal
  safe l r hl hr := by
    have h := localBounds l r hl hr
    cases hp : propose l r with
    | unknown => trivial
    | impossible => rw [hp] at h; exact h
    | bounded c =>
      simp only [hp, Supported] at h
      intro a ha
      obtain ⟨v, he, hv⟩ := h a ha
      rw [he]
      exact Int.ofNat_le.mpr (target_bounded ops laws goal c v hv)

def tree (req : Request) (p : Search.Policy) (rows : Nat → List Nat → List Search.Candidate) :=
  Search.space p.hint req.configurations req.groups (fun cfg ids => Retention.teamWinner (rows cfg ids))

/-- Each complete card/configuration choice sends one winning formation into the DFS.
    Every legal plan must have a witness for that same choice under the full comparator. -/
private theorem exact_for_teams (req : Request) (ops goal p rows)
    (legal : ∀ cfg ∈ req.configurations, ∀ ids, Search.Selects req.groups 5 ids →
      ∀ b ∈ rows cfg ids, ∃ q, Allowed req.multi (req.data cfg ids).eligible q ∧
        result ops goal req.multi cfg ids (req.data cfg ids) q = b)
    (covers : ∀ cfg ∈ req.configurations, ∀ ids, Search.Selects req.groups 5 ids →
      ∀ q, Allowed req.multi (req.data cfg ids).eligible q →
        ∃ b ∈ rows cfg ids, Search.wins b (result ops goal req.multi cfg ids (req.data cfg ids) q))
    {n stop out} (finished : Retention.run n stop (tree req p rows) [] = .exact out) :
    Retention.TopN n (Feasible req ops goal) out := by
  have ranked := Retention.exact_top_n (p.space_valid ..) finished
  apply ranked.transfer
  · intro a ha
    obtain ⟨cfg, hc, ids, hi, hwin⟩ := (Search.space_contains ..).mp ha
    exact ⟨cfg, hc, ids, hi, legal cfg hc ids hi a ((Retention.teamWinner_spec _).1 hwin)⟩
  · rintro a ⟨cfg, hc, ids, hi, q, hq, rfl⟩
    obtain ⟨b, hb, better⟩ := covers cfg hc ids hi q hq
    obtain ⟨w, hw, wins⟩ := (Retention.teamWinner_spec _).2 b hb
    obtain ⟨s, hs, eq⟩ := legal cfg hc ids hi w ((Retention.teamWinner_spec _).1 hw)
    refine ⟨w, (Search.space_contains ..).mpr ⟨cfg, hc, ids, hi, hw⟩, ?_, Search.wins_trans wins better⟩
    rw [← eq, result_roster hs _ _ _ _ (Search.selects_length hi),
      result_roster hq _ _ _ _ (Search.selects_length hi)]

theorem single_exact (req ops goal p) {n stop out}
    (finished : Retention.run n stop (tree req p (evaluate req ops goal)) [] = .exact out) :
    Retention.TopN n (Feasible req ops goal) out := by
  apply exact_for_teams req ops goal p _ _ _ finished
  · intro cfg _ ids _ b hb
    simpa only [evaluate, List.mem_map, plans_complete] using hb
  · intro cfg _ ids _ q hq
    exact ⟨_, List.mem_map_of_mem ((plans_complete ..).mpr hq), Search.wins_refl _⟩

theorem single_exact_none (req ops goal p) {n stop} (positive : 0 < n)
    (finished : Retention.run n stop (tree req p (evaluate req ops goal)) [] = .exact []) :
    ∀ s, ¬ Feasible req ops goal s := by
  intro s hs
  have covered := (single_exact _ _ _ _ finished).covers s hs
  simp [Retention.Covered, Nat.ne_of_lt positive] at covered

/-- Inputs shared with the per-order scorer. Fixed windows and delayed encore
    separate the common base. A full queue can use the scorer directly with
    base zero. Strict conversion is needed only in the admitted integer range. -/
structure RoomModel (d : TeamData) (leader : Nat) (timing : Formations.RoomTiming) where
  base : Int
  paths : ∀ seats, Formations.Legal seats → ∀ o ∈ Formations.paths 5,
    Scoring.perOrderScore d.song leader (o.map fun i => seats[i]?.getD 0) =
      base + timing.pathValue seats o
  range : ∀ seats, Formations.Legal seats → ∀ o ∈ Formations.paths 5,
    let s := Scoring.perOrderScore d.song leader (o.map fun i => seats[i]?.getD 0)
    0 ≤ s ∧ s ≤ 2^43
  convert : ∀ {x y : Int}, 0 ≤ x → x < y → y ≤ 2^53 → d.meanKey x < d.meanKey y

private theorem total_offset (xs : List α) (f g : α → Int) (base : Int)
    (h : ∀ x ∈ xs, f x = base + g x) :
    Formations.total f xs = (xs.length : Int) * base + Formations.total g xs := by
  induction xs with
  | nil => simp [Formations.total]
  | cons x xs ih =>
    simp only [Formations.total, h x (.head _), ih (fun a ha => h a (.tail _ ha)),
      List.length_cons, Int.natCast_succ, Int.add_mul, Int.one_mul]
    omega

private theorem room_mean {d l t} (m : RoomModel d l t) {xs} (leg : Formations.Legal xs) :
    let n := 1024 * m.base + t.numerator xs
    mean d ⟨l,xs⟩ = d.meanKey n ∧ 0 ≤ n ∧ n ≤ 2^53 := by
  let f := fun (o : Order) =>
    Scoring.perOrderScore d.song l (o.map fun i => xs[i]?.getD 0)
  have eq : Formations.weighted f Formations.distribution =
      1024 * m.base + t.numerator xs := by
    rw [Formations.RoomTiming.numerator, Formations.distribution, Formations.weighted_counts,
      Formations.weighted_counts, total_offset _ f _ m.base (m.paths _ leg),
      Formations.random_path_count]
    rfl
  exact ⟨congrArg d.meanKey eq, eq ▸ numerator_range f (m.range _ leg)⟩

private theorem comparison_prefix (xs a b : List Int) :
    Search.atLeast (xs ++ a) (xs ++ b) = Search.atLeast a b := by
  induction xs with
  | nil => rfl
  | cons x xs ih => simpa only [List.cons_append, Search.atLeast, if_true] using ih

/-- The positional key compares exactly like ascending player identities,
    including when a shared configuration key follows the room in Rust. -/
private theorem seat_key_comparison (xs ys : Order) (tail : List Int) (len : xs.length = ys.length)
    (hx : ∀ i ∈ xs, i < 5) (hy : ∀ i ∈ ys, i < 5) (le : Formations.wordKey xs ≤ Formations.wordKey ys) :
    Search.atLeast (xs.map (fun (i : Nat) => -(i : Int)) ++ tail)
      (ys.map (fun (i : Nat) => -(i : Int)) ++ tail) = true := by
  induction xs generalizing ys with
  | nil =>
    have eq : ys = [] := List.length_eq_zero_iff.mp len.symm
    subst ys
    exact (Search.atLeast_total tail tail).elim id id
  | cons x xs ih =>
    cases ys with
    | nil => simp at len
    | cons y ys =>
      have lens : xs.length = ys.length := by simpa using len
      have tx := fun i (h : i ∈ xs) => hx i (.tail _ h)
      have ty := fun i (h : i ∈ ys) => hy i (.tail _ h)
      rcases Nat.lt_trichotomy x y with lt | eq | gt
      · have less : -(y : Int) < -(x : Int) := by omega
        simp only [List.map_cons, List.cons_append, Search.atLeast, if_neg (Int.ne_of_gt less),
          decide_eq_true_eq]
        exact less
      · subst y
        have hk : Formations.wordKey xs ≤ Formations.wordKey ys := by simpa [Formations.wordKey, lens] using le
        simpa only [List.map_cons, List.cons_append, Search.atLeast, if_true] using ih ys lens tx ty hk
      · have keys := Formations.wordKey_first_difference y x ys xs lens.symm ty gt
        omega

private theorem room_result_wins {d l t} (m : RoomModel d l t) (ops cfg ids) {a b}
    (la : Formations.Legal a) (lb : Formations.Legal b)
    (wins : Formations.AtLeast t.numerator Formations.wordKey a b) :
    Search.wins (result ops .score true cfg ids d ⟨l,a⟩)
      (result ops .score true cfg ids d ⟨l,b⟩) := by
  obtain ⟨ea, _, maxA⟩ := room_mean m la
  obtain ⟨eb, minB, _⟩ := room_mean m lb
  rcases wins with better | ⟨same, seats⟩
  · apply Search.better_target
    apply Int.ofNat_lt.mpr
    change mean d ⟨l,b⟩ < mean d ⟨l,a⟩
    rw [ea, eb]
    exact m.convert minB (by omega) maxA
  · have sameMean : mean d ⟨l,a⟩ = mean d ⟨l,b⟩ := by rw [ea, eb, same]
    have cmp := seat_key_comparison a b [-(cfg : Int)]
      (la.1.trans lb.1.symm) la.2.1 lb.2.1 seats
    simpa only [Search.wins, Search.key, result, objective, measurements, if_true,
      sameMean, List.append_assoc, comparison_prefix] using cmp

def roomScorePlans (eligible : Nat → Bool) (timing : Nat → Formations.RoomTiming) : List Plan :=
  ((List.range 5).filter eligible).flatMap fun l =>
    (timing l).winners.map fun seats => ⟨l,seats⟩

private theorem room_plans_cover {d : TeamData} (timing : Nat → Formations.RoomTiming)
    (model : ∀ l, l < 5 → d.eligible l = true → RoomModel d l (timing l)) (ops cfg ids) :
    (∀ p ∈ roomScorePlans d.eligible timing, Allowed true d.eligible p) ∧
    ∀ p, Allowed true d.eligible p → ∃ q ∈ roomScorePlans d.eligible timing,
      Search.wins (result ops .score true cfg ids d q) (result ops .score true cfg ids d p) := by
  constructor
  · intro p hp
    obtain ⟨l, hl, s, hs, rfl⟩ := by
      simpa only [roomScorePlans, List.mem_flatMap, List.mem_map] using hp
    obtain ⟨a, chosen, leg, _⟩ := Formations.room_winner (timing l)
    rw [chosen, List.mem_singleton] at hs
    subst s
    have ⟨lt, elig⟩ := List.mem_filter.mp hl
    exact ⟨leg, elig, List.mem_range.mp lt⟩
  · rintro ⟨l,b⟩ ⟨lb, elig, lt⟩
    obtain ⟨a, chosen, la, opt⟩ := Formations.room_winner (timing l)
    refine ⟨⟨l,a⟩, List.mem_flatMap.mpr ⟨l, List.mem_filter.mpr ⟨List.mem_range.mpr lt, elig⟩,
      List.mem_map.mpr ⟨a, ?_, rfl⟩⟩, room_result_wins (model l lt elig) _ _ _ la lb (opt b lb)⟩
    rw [chosen]; exact List.mem_cons_self

def roomScoreRows (req : Request) (ops) (timing : Nat → List Nat → Nat → Formations.RoomTiming)
    (cfg ids) := (roomScorePlans (req.data cfg ids).eligible (timing cfg ids)).map
      (result ops .score true cfg ids (req.data cfg ids))

/-- The reduced cooperative score search is optimal over the original space
    of all eligible leaders and all 120 legal rooms per leader. -/
theorem cooperative_score_exact (req : Request) (multi : req.multi = true) (ops)
    (timing : Nat → List Nat → Nat → Formations.RoomTiming)
    (model : ∀ cfg ∈ req.configurations, ∀ ids, Search.Selects req.groups 5 ids →
      ∀ l, l < 5 → (req.data cfg ids).eligible l = true → RoomModel (req.data cfg ids) l (timing cfg ids l))
    (p : Search.Policy) {n stop out}
    (finished : Retention.run n stop (tree req p (roomScoreRows req ops timing)) [] = .exact out) :
    Retention.TopN n (Feasible req ops .score) out := by
  apply exact_for_teams req ops .score p _ _ _ finished
  · intro cfg hc ids hi b hb
    obtain ⟨q, hq, rfl⟩ := List.mem_map.mp hb
    exact ⟨q, multi ▸ (room_plans_cover _ (model cfg hc ids hi) ops cfg ids).1 q hq, by rw [multi]⟩
  · intro cfg hc ids hi q hq
    rw [multi] at hq ⊢
    obtain ⟨s, hs, win⟩ := (room_plans_cover _ (model cfg hc ids hi) ops cfg ids).2 q hq
    exact ⟨_, List.mem_map_of_mem hs, win⟩

end Bandori.Single
