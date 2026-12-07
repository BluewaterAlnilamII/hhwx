import Std

/-! Feasible space and comparison for the single-song search on normalized inputs. Scores
    and powers are represented by order-preserving integer keys. -/
namespace Bandori.Single.Search

/-- Descending lexicographic order. Negated identifiers encode ascending ties. -/
def atLeast : List Int → List Int → Bool
  | _, [] => true
  | [], _ :: _ => false
  | a :: as, b :: bs =>
    if a = b then atLeast as bs else decide (b < a)

theorem atLeast_total (a b : List Int) : atLeast a b = true ∨ atLeast b a = true := by
  induction a generalizing b with
  | nil => cases b <;> simp [atLeast]
  | cons a as ih =>
    cases b with
    | nil => simp [atLeast]
    | cons b bs =>
      by_cases h : a = b
      · subst b
        simpa [atLeast] using ih bs
      · simp [atLeast, h, Ne.symm h]
        omega

theorem atLeast_trans {a b c : List Int} (hab : atLeast a b = true)
    (hbc : atLeast b c = true) : atLeast a c = true := by
  induction a generalizing b c with
  | nil => cases b <;> cases c <;> simp_all [atLeast]
  | cons a as ih =>
    cases b with
    | nil => cases c <;> simp_all [atLeast]
    | cons b bs =>
      cases c with
      | nil => rfl
      | cons c cs =>
        by_cases ab : a = b <;> by_cases bc : b = c
        · subst b; subst c
          simpa [atLeast] using ih (by simpa [atLeast] using hab) (by simpa [atLeast] using hbc)
        · subst b; simpa [atLeast, bc] using hbc
        · subst c; simpa [atLeast, ab] using hab
        · simp [atLeast, ab] at hab
          simp [atLeast, bc] at hbc
          have h : c < a := by omega
          simp [atLeast, Int.ne_of_gt h, h]

structure Candidate where
  target : Int
  average : Int
  power : Int
  cards : List Nat
  room : List Nat
  configuration : Nat

/-- For one request, all card lists have length five, and all room lists have
    the same length (zero or five), as in the Rust comparator. -/
def key (s : Candidate) : List Int :=
  [s.target, s.average, s.power] ++ s.cards.map (fun (id : Nat) => -(id : Int)) ++
    s.room.map (fun (id : Nat) => -(id : Int)) ++ [-(s.configuration : Int)]

def wins (a b : Candidate) : Prop := atLeast (key a) (key b) = true

theorem wins_refl (a : Candidate) : wins a a :=
  (atLeast_total (key a) (key a)).elim id id

theorem wins_trans {a b c : Candidate} : wins a b → wins b c → wins a c :=
  atLeast_trans

theorem better_target {a b : Candidate} (h : b.target < a.target) : wins a b := by
  simp [wins, key, atLeast, Int.ne_of_gt h, h]

inductive Hint where
  | unknown
  | impossible
  | upper (value : Int)

inductive Tree where
  | empty
  | leaf (candidate : Candidate)
  | branch (hint : Hint) (left right : Tree)

def Contains : Tree → Candidate → Prop
  | .empty, _ => False
  | .leaf a, s => s = a
  | .branch _ l r, s => Contains l s ∨ Contains r s

def Hint.Sound (h : Hint) (p : Candidate → Prop) : Prop :=
  match h with
  | .unknown => True
  | .impossible => ∀ a, ¬ p a
  | .upper u => ∀ a, p a → a.target ≤ u

def Valid : Tree → Prop
  | .empty | .leaf _ => True
  | .branch h l r => h.Sound (Contains (.branch h l r)) ∧ Valid l ∧ Valid r

def cut : Hint → Option Candidate → Bool
  | .impossible, _ => true
  | .upper u, some a => decide (u < a.target)
  | _, _ => false

/-- One physical card per selected character, in character-group order. The
    input groups already exclude disabled cards and partition the active roster. -/
inductive Selects : List (List Nat) → Nat → List Nat → Prop where
  | done : Selects [] 0 []
  | skip : Selects gs k ids → Selects (g :: gs) k ids
  | take : c ∈ g → Selects gs k ids → Selects (g :: gs) (k + 1) (c :: ids)

theorem selects_length {gs k ids} (h : Selects gs k ids) : ids.length = k := by
  induction h with
  | done => rfl
  | skip _ ih => exact ih
  | take _ _ ih => simp [ih]

theorem selects_zero {gs ids} (h : Selects gs 0 ids) : ids = [] :=
  List.length_eq_zero_iff.mp (selects_length h)

theorem selects_empty (gs) : Selects gs 0 [] := by
  induction gs with
  | nil => exact .done
  | cons _ _ ih => exact .skip ih

def forest (hint : Tree → Tree → Hint) : List Tree → Tree
  | [] => .empty
  | t :: ts =>
    let r := forest hint ts
    .branch (hint t r) t r

theorem forest_contains (hint) (ts : List Tree) (s : Candidate) :
    Contains (forest hint ts) s ↔ ∃ t ∈ ts, Contains t s := by
  induction ts with
  | nil => simp [forest, Contains]
  | cons t ts ih =>
    simp only [forest, Contains, ih, List.mem_cons]
    constructor
    · rintro (hl | ⟨t', ht, hs⟩)
      · exact ⟨t, Or.inl rfl, hl⟩
      · exact ⟨t', Or.inr ht, hs⟩
    · rintro ⟨t', rfl | ht, hs⟩
      · exact Or.inl hs
      · exact Or.inr ⟨t', ht, hs⟩

/-- Binary skip/take representation of the increasing-group search. `finish`
    contains the legal evaluated formations for the completed card selection. -/
def teams (hint : Tree → Tree → Hint) :
    List (List Nat) → Nat → (List Nat → Tree) → Tree
  | [], 0, finish => finish []
  | [], _ + 1, _ => .empty
  | _ :: _, 0, finish => finish []
  | g :: gs, k + 1, finish =>
    let skip := teams hint gs (k + 1) finish
    let take := forest hint (g.map fun c => teams hint gs k (fun tail => finish (c :: tail)))
    .branch (hint skip take) skip take

theorem teams_contains (hint) (gs k finish s) :
    Contains (teams hint gs k finish) s ↔ ∃ ids, Selects gs k ids ∧ Contains (finish ids) s := by
  induction gs generalizing k finish with
  | nil =>
    cases k with
    | zero =>
      constructor
      · intro hs; exact ⟨[], .done, hs⟩
      · rintro ⟨ids, h, hs⟩; cases h; exact hs
    | succ k =>
      constructor
      · exact False.elim
      · rintro ⟨ids, h, _⟩; cases h
  | cons g gs ih =>
    cases k with
    | zero =>
      constructor
      · intro hs; exact ⟨[], selects_empty _, hs⟩
      · rintro ⟨ids, h, hs⟩
        rw [selects_zero h] at hs
        exact hs
    | succ k =>
      simp only [teams, Contains, forest_contains]
      constructor
      · rintro (hs | ⟨t, ht, hs⟩)
        · obtain ⟨ids, ht, hs'⟩ := (ih _ _).mp hs
          exact ⟨ids, .skip ht, hs'⟩
        · obtain ⟨c, hc, rfl⟩ := List.mem_map.mp ht
          obtain ⟨tail, ht, hs'⟩ := (ih _ _).mp hs
          exact ⟨c :: tail, .take hc ht, hs'⟩
      · rintro ⟨ids, ht, hs⟩
        cases ht with
        | skip h => exact Or.inl ((ih _ _).mpr ⟨ids, h, hs⟩)
        | take hc h =>
          exact Or.inr ⟨_, List.mem_map.mpr ⟨_, hc, rfl⟩, (ih _ _).mpr ⟨_, h, hs⟩⟩

def space (hint : Tree → Tree → Hint) (configs : List Nat) (gs : List (List Nat))
    (evaluate : Nat → List Nat → List Candidate) : Tree :=
  forest hint (configs.map fun cfg =>
    teams hint gs 5 (fun ids => forest hint ((evaluate cfg ids).map Tree.leaf)))

def Legal (configs : List Nat) (gs : List (List Nat)) (evaluate : Nat → List Nat → List Candidate)
    (s : Candidate) : Prop :=
  ∃ cfg ∈ configs, ∃ ids, Selects gs 5 ids ∧ s ∈ evaluate cfg ids

theorem space_contains (hint configs gs evaluate s) :
    Contains (space hint configs gs evaluate) s ↔ Legal configs gs evaluate s := by
  unfold space Legal
  rw [forest_contains]
  constructor
  · rintro ⟨t, ht, hs⟩
    obtain ⟨cfg, hc, rfl⟩ := List.mem_map.mp ht
    obtain ⟨ids, hi, hs⟩ := (teams_contains ..).mp hs
    obtain ⟨t, ht, hs⟩ := (forest_contains ..).mp hs
    obtain ⟨a, ha, rfl⟩ := List.mem_map.mp ht
    exact ⟨cfg, hc, ids, hi, (show s = a from hs) ▸ ha⟩
  · rintro ⟨cfg, hc, ids, hi, hs⟩
    refine ⟨_, List.mem_map.mpr ⟨cfg, hc, rfl⟩, (teams_contains ..).mpr ⟨ids, hi, ?_⟩⟩
    exact (forest_contains ..).mpr ⟨_, List.mem_map.mpr ⟨s, hs, rfl⟩, rfl⟩

/-- Prove the search invariant locally when constructing a branch. An unknown
    bound needs no numeric evidence and keeps both children open. -/
structure Policy where
  hint : Tree → Tree → Hint
  safe : ∀ l r, Valid l → Valid r →
    (hint l r).Sound (fun a => Contains l a ∨ Contains r a)

def Policy.noPruning : Policy := ⟨fun _ _ => .unknown, fun _ _ _ _ => True.intro⟩

theorem Policy.forest_valid (p : Policy) (ts : List Tree)
    (h : ∀ t ∈ ts, Valid t) : Valid (forest p.hint ts) := by
  induction ts with
  | nil => trivial
  | cons t ts ih =>
    have hl := h t (by simp)
    have hr := ih (fun a ha => h a (by simp [ha]))
    exact ⟨p.safe _ _ hl hr, hl, hr⟩

theorem Policy.teams_valid (p : Policy) (gs k finish)
    (h : ∀ ids, Valid (finish ids)) : Valid (teams p.hint gs k finish) := by
  induction gs generalizing k finish with
  | nil => cases k with
           | zero => exact h []
           | succ _ => trivial
  | cons g gs ih =>
    cases k with
    | zero => exact h []
    | succ k =>
      have hl := ih (k + 1) finish h
      have hr : Valid (forest p.hint (g.map fun c =>
          teams p.hint gs k (fun ids => finish (c :: ids)))) := by
        apply p.forest_valid
        intro t ht
        obtain ⟨c, _, rfl⟩ := List.mem_map.mp ht
        exact ih k _ (fun ids => h (c :: ids))
      exact ⟨p.safe _ _ hl hr, hl, hr⟩

theorem Policy.space_valid (p : Policy) (configs gs evaluate) :
    Valid (space p.hint configs gs evaluate) := by
  apply p.forest_valid
  intro t ht
  obtain ⟨cfg, _, rfl⟩ := List.mem_map.mp ht
  apply p.teams_valid
  intro ids
  apply p.forest_valid
  intro t ht
  obtain ⟨_, _, rfl⟩ := List.mem_map.mp ht
  trivial

end Bandori.Single.Search
