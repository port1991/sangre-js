# sangre-js design

Status: draft for Stage 1. The DOM binding section follows the interface
agreed with Sangre.

sangre-js is the JavaScript engine for the Sangre browser. It is written in
Blood (toolchain 0.0.26) and built from scratch.

## 1. Value representation

Blood has no hidden reference counting and no shared ownership of ordinary
values, while JavaScript values are shared by reference and can form cycles
(an object can point back to itself, a closure can capture an object that
holds the closure). So the engine keeps every heap object in arenas and
refers to them by integer handles, the same way Sangre's DOM keeps nodes in
`sangre.html.Doc.nodes` and refers to them by `u64` index.

```blood
@derive(Copy, Eq)
pub enum Value {
    Undefined,
    Null,
    Bool(bool),
    Number(f64),
    Str(u32),      // index into Heap.strings
    Object(u32),   // index into Heap.objects
}
```

- `Value` is `Copy`, so passing, storing and comparing values never fights
  the borrow checker, and a handle stays valid while the arena grows.
- **Numbers** are IEEE-754 doubles (`f64`), as ECMA-262 requires. Integer
  results of bitwise operators are converted with the spec's ToInt32/ToUint32
  rules in our own code.
- **Strings** are stored as Blood `str` (UTF-8) in `Heap.strings`. JavaScript
  strings are sequences of UTF-16 code units, so lone surrogates cannot be
  stored as UTF-8 directly. Stage 1 keeps UTF-8 and records this as a known
  gap; if surrogate handling turns out to matter for real pages, strings get a
  second representation (`Vec<u16>`) behind the same `Str(u32)` handle, so no
  other part of the engine changes. String indices in the API are code-unit
  based only where the spec demands it; Stage 1 documents where it differs.
- **Objects** live in `Heap.objects: Vec<Object>`. An `Object` holds:
  - a kind: ordinary, array, function (with its code and captured
    environment), or error;
  - its prototype as `Option<u32>`;
  - its own properties, as a list of entries in insertion order plus a
    `Map<str, u32>` from key to entry index, so enumeration order follows the
    spec and lookup stays fast;
  - for arrays, the element list and `length`.
- **Property keys** are strings in Stage 1 (symbols are not in the Stage 1
  subset).
- **Environments** (scopes for closures) are also arena entries,
  `Heap.envs: Vec<Env>`, each with an optional parent handle and its
  bindings. A closure stores the handle of the environment it was created in,
  which gives lexical scoping and shared mutable captured variables without
  ownership cycles in Blood.
- **Functions** store an index into the parsed program (the AST node, or later
  a bytecode chunk) plus the environment handle.

The whole runtime state of one page is one `Heap` plus the interpreter's
call stack. Nothing outside the heap holds a Blood reference into it.

## 2. Garbage collection

**Stage 1: no collection.** Every allocation goes into the arenas and lives
until the page's `Heap` is dropped, which happens when Sangre navigates away
or closes the tab. This is simple and safe, and it is enough to get basic
interactive pages running. The cost is memory growth on long-running pages
that allocate in loops; Stage 1 accepts that and caps runaway scripts with a
step limit.

**Later: mark and sweep over the arenas.** Handles make this direct:

1. Roots: the global object, every value on the interpreter stack, every live
   environment, pending timers and promise reactions, and host handles that
   Sangre keeps (for example wrapper objects for DOM nodes, and event
   listener functions). A DOM wrapper stays rooted while its node is
   connected to the document or has listeners, so script can find it again
   through the DOM. Sangre tells the engine about destroyed nodes with
   `nodes_destroyed`, and the engine then drops those wrappers and listeners.
2. Mark: walk from the roots, following object properties, prototypes,
   array elements, closure environments and parent environments. Each arena
   entry gets a mark bit.
3. Sweep: unmarked entries become free slots on a free list and their handles
   are reused. Handles are plain indices, so reuse does not move anything.

Callbacks Sangre holds for later (timer and frame callbacks) are kept alive
by the engine as roots until Sangre calls `release_callback`, so Sangre never
has to manage JS roots itself. Sangre never holds a raw heap handle: `eval`
returns a copied `Out` value.

Tuning (when to collect, generational collection, incremental marking) is
Stage 2 work and will be measured, not assumed.

## 3. Interpreter style

**Stage 1: tree-walking interpreter** over the AST the parser produces.

Reasons:

- The AST already exists after this slice, so evaluation can start right
  away and each language feature is one match arm, which keeps the code easy
  to check against ECMA-262.
- Control flow that is awkward in bytecode (exceptions, `break`/`continue`
  with labels later, `return` from nested blocks) maps directly onto Blood's
  own `fails`/result values or a small completion enum.
- Correctness matters more than speed for the first milestone: basic
  interactive sites, measured with a test262 subset and real pages.

Costs: tree walking is slower and recursion depth follows the JavaScript call
depth and expression nesting. The parser and evaluator will track depth and
raise a JavaScript `RangeError`-style error past a fixed limit instead of
overflowing the native stack. Blood has no guaranteed tail calls, so deep
loops in the engine itself use `loop`/`while`.

**Stage 2: bytecode**, if measurements show tree walking is too slow. The AST
is compiled to a flat instruction list per function, run by a loop over an
operand stack. The value representation and heap do not change, so the switch
only replaces the evaluator.

## 4. DOM binding interface

**Agreed with Sangre.**

The authoritative interface is
[docs/dom-binding-interface.md](https://github.com/port1991/sangre/blob/main/docs/dom-binding-interface.md)
in the sangre repo. This section only summarizes it. If the two differ, that
document wins. The engine side of the DOM layer is implemented: the shared types and `Host` in `sangre_js.binding`, the `Realm` Engine API, and the JS-visible bindings, tested with a fake in-memory `Host`.

Summary:

1. **Sangre owns the DOM.** The engine sees opaque `NodeId { index, generation }`
   handles and copied data. A stale id fails with `HostError.Stale`, which the
   engine turns into a JavaScript exception. There is one wrapper object per
   `NodeId` per realm.
2. **`trait Host`, passed per call.** Blood has no trait objects, so instead of
   a service, each engine entry point is generic over `H: Host` and takes
   `mut host: H`. The realm does not store the host. `Host` and the shared
   types live in sangre-js; Sangre implements `Host`, and engine tests use a
   fake. Host calls are synchronous, cover tree queries, mutation, attributes,
   form state, style and layout reads, and never re-enter JavaScript.
3. **Engine API: one realm per page.** `create_realm`, `eval` (a classic
   script, no microtasks), `run_microtasks`, `queue_task`, `run_task` (one
   task, then microtasks), `dispatch_event(NodeId, event)`,
   `nodes_destroyed`, `release_callback`, `set_limits`, `heap_stats`,
   `collect`, `take_released` and `wrapper_nodes`. Timers, frames and fetch only record work in Sangre; when they
   finish, Sangre calls `queue_task` with a `Task` (`Timer`, `Frame`,
   `FetchDone`, `Event`).
4. **Limits.** `Limits { heap_bytes, steps_per_task, max_call_depth, max_queued_tasks }`.
   Going over `heap_bytes` triggers a collection; if still over, the task ends
   with `Aborted`.
5. **GC and node lifetime.** A wrapper is rooted while its node is connected or
   has listeners. Wrappers of detached nodes without listeners can be
   collected, and `collect` reports them in `Collected.released` so Sangre can
   destroy detached subtrees. `nodes_destroyed` drops wrappers and listeners.
6. **Dirty state and layout live in Sangre.** Mutations mark nodes dirty inside
   Sangre. Layout is lazy: at the next frame, or synchronously when script
   reads geometry through `metrics` or `computed_style`. The engine does not
   report dirty state back.

Additions from our side, now agreed and included in [docs/dom-binding-interface.md](https://github.com/port1991/sangre/blob/main/docs/dom-binding-interface.md) (sangre commit 79bbff6):

- A `Task.Script` variant, so a script that arrives later (for example an
  external script Sangre finished fetching) can be queued and run as a task.
- `on*` attribute handlers (`onclick` and similar), compiled lazily by the
  engine from the attribute text read through `Host.attr`.
- `Collected.released` reported per node, so Sangre knows exactly which
  detached nodes lost their last wrapper.

### Engine-side implementation notes

- Blood 0.0.26 rejects generic methods inside a trait (`not_built_yet: trait_call`),
  so there is no `trait Engine`. The Engine API is a set of methods on
  `struct Realm` with the same names and signatures as the doc, each generic
  over `H: Host` where the doc is, for example
  `Realm.eval<H: Host>(mut r: Realm, mut host: H, source: str, origin: str)`.
  Sangre calls them as `realm.eval(mut host, source, origin)`.
- The host is passed per call and never stored in the realm. Internally every
  interpreter method that can reach a DOM operation takes `mut host: H`.
- `collect` runs a precise mark-sweep collection (see [gc.md](gc.md)).
  `heap_stats` reports estimated heap bytes, object and wrapper counts, and the
  number of collections.
- `HostError` values become `Error` objects whose `name` is the matching
  DOMException name: `Stale` gives `InvalidStateError`, `NotFound` gives
  `NotFoundError`, `Hierarchy` gives `HierarchyRequestError`,
  `InvalidSelector` gives `SyntaxError`, `InvalidName` gives
  `InvalidCharacterError`, `Refused` gives `NotAllowedError`, and `Limit`
  gives `QuotaExceededError`. There is no `DOMException` constructor yet.
- `console.log` writes to the realm output buffer and, in a DOM realm, also
  calls `Host.console` with level `Log`.
- Step-limit stops are reported as `Completion.Aborted`. Memory limits are not
  enforced until the collector exists.
- `queue_task` fails with `HostError.Limit` when the queue is full.
- The promise implementation is minimal: `then`, `catch`, `finally`,
  `Promise.resolve`, `Promise.reject`, and the executor form. Jobs run when
  `run_microtasks` or `run_task` drains the microtask queue.

## Step limits, CLI package and wrapper list

- Each engine entry resets the step counter and the stop flag. A step-limit
  stop sets a flag, and every later step in that entry raises the stop error
  again, so JS `catch` and `finally` cannot resume the script. The entry then
  reports the stop: `Completion.Aborted` from `eval`, `TaskRun.aborted`,
  `Dispatched.aborted`, or `Realm.aborted()` after `run_microtasks`.
- `Realm.steps_used() -> u64` returns the steps consumed by the most recent
  engine entry, including the microtasks that `run_task` drains. The step that
  exceeds the limit and aborts the entry is counted, so an aborted entry reports
  `steps_per_task + 1`; later attempts to continue do not add steps. It returns
  0 for a new realm and after an empty `run_task`. Other calls, such as
  `queue_task` and `nodes_destroyed`, leave it unchanged.
  When a realm runs on the bytecode VM (`Realm.set_exec_mode(.Vm)`, or the VM
  as the default), a step is no longer one tree-walker tick. The compiler adds
  up the tree-walker cost of each basic block and charges that total at the end
  of the block: before calls, `super()` calls and `new`, before returns, at loop
  heads, and on loop back-edges (which add the loop check). Each charge checks
  the step limit. `steps_used` stays deterministic and monotonic for a given
  program and mode, but its value can differ from the tree-walker's for the same
  script, and an aborted entry can report more than `steps_per_task + 1`,
  because the charge that crosses the limit adds its whole block cost at once.
  Aborting entries still report `Aborted`, and the stop is still uncatchable by
  JS `catch` or `finally`. Hosts that budget steps, such as Sangre's page
  budget, should treat the count as a deterministic work measure, not as an
  exact tree-walker tick count.
- The CLI moved to the `cli/` workspace member. The root library package has no
  `main`, so a dependent package can grant it no host capabilities.
- `Realm.wrapper_nodes()` lists the nodes with wrappers, so Sangre does not read
  `realm.it.rt.dom.wrappers`.

## Released nodes

`Realm.take_released() -> Vec<NodeId>` returns and clears the queue of nodes
whose wrappers were released by automatic collections, including stress-mode
collections, since the previous `take_released`. Nodes come back in release
order. If the same `NodeId` (index and generation) is released more than once
before the host drains the queue, only its first occurrence is kept. A later
release after draining is reported again.

Each release is delivered once. `collect()` still returns only the nodes
released by that explicit collection, and returning them counts as delivering
them to the host. Those nodes are not queued for `take_released`. If an
explicit collection releases a node that is already pending from an earlier
automatic collection, that node is removed from the pending queue, because
the explicit result now delivers it. Other pending nodes stay queued until
`take_released`.

`take_released()` does not run a collection and needs no host. It returns an
empty list when nothing is pending. `nodes_destroyed()` does not change the
queue. Before destroying a released node, Sangre must check that neither it nor
its detached subtree has a current wrapper in `wrapper_nodes()`, because script
may have wrapped the node again after it was released. Sangre can call
`take_released()` after each engine entry and process those ids the same way as
`Collected.released`.
