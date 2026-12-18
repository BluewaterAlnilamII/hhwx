import Medley.Optimality

/-! Small kernel-reduced regressions at the model boundaries. -/
namespace Bandori.Medley.Checks
open Joint

private def zero : Counts := (⟨0,0⟩, ⟨0,0⟩, ⟨0,0⟩)
private def first : Edge :=
  ⟨zero, (false,false,false), (.member,.leader,.absent), 100⟩
private def middle : Edge :=
  ⟨first.dst, (true,false,false), (.leader,.absent,.member), 40⟩
private def last : Edge :=
  ⟨middle.dst, (false,false,false), (.absent,.absent,.leader), 200⟩

-- A reserved leader consumes no second optional position.
example : last.dst = terminal 1 1 2 := by decide
example : whole Nat.add [[first],[middle],[last]] zero (terminal 1 1 2) = some 340 := by decide
example : through Nat.add [[first]] [[last]] [middle] zero (terminal 1 1 2) = some 340 := by decide
example : through Nat.add [[first]] [[last]] [] zero (terminal 1 1 2) = none := by decide
example : whole Nat.add [[first],[middle],[last]] zero (terminal 2 1 2) = none := by decide
example : whole Nat.add [[first],[middle]] zero (terminal 1 1 1) = none := by decide

private def need := (Block.root [7]).require 15
private def a : Team := [1,2,3,4,5]
private def b : Team := [6,7,8,9,10]
private def c : Team := [11,12,13,14,15]

example : need.indexed a b c = true := by decide
example : need.indexed a b [11,12,13,14,16] = false := by decide
example : need.indexed a b [1,12,13,14,15] = false := by decide
example : need.indexed a c b = true := by decide

-- A stopped search with a feasible incumbent cannot deliver an exact answer.
example (r : Request) (p : Pick) (q : Area) (rest : List Area)
    (h : r.pool.areas = q :: rest) :
    run r [.probe p, .stop, .close true] (start r) = .incomplete (some p) := by
  simp only [start, h, List.map_cons]
  rfl

-- There is a finite justified branching traversal even with no numeric bounds.
theorem owner_then_close (r : Request) (i : Nat) (index : Bool) (q qs)
    (h : r.pool.areas = q :: qs) :
    ∃ tail out, Justified r (.owner i :: tail) (start r) ∧
      run r (.owner i :: tail) (start r) = .exact out := by
  simp only [start, h, List.map_cons, Justified, Safe, true_and, run, step]
  obtain ⟨ok,out,done⟩ := exhaust r index
    ((Block.root q).destinations i ++ qs.map Block.root) none
  exact ⟨_,out,ok,done⟩

end Bandori.Medley.Checks
