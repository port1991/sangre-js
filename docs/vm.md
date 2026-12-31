# Bytecode VM design (Phase 1: design and profiling)

Status: approved by JS Engine · Tek (with revisions noted in section 17). Stage 1 implementation in progress.
Measured on `origin/main` at `5e5e0826` (branch `feat/vm`). `feat/vm` was rebased onto `5e5e0826` and then merged with `5d10a8a5` (mapped arguments).

Goal: run ordinary JavaScript functions from compiled bytecode instead of
walking the AST, without changing what programs do, what Sangre sees through
the Realm and binding API, or how steps and aborts are counted.

The design is our own. `gen_vm.blood` (our generator/async VM) is the only
existing bytecode in the repo and is described in [suspension.md](suspension.md).

## 1. Profiling: where time goes today

Method. `perf`, `gdb` and `valgrind` are not installed, and nothing was
installed. `tools/vmprof/sampler.py` is a small ptrace sampling profiler: it
stops the child before exec, seizes it, catches the exec stop so short runs are
not missed, then interrupts it about 2000 times a second and walks the
frame-pointer chain. `tools/vmprof/agg.py` merges several runs.
`tools/vmprof/time_bench.py` reports median wall time. Every run is pinned to
core 0 with a 1 GiB address-space cap; builds use a 4 GiB cap. Step counts come
from `tools/vmprof/dom_bench.blood.txt`, a harness that runs a script through
`Realm.eval` and prints `steps_used`.

Caveats:
- The CLI (`run_source`) does not go through Realm, so it never collects.
  Benchmarks use `var` loops and modest sizes so they finish under the heap
  limit. Wall times include process teardown, which frees everything the run
  allocated.
- Samples whose leaf is inside libc with no frame pointer are reported as
  `?`. On allocation-heavy benchmarks these are allocator and free paths.
- Sampling slows the run, so percentages are shares, not absolute times.

| Benchmark | What it does | Median ms | Steps | ns/step |
|---|---|---:|---:|---:|
| loop | `for` 1,000,000 iterations, `s += i` | 463.0 | 8,000,012 | 58 |
| prop | 300,000 iterations, 1 write + 4 reads of `o.a..o.d` | 468.1 | 5,997,196 | 78 |
| forof | 300 passes of `for..of` over 1,000 items | 129.2 | 1,211,720 | 107 |
| fib | recursive `fib(23)` | 392.4 | 813,138 | 483 |
| calls | 60,000 calls of `add(a, b)` | 272.1 | 900,013 | 302 |
| closure | 60,000 calls of a counter closure | 263.5 | 840,020 | 314 |
| closure_create | 30,000 creations and calls of a counter closure | 379.0 | 448,549 | 845 |
| strcat | 6,000 times `s += "ab"` | 34.8 | 48,013 | 725 |
| strcat_small | 200 chunks of 100 concats | 16.8 | 163,813 | 103 |
| dom_click | click_counter, 20,000 click dispatches | 156.3 | 31 per click | - |

Profile shares (self = leaf function, inclusive = anywhere on the stack):

- **loop** (3,578 samples): self `std.seek` 16.6%, `eval_expr` 12.0%,
  `str_eq` 8.5%, `eval_ref` 8.2%, `set_property` 7.5%, `Obj.prop_slot`
  4.1%, `hash_bytes` 3.8%. Inclusive `Obj.prop_slot` 30.4%. Global `var`
  reads and writes go through the global object's property list and through
  environment lookups by string.
- **prop** (3,417 samples): self `eval_expr` 14.4%, `Rt.new_env` 9.4%,
  `std.seek` 8.9%, `str_eq` 6.2%. Inclusive `eval_assign` 51.2%,
  `Obj.prop_slot` 22.4%, `get_property` 11.9%, `set_property` 10.7%.
- **forof** (1,014 samples): self `std.seek` 15.9%, `eval_for_of` 9.5%,
  `str_eq` 8.7%, `seek_slow` 8.3%, `set_property` 8.3%. Inclusive
  `eval_for_of` 96.6%, `eval_assign` 47.2%, `Obj.prop_slot` 35.7%,
  `set_property` 28.0%.
- **fib** (3,133 samples): self `?` (libc allocator/free) 39.7%,
  `Rt.new_object` 19.2%. Inclusive `call_user_ex` 52.2%,
  `make_arguments` 25.8%, `new_object` 19.2%.
- **calls** (2,188 samples): self `?` 37.3%, `new_object` 16.1%.
  Inclusive `call_user_ex` 33.8%, `make_arguments` 21.5%.
- **closure** (1,910 samples): self `?` 42.8%, `new_object` 16.2%.
  Inclusive `call_user_ex` 34.7%, `make_arguments` 20.4%.
- **closure_create** (2,714 samples): self `?` 33.5%, `new_object` 25.0%.
  Inclusive `call_user_ex` 40.7%, `eval_var_decl` 30.4%.
- **strcat_small** (117 samples, small): mostly name lookup and assignment;
  inclusive `add` 12.8%. The long `strcat` spends most of its time copying
  and interning ever longer strings (quadratic), which a VM does not change.
- **dom_click** (1,178 samples): inclusive `dispatch_dom_event` 63.6%,
  `invoke_listeners` 60.7%, `call_user_ex` 54.7%, `make_arguments`
  11.3%, `Realm.maybe_gc` 10.1%, `collect_gc` 9.0%.

What this says:

1. Name and property lookup by string is the biggest cost in loops:
   hashing, `seek`, `str_eq`, and scanning property slots. Resolving
   locals to slots at compile time and caching property slots removes most of it.
2. Every non-arrow call allocates a function environment (a `Map<str, Binding>`)
   and an `arguments` object, even when the function never mentions
   `arguments`. On fib, calls and closures this is 20-26% of samples, plus
   the allocator and free work behind `?`.
3. Dispatch itself (`eval_expr` self time, AST node matching, retaining and
   rehoming AST nodes) is 10-15% in loops.
4. Each step costs 58-107 ns in loops and 300-845 ns when calls allocate.
5. DOM event dispatch spends about half its time in listener calls, so faster
   calls help pages directly. GC at quiescent points is about 10%.

## 2. Bytecode format

**Register bytecode.** Each function gets a fixed register window
(`n_regs` slots holding `Value`). Instructions name their source and
destination registers.

Why registers rather than a stack:
- Expressions such as `o.a + o.b + o.c + o.d` compile to loads into
  registers and adds, with no push/pop traffic. Stack code needs roughly
  twice as many instructions, and dispatch is a large share today.
- Locals *are* registers. A local variable is just a fixed register, so a
  local read costs nothing extra.
- Register numbers are known at compile time, which makes precise GC roots
  simple (section 9).

`gen_vm.blood` is stack based. That is fine for suspendable code where the
operand stack must be saved anyway, and it is one reason the two stay separate
at first (section 11).

**Encoding.** An instruction is one `u32`: 8-bit opcode and three 8-bit
operands (registers or small immediates). Wide operands use the next `u32`
word (jump offsets, constant indexes, name indexes). Code is
`Vec<u32>`. 255 registers per function is the limit; a function that needs
more falls back to the tree-walker.

**Constant pool.** Per compiled function: `Vec<Value>` for numbers,
booleans, null, undefined and interned strings, plus `Vec<str>` for property
names and unresolved global names. Constants that are heap handles (strings)
are traced as roots of the compiled function (section 9).

**Side tables.** Per compiled function:
- step charges (section 8),
- inline cache slots (section 6),
- exception handler ranges (section 7),
- source positions for errors,
- a safepoint bitmap or simply "every back-edge and call" rule (section 9).

Opcode groups (draft):
- moves and constants: `Mov`, `LoadConst`, `LoadUndef`, `LoadNull`,
  `LoadBool`, `LoadThis`
- locals and upvalues: `GetUpval`, `SetUpval`, `GetGlobal`, `SetGlobal`
- properties: `GetProp`, `SetProp`, `GetElem`, `SetElem`, `GetGlobal`
- operators: `Add`, `Sub`, ... `StrictEq`, `Lt`, `Not`, `Typeof`
- control: `Jump`, `JumpIfFalse`, `JumpIfTrue`, `LoopBack`
- calls: `Call`, `CallMethod`, `Construct`, `Return`, `Closure`
- exceptions: `Throw`, handler tables
- bookkeeping: `Step` is not an opcode; charges ride on instructions
- hooks: `Eval` reserved for direct eval (section 14)

## 3. Compiler from the existing AST

New file `compile.blood`. Input: the function node already stored in the
program AST (`UserFn.node`, `UserFn.source`). Output: a `Chunk` in
`bytecode.blood`, or "unsupported" with a reason.

Scope resolution:
- A first pass walks the function and assigns each local (`var`, parameters,
  `let`/`const` in the function or its blocks) a register or a slot in the
  function's local area.
- A name not found in the function is looked up in enclosing compiled
  functions. If found, it becomes an *upvalue*: an index into the closure's
  capture list. If it is a global or cannot be resolved statically, it stays a
  by-name lookup (`GetGlobal`), with a cache.
- Block scopes with `let`/`const` reuse registers when lifetimes do not
  overlap. Per-iteration `let` bindings in `for` loops are copied into a
  fresh capture cell each iteration, matching today's `CloneLoopEnv`.

Closures and capture:
- A captured variable lives in a *cell*: a small heap object holding one
  `Value` (stored in a side arena, not by enlarging `Obj`). The closure
  holds a list of cells.
- Variables that are never captured stay in registers and never allocate a
  cell or environment.
- The existing `Env` chain stays for code that still runs in the
  tree-walker, and for `with`, direct eval and other dynamic scopes, which
  fall back (section 12).

Unsupported at first, compiled as fallback: `with`, direct `eval`,
generators and async functions (they stay on `gen_vm`), and any node the
compiler does not handle yet. Fallback is per function, decided at compile
time.

## 4. Dispatch loop and Blood 0.0.26

The VM is one function, `vm_run`, with a loop:

```
loop {
    let ins = code[pc]
    pc += 1
    match opcode(ins) {
        .Add => { ... }
        ...
    }
}
```

Blood 0.0.26 has no computed goto and no tail calls we rely on, so a `match`
on the opcode enum inside a loop is the dispatch. Keeping each arm small and
calling shared helpers (`get_property`, `call_value`, operators in
`ops.blood`) keeps the loop understandable. Operands are decoded with shifts
and masks on the `u32`.

Calls do not recurse in Blood: a JS call pushes a VM frame onto an explicit
frame stack and jumps to the callee's code. This keeps native stack use flat
and makes the frame stack a precise root set. Calls into natives, the
tree-walker, or `gen_vm` go through the existing `call_value`, which still
counts `rt.depth` against `max_depth`. VM-to-VM calls count depth the same
way.

## 5. Calls and frames

A VM frame holds: compiled function index, pc, base register index, caller
frame, `this`, closure/cell list, and the handler stack depth.

Allocation per call today: one `Env` with a string map, and one
`arguments` object for every non-arrow function. The VM:
- puts parameters and locals in registers,
- creates the `arguments` object only if the function (or a nested arrow)
  can observe `arguments`, or if it is sloppy mode with mapped arguments
  that could be observed. The safe first version creates it only when the
  compiler sees the name `arguments` anywhere in the function or nested
  arrows, or when the parameter list is non-simple in ways that alias it.
  If unsure, create it. Observable behavior must not change.
- Main `5d10a8a5` added mapped `arguments` objects (`arguments.blood`): in
  sloppy mode with simple parameters, writes to a parameter and to
  `arguments[i]` update each other, and parameter writes call
  `sync_param_to_args`. Elision is still safe only when nothing can observe
  the object. A function that writes parameters but never names `arguments`
  cannot observe the mapping, so it can skip the object. Direct eval, which
  could name `arguments` later, already forces fallback (section 14).
- keeps `new_target`, `home_obj`, derived-constructor `this` state and
  strictness in the frame, the same way `call_user_ex` stores them in the
  function environment.

`construct_with_target` stays the single construct entry. It calls the
constructor through `call_value`; if the constructor is compiled, the VM
runs it and returns the same result, including derived constructor rules.

## 6. Object layout, shapes and inline caches

Current layout (from DWARF of the CLI built with `--symbols`):
`Obj` is **1264 bytes** on `5e5e0826`. It was 1424 bytes at `2974ccfa`,
before event state moved out of line (`69456d63`). JS Engine reports that
`Obj` grew from 552 to 1264 bytes as features were added. Properties are
`Vec<(str, Property)>`; objects with fewer than 9 slots scan the list, and
larger ones build a hash index (`f52cc4d8`). `delete` marks a slot dead and
keeps it, so slot indexes stay valid. `Env` is 224 bytes, `Property` 56,
`Value` 16.

Rule: **shapes and inline caches must shrink objects, not grow them.** So:
- No new field is added to `Obj` for the VM. Inline caches live in the
  compiled function's side table, one entry per property instruction site.
- A cache entry stores: object id is *not* stored; it stores the slot index,
  the key index, and a guard. On a hit, check `props[slot].0 == key` and not
  dead, then read the value. That is one compare instead of a scan or hash.
- Because GC reuses freed slot ids, a cache also records
  `rt.gc_collections` and is invalid when that changes. Prototype-chain hits
  also guard the prototype id and its collection stamp.
- Shapes (shared hidden classes mapping keys to slots) are a later, optional
  step. If added, the shape id goes in a side table indexed by object id
  (`Vec<u32>` parallel to `rt.objects`), not inside `Obj`. Shape
  transitions can then let small objects drop per-object key strings only if
  JS Engine agrees; that is a memory refactor and is not part of this work.
- Until then the cache works on the current layout, including the small-object
  linear scan path, which it bypasses on a hit.

Expected effect: property-heavy loops (prop, forof, global var access in loop)
lose most of the `Obj.prop_slot`, `seek` and `str_eq` share.

## 7. Exceptions, try/catch/finally

Handlers are a table per compiled function: protected pc range, catch pc,
finally pc, and the register/stack depth to restore. Throwing walks the VM
frame stack from the top, running finally handlers, until a catch is found or
the frame belongs to a tree-walker or `gen_vm` caller. Crossing between
engines uses the existing `Thrown` error path, so a throw in VM code is
caught by a tree-walk `try`, and the reverse.

`break`/`continue`/labeled jumps out of `try` run intervening
`finally` blocks, the same as today's completions. The compiler emits the
finally code once and records pending completion kinds in a register.

Abort errors (step or memory limit) are not catchable today: `tick` sets
`rt.aborted` and the stop is raised again. The VM uses the same stop path,
so `try` cannot catch an abort.

## 8. steps_used and abort semantics (requirement 2)

**Decision: one step is one tick of today's tree-walker, not one bytecode
instruction and not one back-edge.** The VM reproduces today's count exactly.

Today `Interp.tick` does, in order:
1. if `rt.aborted`, raise the stop again;
2. if `heap_limit_bytes > 0` and `heap_bytes` is over it, set aborted with
   "script exceeded the memory limit" and stop;
3. `rt.steps += 1`;
4. if `rt.steps > step_limit`, set aborted with "script exceeded the step
   limit" and stop.

Tick sites:
- once per expression node (`eval_expr`), and once for function and class
  expressions reached through `eval_named`;
- once per statement node (`eval_stmt`);
- once per loop check in `while`, `do` and `for`;
- once per `for-in`/`for-of` iteration;
- once per element in spread iteration and in destructuring rest;
- once per element in Array iteration builtins such as `map` and `filter`;
- once per `gen_vm` instruction in generator/async bodies.

`Realm.begin` resets `steps` and the abort flags at each entry.
`Realm.steps_used` returns `rt.steps` of the most recent entry, including
the step that aborted. `steps_tests` checks that an infinite loop with limit
2000 reports `steps_used == 2001`.

How the VM matches it:
- The compiler assigns each instruction a *charge*: the number of tree-walk
  ticks that the AST nodes folded into that instruction would have caused,
  placed where the tree-walker would have ticked. Most instructions charge 0
  or 1; a folded expression can charge more.
- Before executing an instruction with charge `k > 0`, the VM runs the tick
  logic `k` times, with the same order of checks. Loop back-edges carry the
  loop-check tick. Iterator instructions carry the per-iteration tick.
- Charges are stored beside the code, so instructions that charge 0 pay only
  a compare.
- Builtins are unchanged and keep their own ticks.

Result: `steps_used` is identical for every script, including the aborting
step, and abort reasons and uncatchability are unchanged. Cost: the step check
stays, but it is a counter update instead of a call per AST node.

If exact matching ever proves too costly, the alternative (one step per
instruction or per back-edge) is a visible change to `steps_used` and needs
JS Engine and Sangre agreement first. It is not proposed.

## 9. Safepoints and roots for mid-run GC (requirement 3)

Today GC runs only at quiescent safepoints (after `eval`,
`run_microtasks`, `run_task`, `dispatch_event`, and explicit
`Realm.collect`), because tree-walk temporaries live in native Blood frames
that cannot be scanned. [gc.md](gc.md) plans "Option C": VM safepoints, where
all JS values live in explicit VM stacks and frames.

The VM makes that possible:
- **Roots in VM state:** every register of every live frame (from the frame's
  base to base + `n_regs`), `this` of each frame, each frame's closure
  cells, the callee and `new_target` values, pending exception values, and
  values saved for `finally`.
- **Compiled functions:** constant pools that hold string handles, and the
  cells captured by closures.
- **Frames of other engines:** when a VM call goes out to the tree-walker,
  `gen_vm` or a native, values passed as arguments are rooted by the VM
  frame that holds them. Tree-walker frames above a VM frame still hold
  temporaries in native frames, so a mid-run collection is allowed only when
  every active JS frame is a VM frame (or a `gen_vm` state, which is already
  heap data). Otherwise the request is deferred to the next quiescent point,
  as today.
- **Safepoints:** loop back-edges, calls, returns, allocations, and backward
  jumps. At a safepoint the VM checks a "collect requested" flag set when
  `heap_bytes` passes the GC threshold. Collection never happens in the
  middle of an instruction, so every live register is written.
- **Caches:** inline caches are invalidated by the collection counter
  (section 6), so reused ids cannot produce a stale hit.
- **Released nodes:** nodes released by automatic collections keep going to
  the queue read by `Realm.take_released`. A mid-run collection appends to
  the same queue; no API change.

GC phase 2 can therefore use VM safepoints without changing the collector's
mark logic beyond adding "trace VM frames" to the root set.

## 10. Realm and binding signatures (requirement 1), and DOM calls (requirement 4)

**Requirement 1.** No public signature changes. `Realm.create_realm`,
`eval`, `run_microtasks`, `queue_task`, `run_task`,
`dispatch_event`, `nodes_destroyed`, `release_callback`,
`set_limits`, `heap_stats`, `collect`, `take_released`,
`wrapper_nodes`, `output`, `aborted` and `steps_used` keep their
signatures and behavior. `sangre_js.binding` types and `Host` are
untouched. `Realm.run_microtasks` stays the only microtask drain; the VM
never drains jobs itself. Promise reactions are queued exactly as today.

The VM flag is internal (section 12). If a runtime switch is wanted for
testing, it can be an environment variable read by the CLI or a test-only
setter agreed with JS Engine; it is not added to the Realm API without
approval.

**Requirement 4.** DOM bindings are native functions. A VM `Call` to a
native goes through the existing `call_value` -> `call_native` path, with
the same `mut host`. The VM adds no new way for host code to enter JS.
When a native or the event dispatcher needs to call a JS listener, it already
calls `call_value`. That call lands in `call_user_ex`, which chooses VM or
tree-walker for that function. So:
- host -> JS entry points (`dispatch_event`, `run_task`) stay as they are;
- JS -> DOM -> JS callback nesting works because the VM frame stack is
  explicit and the outer VM frame is saved while the nested call runs;
- there is no re-entry from host calls into a second VM loop beyond the
  normal nested `call_value`.

`dom_click` spends about 55% of samples under `call_user_ex`, so listeners
benefit from compiled calls.

## 11. Generators and async: gen_vm.blood (requirement 5)

`gen_vm.blood` is a stack VM for generator and async bodies. It delegates
pure subexpressions to `eval_expr`, looks up variables by name, and saves
its pc, operand stack, environments and handlers in `GenState` when it
yields or awaits.

Plan: **coexist, do not merge, in the first VM stages.**
- Generator and async functions are never compiled by the new compiler. They
  keep running on `gen_vm`, unchanged.
- A normal function compiled to the new VM that calls a generator gets the
  generator object through the existing call path. A generator body that
  calls a normal function goes through `call_value`, which may run the new
  VM. Values cross as `Value`, as today.
- `await` resumes from jobs drained by `Realm.run_microtasks`. Resuming
  enters `gen_vm` as today; if the resumed code calls compiled functions,
  they run on the new VM through `call_value`.
- Later, once the register VM is the default, generator bodies can be compiled
  to register bytecode with suspend points that save registers instead of an
  operand stack. That is a separate milestone and must keep suspension
  semantics from suspension.md.

## 12. Side-by-side rollout and the parity gate (requirement 6)

- The tree-walker stays the default. The VM is off unless a flag is set
  (CLI environment variable or test-only switch, agreed with JS Engine).
- With the flag on, each function is compiled on first call if the compiler
  supports all its nodes; otherwise it runs in the tree-walker. Both engines
  share `Rt`, objects, environments for fallback code, and the call path.
- Differential testing: run the corpus and the vendored test262 subset twice,
  flag off and flag on, and compare completion, output, errors,
  `steps_used`, and abort behavior test by test. Tests are selected by
  feature metadata, never cherry-picked.
- **Gate before switching the default:** identical results on the whole
  corpus and the whole test262 subset, with the same pass set, not only the
  same pass count. Current baselines on main: test262 core 8754/9097, widened
  26005/26946. JS Engine is fixing core interpreter failures, so these
  baselines will rise; the gate is parity with whatever main passes at the
  time, measured on the same commit.
- Fallback reasons are counted so we can see which features still need
  compiler support.

## 13. Shared-file interface points for sign-off

VM code lives in new files: `bytecode.blood`, `compile.blood`,
`vm.blood`. Proposed touches to shared files, all needing JS Engine
approval:

1. `interp.blood`, `call_user_ex`: one branch, after the generator/async
   check, "if VM enabled and this function has compiled code (or can be
   compiled), run `vm_run`". JS Engine will ping before its call path is
   touched. Until then the VM can be driven from tests through its own entry.
2. `heap.blood`, `Rt`: side tables for compiled chunks, cells, and
   optional shape ids, plus the VM frame stack while running, so GC can trace
   them. No change to `Obj`.
3. GC root tracing: add VM frames, cells and chunk constants to the root set
   when mid-run collection is enabled.
4. `value.blood`: no change planned. `UserFn` keeps its AST node.
5. `run.blood` (CLI): optional flag read, only if CLI benchmarking needs it.

Not touched: `realm.blood` signatures, `binding.blood`, DOM files,
`ops.blood` semantics, `gen_vm.blood`.

## 14. Eval hook

JS Engine plans direct and indirect eval, which touches the call path, and
will send a design. The VM leaves room for it:
- Indirect eval is an ordinary call to the `eval` function and needs no
  special opcode.
- Direct eval is compiled to a reserved `Eval` instruction that passes the
  current frame's scope (registers, cells, and a scope descriptor mapping
  names to slots) to the eval implementation. Until that design lands,
  any function containing direct eval is marked unsupported and runs in the
  tree-walker.
- Direct eval can add bindings to a scope at runtime. Functions that contain
  it, and functions enclosing it, must not assume fixed slots for names eval
  could introduce. The compiler records this, so the later eval design can
  choose between falling back and using a dynamic scope object.

## 15. Performance targets

Based on section 1, for the same benchmarks:
- loop and prop: at least 3x faster. Name lookup becomes register access and
  property access becomes a cache hit; together these are about 30-50% of
  samples, and dispatch overhead adds more.
- calls, closure, fib: at least 2x faster, from dropping per-call
  environments and unobserved `arguments` objects (20-26% plus allocator
  time) and flat VM frames.
- forof: at least 2x faster.
- dom_click: at least 1.5x faster, since about half the time is in listener
  calls and part is host and GC work.
- strcat: no target beyond parity; string copying dominates.

Targets are checked with the same pinned timing method, VM flag off versus on.

## 16. Staged milestones

1. `bytecode.blood` and `compile.blood`: chunks, scope resolution, charges.
   Unit tests that compile and disassemble. No shared-file edits.
2. `vm.blood`: dispatch for expressions, locals, operators, branches and
   loops, called from tests. Differential tests against the tree-walker,
   including `steps_used`.
3. Calls and frames, closures and cells, `arguments` elision.
4. Properties with inline caches, globals.
5. Exceptions and finally.
6. Integration branch in `call_user_ex` after JS Engine approval; flag;
   corpus and test262 parity runs.
7. DOM listeners and host callbacks under the flag.
8. Mid-run GC safepoints with GC phase 2.
9. Default switch only after the parity gate.
10. Later: generators/async on the register VM, shapes in side tables.

## 17. Approved decisions (JS Engine · Tek review)

The open questions below were resolved as follows:

1. **Steps (revises section 8):** Drop exact tree-walker parity. `steps_used`
   must be deterministic and monotonic for a given program and mode. The
   compiler precomputes each basic block's cost and charges it at back-edges,
   calls and returns, checking the abort there (overshoot bounded by the
   largest block). Aborting entries still report `Aborted` and stay
   uncatchable. Parity gates compare outputs and pass/fail, not step counts.
   `DESIGN.md` will be updated only when the VM becomes the default.
2. **Compiled code ownership (revises section 13):** Add `code: Option<u32>`
   on `UserFn` pointing into `Rt.chunks`, so compiled chunks are traced and
   freed with their owning function under GC. Side tables on `Rt` are used
   only for state with no owning function.
3. **Enabling (revises section 10 & 12):** Binding structs stay unchanged.
   Add additive `Realm.set_exec_mode(mode)` (`Tree` default), CLI `--vm`,
   and `--vm` pass-through in `tools/test262.py`.
4. **Call path & eval (revises section 13 & 14):** Land the `call_user_ex`
   branch now, behind the flag and off by default. Functions whose body or
   nested arrows contain a direct `eval(...)` call stay on the tree-walker.
   Keep the reserved `Eval` opcode.
5. **`arguments` elision (revises section 5):** Skip creating the `arguments`
   object only if (a) the identifier `arguments` does not appear in the body,
   parameter list (including defaults), or any nested arrow's body or params,
   (b) there is no direct `eval` in any of those, and (c) the function is not
   an arrow. Nested non-arrow functions and class bodies do not count. Ignore
   legacy `fn.arguments`/`caller`. Use `arguments.blood`'s creation entry
   point when `arguments` is needed.

### Original open questions

1. Is the exact step matching in section 8 acceptable, including the cost of
   charges on hot loops?
2. Is a side table on `Rt` for compiled chunks and cells acceptable, rather
   than a field on `UserFn`?
3. How should tests and the CLI turn the VM on without changing the Realm API?
4. When can the `call_user_ex` branch be added, given the planned eval work?
5. For `arguments` elision, is "the name `arguments` does not appear in
   the function or nested arrows" enough, or should sloppy mapped arguments
   always allocate?
