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
   listener functions).
2. Mark: walk from the roots, following object properties, prototypes,
   array elements, closure environments and parent environments. Each arena
   entry gets a mark bit.
3. Sweep: unmarked entries become free slots on a free list and their handles
   are reused. Handles are plain indices, so reuse does not move anything.

Because the host can hold handles, the host interface (section 4) includes
explicit root/unroot calls so Sangre can keep a JS value alive across calls.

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

### What Sangre has today

- The DOM is `sangre.html.Doc { nodes: Vec<Node> }`, an arena. Each
  `Node` has `kind` (Root, Element, Text), `tag`, `text`, `attrs`,
  `parent` and `children: Vec<u64>`. Node ids are `u64` indices, and 0 is
  the root.
- `Doc` offers `attr`, `attr_or`, `has_attr`, `set_attr`, `find_all`,
  `first`, `text_of`, `title` and `ancestor`.
- A loaded page is `sangre.doc.Document { url, base, status, html, dom, title, css }`.
- Layout produces `sangre.layout.Page`, whose items carry the DOM node they
  belong to; `Page.hit(x, y)` returns the node under a point.
- `sangre.app.App` owns tabs and handles clicks and keys; `sangre.net.fetch`
  does HTTP with `Limits`.
- Sangre runs no JavaScript today, and `<script>` contents are kept as raw
  text by the HTML parser but never executed.

So the DOM is already addressed by stable integer ids, which fits the
engine's handle style.

### Principles

1. **Sangre owns the DOM.** The engine never copies or owns the tree. A DOM
   node appears in JavaScript as a host object that stores the node id.
2. **Only ids and plain data cross the boundary.** No Blood references into
   either side's storage.
3. **Sangre drives the event loop.** The engine never blocks and never owns
   timers or the network; it asks the host, and the host calls back later.
4. **The engine is a library.** Sangre depends on sangre-js; sangre-js does
   not depend on Sangre, so it can be tested on its own with a fake host.

### Engine side: host objects and callbacks

The engine defines a Blood `service` that describes what it needs from a
host. Sangre provides a `layer` for it that forwards to its `Doc`. Tests use
a small in-memory fake layer.

```blood
// Names are proposals.
pub service sangre_js.Host {
    // DOM reads
    fn document_root() -> u64
    fn node_kind(id: u64) -> HostNodeKind          // element, text, document
    fn tag_name(id: u64) -> str
    fn parent(id: u64) -> Option<u64>
    fn children(id: u64) -> Vec<u64>
    fn attribute(id: u64, name: str) -> Option<str>
    fn attributes(id: u64) -> Vec<(str, str)>
    fn text(id: u64) -> str

    // DOM writes (Sangre marks the page dirty)
    fn set_attribute(mut id: u64, name: str, value: str)
    fn remove_attribute(mut id: u64, name: str)
    fn set_text(mut id: u64, text: str)
    fn create_element(mut tag: str) -> u64
    fn create_text(mut text: str) -> u64
    fn append_child(mut parent: u64, child: u64)
    fn remove_child(mut parent: u64, child: u64)

    // Scheduling and network: the host owns them
    fn set_timer(mut callback: CallbackId, delay_ms: u64, repeat: bool) -> u64
    fn clear_timer(mut timer: u64)
    fn fetch(mut request: HostRequest) -> u64       // returns a request id
    fn console_message(level: str, text: str)
}
```

- **Host objects.** When script touches `document` or an element, the engine
  creates (or reuses) a JS object whose internal slot holds the node id and a
  host-object tag. Property access on it (`el.textContent`,
  `el.getAttribute`, `el.appendChild`, ...) is dispatched by the engine to
  the matching `Host` operation. One wrapper per node id is kept in a map so
  `a === b` holds when both refer to the same node.
- **Callbacks.** A JS function kept for later (an event listener, a timer
  callback, a fetch completion) is stored in the engine and handed to the
  host as a `CallbackId` (a `u32`). The host only stores and returns that id;
  it never inspects the function. Callbacks are GC roots while registered.
- **Entry points Sangre calls** on a per-page `Realm`:
  - `Realm.new(host)` and install `document`, `window`, `console`.
  - `Realm.run_script(source)` for each `<script>` in document order.
  - `Realm.dispatch_event(node_id, event)` returns whether the default action
    was prevented and whether the DOM changed.
  - `Realm.call_callback(id, args)` for timers.
  - `Realm.settle_fetch(request_id, result)` for finished requests.
  - `Realm.take_dirty()` tells Sangre whether to restyle and lay out again.

### How Sangre's pieces plug in

- **DOM tree.** Sangre writes a `layer` that maps each `Host` operation to
  `sangre.html.Doc` (`attr`, `set_attr`, `children`, `parent`, `text_of`,
  and new node-creation and insertion helpers that Sangre adds). Node ids are
  passed through unchanged.
- **Scripts.** After parsing, Sangre collects `<script>` elements in tree
  order and runs their text with `Realm.run_script`. External scripts are
  fetched by Sangre with `sangre.net` and then run.
- **Events.** On a click, Sangre finds the node with `Page.hit(x, y)` and
  calls `Realm.dispatch_event(node, click)`. The engine walks ancestors by
  calling `Host.parent` (bubbling), runs listeners, and reports whether the
  DOM changed. Keyboard and input events work the same way from `App.key`.
  Inline attributes such as `onclick` are compiled by the engine on first use.
- **Timers.** `setTimeout`/`setInterval` call `Host.set_timer`. Sangre keeps
  the timer list with its own clock and, when a timer is due, calls
  `Realm.call_callback`. In the window this fits the existing event loop; in
  headless and MCP modes Sangre decides how long to keep running timers.
- **Fetch.** `fetch()` in Stage 2 (with promises) calls `Host.fetch`, and
  Sangre performs the request with `sangre.net.fetch` under its `Limits`
  (timeouts, size cap, http/https only, private-address rules). When it
  finishes, Sangre calls `Realm.settle_fetch`. Stage 1 can leave `fetch` out.
- **Rendering.** After any engine call that changed the DOM, Sangre checks
  `Realm.take_dirty()` and reruns style, layout and paint.

### Open questions for the Sangre browser lead

1. Should DOM mutation helpers (create, insert, remove) live in
   `sangre.html` or in a new Sangre module?
2. Should `Host` be a Blood `service`, or a plain struct of node ids plus
   direct calls, if services turn out to be awkward across package
   boundaries?
3. How should headless and MCP modes decide when scripts and timers are done?
4. Should `innerHTML` parsing reuse `sangre.html.parse`?
