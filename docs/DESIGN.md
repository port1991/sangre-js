# sangre-js design

Status: draft for Stage 1. The DOM binding section is a proposal only
(draft, pending agreement with the Sangre browser lead).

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
   attached to the document or has listeners, so script can find it again
   through the DOM; Sangre tells the engine when a node is destroyed, and the
   engine then drops that root.
2. Mark: walk from the roots, following object properties, prototypes,
   array elements, closure environments and parent environments. Each arena
   entry gets a mark bit.
3. Sweep: unmarked entries become free slots on a free list and their handles
   are reused. Handles are plain indices, so reuse does not move anything.

Callbacks the host holds for later (timer callbacks, event listeners, fetch
completions) are kept alive by the engine as roots until the host reports
they are no longer needed, so Sangre never has to manage JS roots itself.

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

## 4. Proposed DOM binding interface

**Draft, pending agreement with the Sangre browser lead.**

The Sangre lead is writing the shared interface as
`docs/dom-binding-interface.md` in the sangre repo. That file did not exist
yet when this was written; once it does, this section will be aligned with it
and will point to it. Until then, this section follows the engine constraints
agreed so far.

Sangre's DOM today is `sangre.html.Doc { nodes: Vec<Node> }`, an arena whose
nodes are addressed by `u64` index (0 is the root). Layout items carry their
DOM node, and `Page.hit(x, y)` maps a point to a node. Sangre runs no
JavaScript yet.

Agreed constraints and how the engine meets them:

1. **Sangre owns nodes.** The engine never stores or copies the tree. It sees
   each node as an opaque, stable `NodeId` that carries a generation counter,
   so an id for a destroyed node cannot silently name a reused slot.
2. **One wrapper per NodeId per realm.** The engine keeps a map from
   `NodeId` to its JS wrapper object, so two accesses to the same node give
   the same object (`a === b`).
3. **GC and wrappers.** The engine's tracing GC keeps a wrapper rooted while
   its node is attached or has listeners. Sangre tells the engine when a node
   is destroyed; the engine drops the root and marks the wrapper's id stale,
   so later use fails cleanly.
4. **Synchronous host calls** for tree, attribute and style reads, and for
   mutation. Mutations mark layout dirty.
5. **Asynchronous completion by queued tasks.** `fetch` and timers do not
   block or call back directly: Sangre finishes the work and queues a task,
   and the engine runs it later through `run_task`.
6. **Engine API: one realm per page**, with `eval`, `run_microtasks`,
   `run_task`, `dispatch_event(NodeId, event)`, and memory limits. Sangre
   drives the loop: run script, drain microtasks, run queued tasks, dispatch
   input events.
7. **Lazy layout with dirty marking.** Script reads that need geometry make
   Sangre lay out if the tree is dirty; otherwise layout waits until the next
   paint.

The host side is a Blood `service` defined by the engine, with a `layer`
written by Sangre over its `Doc`, and a fake layer for engine tests. Only
ids and plain data cross the boundary. Exact operation names and signatures
will follow the shared interface document.
