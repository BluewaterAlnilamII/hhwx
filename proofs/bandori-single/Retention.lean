import Search

/-! Bounded ranking of distinct physical rosters. -/
namespace Bandori.Single.Retention
open Bandori.Single.Search

def rosterKey (a : Candidate) := a.cards.mergeSort (· ≤ ·)

private def cmp (a b : Candidate) := atLeast (key a) (key b)

/-- The flat list keeps its existing representative on comparison ties. A
    strictly better duplicate removes that representative and appends itself. -/
def insertCandidate (a : Candidate) : List Candidate → List Candidate
  | [] => [a]
  | b :: bs =>
    if rosterKey a = rosterKey b then
      if atLeast (key b) (key a) then b :: bs else bs ++ [a]
    else b :: insertCandidate a bs

def update (limit : Nat) (old : List Candidate) (a : Candidate) : List Candidate :=
  ((insertCandidate a old).mergeSort cmp).take limit

/-- The implementation may return immediately for a rejected duplicate. Its
    already sorted, bounded retained list is unchanged by sorting and taking. -/
theorem rejected_unchanged {a : Candidate} {old : List Candidate} {limit : Nat}
    (rejected : insertCandidate a old = old) (ordered : old.Pairwise wins)
    (bounded : old.length ≤ limit) : update limit old a = old := by
  rw [update, rejected, List.mergeSort_of_sorted (le := cmp) ordered, List.take_of_length_le bounded]

private theorem sorted (rows : List Candidate) : (rows.mergeSort cmp).Pairwise wins := by
  apply List.sorted_mergeSort (le := cmp)
  · intro a b c
    exact @wins_trans a b c
  · intro a b
    exact Bool.or_eq_true_iff.mpr (atLeast_total (key a) (key b))

/-- A completed five-card choice emits only its best legal formation. -/
def teamWinner (rows : List Candidate) := (rows.mergeSort cmp).take 1

theorem teamWinner_spec (rows : List Candidate) :
    teamWinner rows ⊆ rows ∧ ∀ a ∈ rows, ∃ b ∈ teamWinner rows, wins b a := by
  have perm := List.mergeSort_perm rows cmp
  refine ⟨fun _ h => perm.subset ((List.take_sublist ..).subset h), ?_⟩
  intro a ha
  have mem := perm.mem_iff.mpr ha
  have ord := sorted rows
  unfold teamWinner
  cases eq : rows.mergeSort cmp with
  | nil => simp [eq] at mem
  | cons b bs =>
    rw [eq] at mem ord
    refine ⟨b, by simp, ?_⟩
    rcases List.mem_cons.mp mem with rfl | rest
    · exact wins_refl _
    · exact (List.pairwise_cons.mp ord).1 _ rest

/-- A candidate is represented by its own roster or is beaten by every row
    of a full list. This also requires the best formation for each retained roster. -/
def Covered (limit : Nat) (rows : List Candidate) (a : Candidate) : Prop :=
  (∃ b ∈ rows, rosterKey b = rosterKey a ∧ wins b a) ∨
    (rows.length = limit ∧ ∀ b ∈ rows, wins b a)

structure TopN (limit : Nat) (legal : Candidate → Prop) (rows : List Candidate) : Prop where
  ordered : rows.Pairwise wins
  unique : (rows.map rosterKey).Nodup
  bounded : rows.length ≤ limit
  attained : ∀ b ∈ rows, legal b
  covers : ∀ a, legal a → Covered limit rows a

theorem Covered.trans {n rows a b} (h : Covered n rows b)
    (same : rosterKey b = rosterKey a) (better : wins b a) : Covered n rows a := by
  rcases h with ⟨c, hc, keyEq, win⟩ | ⟨full, all⟩
  · exact .inl ⟨c, hc, keyEq.trans same, wins_trans win better⟩
  · exact .inr ⟨full, fun c hc => wins_trans (all c hc) better⟩

theorem TopN.transfer {n rows p q} (h : TopN n p rows)
    (legal : ∀ a, p a → q a)
    (representative : ∀ a, q a → ∃ b, p b ∧ rosterKey b = rosterKey a ∧ wins b a) :
    TopN n q rows := by
  refine { h with attained := fun b hb => legal b (h.attained b hb), covers := ?_ }
  intro a ha
  obtain ⟨b, hb, keyEq, better⟩ := representative a ha
  exact (h.covers b hb).trans keyEq better

/-- Exactly the three effects of inserting into the Rust list before sorting. -/
private inductive Insertion (a : Candidate) : List Candidate → List Candidate → Prop where
  | keep {xs} (rep : ∃ b ∈ xs, rosterKey b = rosterKey a ∧ wins b a) : Insertion a xs xs
  | replace (pre post : List Candidate) (b : Candidate) (same : rosterKey a = rosterKey b)
      (improves : ¬ wins b a) :
      Insertion a (pre ++ b :: post) (pre ++ post ++ [a])
  | fresh (xs) (unused : rosterKey a ∉ xs.map rosterKey) : Insertion a xs (xs ++ [a])

private theorem insertion (a : Candidate) (old : List Candidate) :
    Insertion a old (insertCandidate a old) := by
  induction old with
  | nil => exact .fresh [] (by simp)
  | cons b bs ih =>
    simp only [insertCandidate]
    split
    next same =>
      split
      next better => exact .keep ⟨b, .head _, same.symm, better⟩
      next worse => exact .replace [] bs b same worse
    next diff =>
      generalize eq : insertCandidate a bs = tail at ih ⊢
      cases ih with
      | keep rep =>
        obtain ⟨c, hc, h⟩ := rep
        exact .keep ⟨c, .tail _ hc, h⟩
      | replace pre post c same improves => exact .replace (b :: pre) post c same improves
      | fresh xs unused => exact .fresh (b :: bs) (by simpa using And.intro diff unused)

private theorem take_covers {xs : List Candidate} (n : Nat) (ordered : xs.Pairwise wins)
    {a} (ha : a ∈ xs) : Covered n (xs.take n) a := by
  by_cases kept : a ∈ xs.take n
  · exact .inl ⟨a, kept, rfl, wins_refl _⟩
  · have long : n ≤ xs.length := by
      by_cases h : n ≤ xs.length
      · exact h
      · exact False.elim (kept (by rwa [List.take_of_length_le (by omega)]))
    rw [← List.take_append_drop n xs] at ha ordered
    exact .inr ⟨List.length_take_of_le long, fun b hb =>
      (List.pairwise_append.mp ordered).2.2 b hb a ((List.mem_append.mp ha).resolve_left kept)⟩

private theorem update_top {n p old} (h : TopN n p old) (a : Candidate) :
    TopN n (fun b => b = a ∨ p b) (update n old a) := by
  have change := insertion a old
  unfold update
  generalize eq : insertCandidate a old = ins at change ⊢
  clear eq
  have orig : ∀ b ∈ ins, b = a ∨ b ∈ old := by
    cases change with
    | keep => exact fun _ hb => .inr hb
    | fresh _ _ => intro b hb; simpa [or_comm] using hb
    | replace pre post prev _ _ =>
      intro b hb
      simp only [List.mem_append, List.mem_cons, List.not_mem_nil, or_false] at hb ⊢
      rcases hb with (hp | ht) | rfl
      · exact .inr (.inl hp)
      · exact .inr (.inr (.inr ht))
      · exact .inl rfl
  have keys : (ins.map rosterKey).Nodup ∧ old.length ≤ ins.length := by
    have unique := h.unique
    cases change with
    | keep => exact ⟨unique, Nat.le_refl _⟩
    | replace pre post b same _ =>
      have perm := List.perm_middle (a := rosterKey b) (l₁ := post.map rosterKey) (l₂ := [])
      simp only [List.map_append, List.map_cons, List.map_nil, same, List.append_assoc] at unique ⊢
      refine ⟨?_, by simp⟩
      apply (perm.append_left _).nodup_iff.mpr
      simpa using unique
    | fresh xs unused =>
      have perm := List.perm_middle (a := rosterKey a) (l₁ := old.map rosterKey) (l₂ := [])
      exact ⟨by simpa using perm.nodup_iff.mpr (by simpa using And.intro unused unique), by simp⟩
  have rep : ∀ b, b = a ∨ b ∈ old → ∃ c ∈ ins, rosterKey c = rosterKey b ∧ wins c b := by
    cases change with
    | keep found =>
      rintro b (rfl | hb)
      · exact found
      · exact ⟨b, hb, rfl, wins_refl _⟩
    | fresh xs _ =>
      rintro b (rfl | hb)
      · exact ⟨_, by simp, rfl, wins_refl _⟩
      · exact ⟨b, List.mem_append_left _ hb, rfl, wins_refl _⟩
    | replace pre post prev same improves =>
      rintro b (rfl | hb)
      · exact ⟨_, by simp, rfl, wins_refl _⟩
      · simp only [List.mem_append, List.mem_cons] at hb
        rcases hb with hp | rfl | ht
        · exact ⟨b, by simp [hp], rfl, wins_refl _⟩
        · exact ⟨a, by simp, same, (atLeast_total _ _).resolve_left improves⟩
        · exact ⟨b, by simp [ht], rfl, wins_refl _⟩
  have perm := List.mergeSort_perm ins cmp
  have sub := List.take_sublist n (ins.mergeSort cmp)
  have rank : ∀ b, b = a ∨ b ∈ old → Covered n ((ins.mergeSort cmp).take n) b := by
    intro b hb
    obtain ⟨c, hc, same, win⟩ := rep b hb
    exact (take_covers n (sorted ins) (perm.mem_iff.mpr hc)).trans same win
  refine ⟨(sorted ins).sublist sub,
    (((perm.map rosterKey).nodup_iff.mpr keys.1).sublist (sub.map _)),
    List.length_take_le .., fun b hb => (orig b (perm.mem_iff.mp (sub.subset hb))).imp_right (h.attained b), ?_⟩
  rintro s (rfl | hs)
  · exact rank _ (.inl rfl)
  rcases h.covers s hs with ⟨b, hb, same, win⟩ | ⟨full, floor⟩
  · exact (rank b (.inr hb)).trans same win
  right
  refine ⟨List.length_take_of_le (by rw [perm.length_eq, ← full]; exact keys.2), ?_⟩
  by_cases good : wins a s
  · intro b hb
    exact (orig b (perm.mem_iff.mp (sub.subset hb))).elim (fun eq => eq.symm ▸ good) (floor b)
  · have lower : ∀ b ∈ old, wins b a := by
      intro b hb
      exact (atLeast_total (key b) (key a)).resolve_right (fun ab => good (wins_trans ab (floor b hb)))
    change ∀ b ∈ (ins.mergeSort cmp).take n, wins b s
    cases change with
    | keep => simpa [List.mergeSort_of_sorted (le := cmp) h.ordered, ← full] using floor
    | replace pre post b _ improves => exact False.elim (improves (lower b (by simp)))
    | fresh xs _ =>
      have ord : (old ++ [a]).Pairwise wins := List.pairwise_append.mpr
        ⟨h.ordered, by simp, fun b hb c hc => (List.mem_singleton.mp hc) ▸ lower b hb⟩
      simpa [List.mergeSort_of_sorted (le := cmp) ord, ← full,
        List.take_append_of_le_length] using floor

/-- Only a full list supplies a score threshold. Search.cut uses strict inequality. -/
private def threshold (n : Nat) (rows : List Candidate) :=
  if rows.length = n then rows.getLast? else none

inductive Outcome where
  | exact (rows : List Candidate)
  | incomplete (rows : List Candidate)

def run (n : Nat) (stop : Tree → Bool) (t : Tree) (rows : List Candidate) : Outcome :=
  if stop t then .incomplete rows else
    match t with
    | .empty => .exact rows
    | .leaf a => .exact (update n rows a)
    | .branch h l r =>
      if cut h (threshold n rows) then .exact rows else
        match run n stop l rows with
        | .incomplete partialRows => .incomplete partialRows
        | .exact leftRows => run n stop r leftRows

private theorem cut_covers {n rows p} (rank : TopN n p rows) {hint q}
    (sound : Hint.Sound hint q) (pruned : cut hint (threshold n rows) = true) :
    ∀ a, q a → Covered n rows a := by
  intro a ha
  cases hint with
  | unknown => contradiction
  | impossible => exact False.elim (sound a ha)
  | upper u =>
    unfold threshold at pruned
    split at pruned
    next full =>
      cases last : rows.getLast? with
      | none => simp [last, cut] at pruned
      | some b =>
        have below : u < b.target := by simpa [last, cut] using pruned
        have better : wins b a := better_target (Int.lt_of_le_of_lt (sound a ha) below)
        obtain ⟨pre, eq⟩ := List.getLast?_eq_some_iff.mp last
        have ord := eq ▸ rank.ordered
        refine .inr ⟨full, ?_⟩
        rw [eq]
        intro c hc
        rcases List.mem_append.mp hc with fromPre | fromLast
        · exact wins_trans ((List.pairwise_append.mp ord).2.2 _ fromPre b (by simp)) better
        · exact (List.mem_singleton.mp fromLast).symm ▸ better
    next => contradiction

private theorem run_top {n stop} (t : Tree) (valid : Valid t) {p rows out}
    (prior : TopN n p rows) (done : run n stop t rows = .exact out) :
    TopN n (fun a => p a ∨ Contains t a) out := by
  induction t generalizing p rows out with
    | empty =>
      simp only [run] at done
      split at done <;> try contradiction
      cases done
      simpa only [Contains, or_false] using prior
    | leaf a =>
      simp only [run] at done
      split at done <;> try contradiction
      cases done
      simpa only [Contains, or_comm] using update_top prior a
    | branch h l r ihl ihr =>
      rw [run] at done
      split at done <;> try contradiction
      obtain ⟨sound, vl, vr⟩ := valid
      split at done
      next pruned =>
        cases done
        exact { prior with
          attained := fun b hb => .inl (prior.attained b hb)
          covers := fun a ha => ha.elim (prior.covers a) (cut_covers prior sound pruned a) }
      next opened =>
        cases hl : run n stop l rows with
        | incomplete _ => simp [hl] at done
        | exact leftRows =>
          have leftRank := ihl vl prior hl
          have rightDone : run n stop r leftRows = .exact out := by simpa only [hl] using done
          have rightRank := ihr vr leftRank rightDone
          simpa only [Contains, or_assoc] using rightRank

theorem exact_top_n {n stop t out} (valid : Valid t)
    (done : run n stop t [] = .exact out) : TopN n (Contains t) out := by
  have empty : TopN n (fun _ => False) [] := ⟨by simp, by simp, by simp, by simp, by simp⟩
  simpa only [false_or] using run_top t valid empty done

end Bandori.Single.Retention
