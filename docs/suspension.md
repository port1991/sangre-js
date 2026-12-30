# Suspending and Resuming Generator and Async Function Bodies

## Problem

`sangre-js` is a tree-walking interpreter: normal JavaScript functions evaluate by recursing on Blood's native call stack (`eval_stmt` / `eval_expr`). Generators (`function*`) and async functions (`async function`) must suspend mid-expression at `yield`, `yield*`, and `await`—potentially inside nested loops, `try / catch / finally` blocks, `for-of` iterators, and compound expressions—and resume later with a normal value, a thrown exception, or a forced `return(v)` that still runs `finally` blocks and closes active iterators.

Normal (non-generator, non-async) functions must pay near-zero hot-path cost.

## Options Evaluated

### (a) Blood language features (effects / continuations / fibers)
Checked Blood 0.0.26 (`share/guide/effects.md`, `share/guide/concurrency.md`, `share/guide/language.md`).

In Blood 0.0.26, "effects" are capability services (`service` / `layer` / `provide`) and typed failures (`fails` / `try` / `catch`). Blood does **not** expose resumable algebraic effect handlers, first-class continuations, or user-level stackful coroutines/fibers. (`std.tasks.Tasks` runs OS threads in native builds; VM fibers exist only internally inside `blood test --engine vm`.)

**Verdict:** Not available in Blood 0.0.26.

### (b) Explicit resumable evaluator for generator and async bodies
Two sub-options:
1. **Explicit-stack AST continuation machine:** represent every suspended AST node (`Binary`, `Call`, `For`, `Try`, `Array`, `Object`, ...) as its own continuation frame enum with step counters and partial-result fields. Unwinding `return()` / `throw()` through nested `try/finally` and `for-of` requires walking heterogeneous AST frames.
2. **Small stack-based bytecode compiler + explicit-stack VM (only for generator/async bodies):** lower a generator or async function body into a linear `Vec<Op>` with an explicit operand stack (`Vec<Value>`), lexical environment stack (`Vec<u32>`), exception/finally/for-of handler stack (`Vec<Handler>`), and pending-completion stack (`Vec<PendingCompletion>`). Pure sub-expressions that contain no `yield` or `await` compile to a single `EvalExpr(node_id)` instruction that delegates directly to the existing `Interp.eval_expr`.

**Verdict:** Choose **(b2)**—a small explicit-stack bytecode VM used only when executing generator or async function bodies.
- **Zero hot-path cost on normal functions:** `call_user_ex` performs one boolean check (`f.is_generator || f.is_async`) and otherwise runs the unchanged tree-walker.
- **Clean expression suspension:** partial operands (left side of `+`, callee and earlier arguments of a call, array elements, object keys) already live on the explicit operand stack across `yield` / `await`.
- **Uniform unwinding:** `gen.return(v)`, `gen.throw(e)`, `break`, `continue`, and uncaught exceptions all share one `unwind` routine that pops environments, calls `IteratorClose` on active `for-of` handlers, and runs `finally` blocks with a stack of pending completions for nested `try/finally`.
- **Unified generator + async engine:** `async function` reuses the exact same VM; `Await` suspends like `Yield`, and the async driver wraps the awaited value with `PromiseResolve` and resumes the frame via `.then(onFulfilled, onRejected)` on `rt.jobs`.
- **Incremental fidelity:** pure sub-expressions without `yield` / `await` delegate via `EvalExpr(node_id)` to the existing interpreter.

### (c) Re-execution / replay
Rejected. Replaying from the top of the function cannot preserve side effects, closures, mutable bindings, or `finally` semantics and is not spec-correct.

## Call-Path Impact

- `ast.blood`: add `is_generator` / `is_async` to `Func`, and `Node.Yield` / `Node.Await`.
- `value.blood`: add `is_generator` / `is_async` to `UserFn`, and `gen_id: Option<u32>` on `Obj`.
- `heap.blood`: store `gens: Vec<GenState>` and generator/async intrinsic handles on `Rt`.
- `interp.blood`: ~15 lines in `make_function` (set prototype & flags) and 3 lines in `call_user_ex` (dispatch to `call_suspendable`).
- New files: `gen_vm.blood` (compiler + explicit-stack VM) and `generator.blood` (generator objects, `%GeneratorPrototype%`, `%GeneratorFunction%`, `%AsyncFunction%`, async function driver).
