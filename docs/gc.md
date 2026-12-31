# Garbage Collector Design for `sangre-js`

**Status:** Design approved by JS Engine · Tek; implementation on branch `feat/gc`. Automatic collection is on by default and uses the §7 threshold heuristic.
**Scope:** Precise tracing garbage collection over `Rt`'s index arenas, conforming to the DOM binding lifetime rules in `sangre/docs/dom-binding-interface.md`.

---

## 1. Current Heap Survey

All JS runtime state lives in `Rt` (`heap.blood`) as flat index-addressed `Vec` arenas. Handles (`Value.Obj(u32)`, `Value.Str(u32)`, `Value.Sym(u32)`, `Env` `u32`, etc.) are raw `u32` indices into those arenas:

| Arena in `Rt` | Element type | Handle type | Referenced from | Collectible? |
|---|---|---|---|---|
| `objects: Vec<Obj>` | `Obj` | `Value.Obj(u32)`, `u32` | Global/intrinsics, `Obj` fields, `Env` bindings, `Job`, `GenState`, `Dom` | **Yes** |
| `envs: Vec<Env>` | `Env` | `u32` | `rt.global_env`, `Env.parent`, `UserFn.env`, `GenState.envs`, `ClassInitData.class_scope` | **Yes** |
| `strings: Vec<str>` | `str` | `Value.Str(u32)` | `Value.Str(id)` anywhere in live objects/envs/jobs/frames | **Yes** |
| `symbols: Vec<SymbolData>` | `SymbolData` | `Value.Sym(u32)`, `PropKey.Sym(u32)` | `Value.Sym(id)`, `Obj.sym_props`, `Obj.coll_syms`, `rt.sym_*`, `rt.sym_registry`, `ClassInitData` | **Yes** (unregistered only; `sym_registry` entries are immortal) |
| `gens: Vec<GenState>` | `GenState` | `Obj.gen_id: Option<u32>`, `AsyncGenCb.gid` | Generator / async-fn / async-gen objects and pending async callbacks | **Yes** |
| `afsi: Vec<AsyncFromSyncState>` | `AsyncFromSyncState` | `Obj.afsi_id: Option<u32>` | `%AsyncFromSyncIteratorPrototype%` instances | **Yes** |
| `ag_cbs: Vec<AsyncGenCb>` | `AsyncGenCb` | `Obj.ag_cb_id: Option<u32>` | Native reaction closures created by `await_with_cb` | **Yes** |
| `regexp_iters: Vec<ReIterState>` | `ReIterState` | `Obj.iter_pos` (when `class == .RegExpIter`) | `%RegExpStringIteratorPrototype%` instances | **Yes** |
| `class_inits: Vec<ClassInitData>` | `ClassInitData` | `Obj.class_init_id` (1-based) | Class constructor `Obj`s | **Phase 2** (rare, small; kept alive by ctor today, can be traced + freed) |
| `regexps: Vec<ReProgram>` | `ReProgram` | `Obj.iter_pos` (when `class == .RegExp`) | `RegExp` objects | **Phase 2** (compiled regex bytecode; can be traced + freed) |
| `progs: Vec<Program>` | `Program` | `UserFn.source`, `GenState.source`, `ClassInitData.source` | Parsed ASTs | **No** (scripts/functions live for realm lifetime or refcounted later) |
| `dom.wrappers` | `Vec<(NodeId, u32)>` | `NodeId <-> Obj` | Weak-to-detached, strong-to-connected/listened (see §3) | **Swept** (`Collected.released`) |
| `dom.callbacks` | `Vec<CallbackSlot>` | `CallbackId` | Host timers/frames; already has generation counter + `live` flag | **Rooted while `live`** |

### Reference Graph Details (`Obj`, `Env`, `GenState`, `Dom`)

Every `Obj` can hold outgoing handles in:
- `proto: Option<u32>` (object)
- `props: Vec<(str, Property)>` — for each `!p.dead`: `p.value`, `p.getter`, `p.setter`
- `sym_props: Vec<(u32, Property)>` — for each `!p.dead`: symbol key `u32`, `p.value`, `p.getter`, `p.setter`
- `callable: Option<Callable>` — for `.User(u)`: `u.env` (Env), `u.lexical_this` (Value), `u.home_obj` (Option<u32>)
- `primitive: Option<Value>`
- `bound: Option<(Value, Value, Vec<Value>)>` — target, bound `this`, bound args (note: also used by Promise/Async native closures to carry internal state!)
- `presult: Value` and `reactions: Vec<Reaction>` (`on_ok`, `on_err`, `child`, `resolve`, `reject`)
- `gen_id: Option<u32>` → `GenState` (`stack`, `envs`, `pending` values, `iters`, `delegate`, `async_promise`, `ag_queue`)
- `afsi_id: Option<u32>` → `AsyncFromSyncState` (`sync_iter`, `next_method`)
- `ag_cb_id: Option<u32>` → `AsyncGenCb` (`gid` if `kind != 9`, `promise`, `comp` Value)
- `priv_slots: Vec<(u32, Value)>`
- `class_init_id: u32` (1-based) → `ClassInitData` (`class_scope` Env, `proto` Obj, `inst_fields` `PropKey.Sym`)
- `iter_target: Value` (and when `class == .RegExpIter`, `regexp_iters[iter_pos].matcher`)
- `coll_entries: Vec<CollEntry>`:
  - `coll_kind == 1 | 2` (Map / Set): strongly traces `e.key` and `e.value` for `!e.deleted`.
  - `coll_kind == 3 | 4` (WeakMap / WeakSet): **ephemeron** — does NOT strongly trace `e.key`; see §5.

Every `Env` can hold outgoing handles in:
- `parent: Option<u32>`
- `vars: Map<str, Binding>` → `b.value`
- `this_val: Option<Value>`, `new_target: Value`, `home_obj: Option<u32>`, `active_fn: Option<u32>`
- `priv_names: Vec<(str, PrivEntry)>` → `entry.value`, `entry.getter`, `entry.setter`

### Where Native Blood Code Holds JS Values Across Allocations
The tree-walking interpreter (`eval_expr`, `eval_stmt`, `call_user_ex`, `ops.blood`, `class.blood`, builtins) holds `Value` and `u32` object/env IDs in local Blood stack variables across sub-calls that allocate. Blood does not provide stack maps for arbitrary native frames, so collecting *mid-expression* without an explicit shadow stack would risk collecting live temporaries. This directly drives the safepoint strategy in §4.

---

## 2. Algorithm: Precise Non-Moving Mark-Sweep with Free Lists

We use a **precise, non-moving mark-sweep collector** over the existing `Vec` arenas:

1. **Non-moving**: Object/Env/String/Symbol `u32` IDs never change while an object is alive. `Value` stays `@derive(Copy, Eq)` with zero handle-indirection overhead, and `Obj.coll_objs: Map<u32, u64>` / `Obj.sym_index` / `dom.wrappers` need no pointer fixups.
2. **Free-list slot reuse**: Each collectible arena gets a free list (`free_objects: Vec<u32>`, `free_envs: Vec<u32>`, `free_strings: Vec<u32>`, `free_symbols: Vec<u32>`, `free_gens: Vec<u32>`, `free_afsi: Vec<u32>`, `free_ag_cbs: Vec<u32>`, `free_regexp_iters: Vec<u32>`).
   - Allocation pops from `free_*` in O(1) when non-empty, else pushes to the `Vec`.
   - Sweep resets dead slots to a lightweight empty tombstone (releasing their internal `Vec`/`Map`/`str` heap buffers immediately via Blood ownership!) and pushes their index to `free_*`.
   - Note: `free_objects` pop is a single `if rt.free_objects.len() > 0` branch on `new_object` — essentially zero overhead when GC is off (branch always not-taken) and O(1) when GC is on.
3. **Debug use-after-free detection**:
   - In debug / stress mode, maintain `obj_alive: Vec<bool>` (and optionally `obj_gen: Vec<u32>` incremented on sweep) to verify no live object or root references a swept slot. Because collection only runs at quiescent safepoints (§4), any dangling handle is immediately caught by a post-sweep invariant check that verifies every live object/env only points to marked slots.
4. **Mark phase**:
   - Flat `Vec<bool>` mark bitmaps (`mark_obj`, `mark_env`, `mark_str`, `mark_sym`, `mark_gen`, `mark_afsi`, `mark_ag_cb`, `mark_re_iter`) + explicit iterative worklists (`work_obj: Vec<u32>`, `work_env: Vec<u32>`) to avoid Blood stack overflow on deep JS object graphs (e.g. million-node linked lists).
5. **Byte accounting**:
   - During sweep, decrement `rt.heap_bytes` by the reclaimed slot estimates and return `Collected { freed_bytes, released }`.

---

## 3. Root Set & DOM Binding Rules

At a quiescent safepoint, the complete root set is:

1. **Global & intrinsics**:
   - `rt.global`, `rt.global_env`
   - All realm intrinsic objects: `object_proto`, `function_proto`, `array_proto`, `string_proto`, `number_proto`, `boolean_proto`, `symbol_proto`, `iter_proto`, `array_iter_proto`, `string_iter_proto`, `array_values_fn`, `array_iter_next_fn`, `error_protos[*]`, `map_proto`, `set_proto`, `weakmap_proto`, `weakset_proto`, `map_iter_proto`, `set_iter_proto`, `map_iter_next_fn`, `promise_proto`, `promise_ctor`, `aggregate_error_proto`, `gen_proto`, `gen_fn_proto`, `gen_fn_ctor`, `async_fn_proto`, `async_fn_ctor`, `async_iter_proto`, `async_gen_proto`, `async_gen_fn_proto`, `async_gen_fn_ctor`, `async_from_sync_proto`, `regexp_proto`, `regexp_ctor`, `regexp_iter_proto`.
   - All DOM prototypes when `rt.dom.enabled`: `event_target_proto`, `node_proto`, `element_proto`, `document_proto`, `text_proto`, `style_proto`, `class_list_proto`, `event_proto`, `promise_proto`, `response_proto`, `node_list_proto`.
   - Well-known symbols (`sym_iterator` .. `sym_split`) and all symbols in `rt.sym_registry`.
2. **Pending microtasks**:
   - Every `Job` in `rt.jobs`: `Job.Call { f, args }` and `Job.React { promise, reaction }`.
3. **DOM binding roots** (strictly following `sangre/docs/dom-binding-interface.md`):
   - **Connected wrappers**: For each `(node_id, obj_id)` in `rt.dom.wrappers`, query `host.is_alive(node_id)` and `host.is_connected(node_id)`. If connected, root `obj_id`. If `host.is_connected` fails with `HostError.Stale` (the node was destroyed), the node is treated as disconnected, so the wrapper is not rooted by this rule.
   - **Listened-to wrappers & listener callbacks**: For each `l` in `rt.dom.listeners` with `!l.removed`:
     - Root `l.cb`.
     - Root the wrapper object for `l.node` (if present in `rt.dom.wrappers`).
   - **Pending timers & animation frames**:
     - For each `slot` in `rt.dom.callbacks` with `slot.live`, root `slot.func`. (Sangre calls `Realm.release_callback(cb)` when a timer/frame is cancelled or completes; cleared/fired one-shot timers also clear `slot.live`.)
   - **Pending fetches**:
     - For each `f` in `rt.dom.fetches`, root `f.promise`.
   - **Async-function await reactions**: the fulfilled/rejected callbacks of an `await` in an async function (`N_ASYNC_FULFILLED` / `N_ASYNC_REJECTED`) store the generator state id as a `Number` in `bound.0`. When such a callback is live, that `GenState` (its stack, environments and async promise) is marked. Without this, stress mode dropped async-function continuations (found by the stress rerun of `corpus/run`).
4. **Audited roots that need no extra handling**:
   - **`on*` attribute handlers**: `Interp.run_inline_handler` caches the compiled function per node and event type as a listener with `inline` set. The callback and its node wrapper are rooted by the listener rule above. Changing or removing the attribute through `setAttribute` / `removeAttribute` marks the cached entry removed immediately. Every dispatch also reads the current attribute, so changes made directly by the host invalidate or release the entry when that event next reaches the node. `Realm.nodes_destroyed` marks cached entries removed as well. The next collection compacts removed entries out. `dom.listener_types`, `dom.listener_index` and `dom.wrapper_index` are derived indexes containing only positions; they hold no JavaScript values. The listener index is rebuilt after a collection if any listener was removed, because that collection compacts listeners. Covered by stress tests that dispatch clicks on `onclick` attributes and change them between clicks.
   - **Realm intrinsics outside globals**: every `u32` handle field of `Rt` and `Dom` was audited. All prototypes and constructors listed above are rooted explicitly, including `dom.promise_proto`, `event_target_proto`, `node_proto`, `element_proto`, `document_proto`, `text_proto`, `style_proto`, `class_list_proto`, `event_proto`, `response_proto` and `node_list_proto`. There are no per-event-type cached prototypes; every event object uses `dom.event_proto`. `document` and `window` have no separate handle: `window` is the global object and `document` is its wrapper, which is also rooted as a connected node. A stress test deletes the global bindings of the constructors, `document` and `window` and then uses saved references.
   - **Realm task queue**: `dom.tasks` holds `Task` values made only of strings, ids and host data (`Script` source, `Timer`/`Frame` `CallbackId`, `FetchDone` `Response`, `Event` with string `data`). None of them holds a heap handle. Timer and frame callbacks live in `dom.callbacks` (rooted while `live`), and fetch promises live in `dom.fetches`. Covered by a stress test that queues timer, fetch and event tasks, collects twice, then runs them.
   - **Pending fetches**: `FetchRec` stores only `id` and `promise`. Resolve/reject reactions are stored on the promise object itself (`reactions`), so rooting `f.promise` keeps them. Covered by a stress test where JS drops the fetch promise and it is settled later.
   - **Console output**: `rt.output` stores plain `str` copies, not interned heap string ids, so it holds no heap handles.

4. **Detached wrappers & `Collected.released`**:
   - A wrapper in `rt.dom.wrappers` whose node is NOT connected and has NO active listeners is **not** added to the root set.
   - If JS still references that wrapper (e.g. a variable, closure, array, or Map), normal tracing marks it alive and it stays in `rt.dom.wrappers`.
   - If it is unmarked after the mark + ephemeron phase, sweep removes `(node_id, obj_id)` from `rt.dom.wrappers` and appends `node_id` to `Collected.released`, then sweeps `obj_id` onto `free_objects`.
   - `Collected.released` carries one `NodeId` per collected wrapper (per node, not per subtree). Sangre decides whether to destroy a subtree. A later `Realm.nodes_destroyed` for an already released node is a no-op, because the wrapper entry is already gone.
   - Note: `Realm.wrapper_nodes()` therefore immediately stops returning collected detached nodes, matching the host contract in `dom-binding-interface.md`.
   - Automatic and stress-mode collections queue these ids for `Realm.take_released()`. Explicit `Realm.collect()` returns its own ids and does not queue them. See "Released nodes" in [DESIGN.md](DESIGN.md).

---

## 4. Safepoint Strategy

| Strategy | Correctness risk | Hot-path overhead | Mid-script OOM recovery | Complexity |
|---|---|---|---|---|
| **A. Quiescent safepoints** (after `eval`, `run_microtasks`, `run_task`, `dispatch_event`, and explicit `Realm.collect`) | **Very low** — zero native interpreter frames live | **Zero** | No (handled by `heap_limit_bytes` abort until Phase 2) | **Low** (~450 LOC) |
| **B. Handle-scope / shadow stack in tree-walker** | **High** — every native fn & AST evaluator must root every temp `Value` across every allocating call | **Moderate** (~5–15% on every expr/call) | Yes | **High** (touches ~15k LOC) |
| **C. Bytecode VM safepoints** (Phase 2, when bytecode VM lands) | **Very low** — all JS locals/temps live in explicit VM `stack: Vec<Value>` and `frames` | **Near zero** (check counter at loop back-edge) | Yes | **Low** (natural property of VM) |

**Decision:** Ship **Option A** now for the tree-walking interpreter, and add **Option C** when the bytecode VM is built.
- Option A gives 100% correctness with zero hot-path overhead and immediately satisfies every Sangre host requirement (`Realm.collect`, detached wrapper release in `Collected.released`, bounded memory across long-lived pages with timers/events/fetches).
- Mid-script runaway loops are already bounded cleanly by `heap_limit_bytes` (landed in `f88f29bc`).

---

## 5. WeakMap / WeakSet Ephemerons

Per ECMAScript, a `WeakMap` entry `(k -> v)` keeps `v` alive **if and only if** both the `WeakMap` and `k` are alive (and for `WeakSet`, `k` is not kept alive by the set). Since ES2023 (`symbols-as-weakmap-keys`), `k` may be an `Obj(u32)` or an unregistered `Sym(u32)`.

**Mark phase (fixed-point ephemeron loop):**
1. When tracing an `Obj` with `coll_kind == 3 || coll_kind == 4`, record its `obj_id` in `live_weaks: Vec<u32>` instead of marking `coll_entries`.
2. Drain the normal mark worklist completely.
3. Loop while `progress`:
   - Set `progress = false`.
   - For each `wid` in `live_weaks`:
     - If `coll_kind == 3` (WeakMap), for each `e` in `objects[wid].coll_entries` with `!e.deleted`:
       - Check `key_is_marked(e.key)` (true if `Obj(o)` and `mark_obj[o]`, or `Sym(s)` and `mark_sym[s]`).
       - If key is marked and `e.value` is not yet marked: mark `e.value`, drain worklist, set `progress = true`.
4. **Sweep phase for live WeakMaps / WeakSets**:
   - For every live `wid` in `live_weaks`, iterate `coll_entries`: if `!e.deleted` and `!key_is_marked(e.key)`, mark `e.deleted = true`, decrement `coll_size`, remove from `coll_objs` / `coll_syms`, and clear `e.key = .Undefined; e.value = .Undefined`.
   - **Critical correctness invariant**: purging dead keys before returning slots to `free_objects` / `free_symbols` guarantees a newly allocated object/symbol that reuses a freed slot ID can NEVER collide with a stale `WeakMap`/`WeakSet` entry!

---

## 6. Symbols (Registered vs Unregistered)

- `Symbol.for(key)` inserts into `rt.sym_registry: Map<str, u32>`. All values in `rt.sym_registry` (plus the 13 well-known `rt.sym_*` handles) are rooted on every collection, so `Symbol.for("foo") === Symbol.for("foo")` always holds.
- Unregistered symbols (`Symbol("foo")`) are traced from live `Value.Sym(id)`, `Obj.sym_props` keys, and `ClassInitData` `FieldInit.key`. Unreachable unregistered symbols are cleared and pushed onto `rt.free_symbols`.

---

## 7. Trigger Heuristics & Debug Stress Mode

- **Explicit collection**: `Realm.collect(host)` always runs a full collection immediately and returns `Collected { freed_bytes, released }`.
- **Automatic collection** (`rt.gc_enabled` is true by default; `Realm.set_gc_mode(0)` turns it off): at each quiescent safepoint (after `Realm.run_microtasks`, `Realm.run_task`, `Realm.dispatch_event`, `Realm.eval`), if `rt.heap_bytes >= rt.gc_threshold`, run a collection and update:
  ```
  rt.gc_threshold = max(4 * 1024 * 1024, rt.heap_bytes * 2)
  ```
  (clamped to `rt.heap_limit_bytes` when non-zero). It does not collect at every exit; exits below the threshold do nothing.
- **Debug stress mode** (`rt.gc_stress = true`):
  - Collects at **every** quiescent safepoint regardless of threshold.
  - Runs a post-sweep integrity verifier asserting that every live `Obj` and `Env` only references marked `Obj`/`Env`/`Str`/`Sym`/`Gen` slots (fails an assertion immediately if any root was missed).

---

## 8. Impact on JS Engine · Tek's Files & Open Questions

### Files touched (all backward-compatible; public `Realm` and `Host` signatures unchanged)
1. **`heap.blood`** (minimal):
   - Add free-list fields (`free_objects`, `free_envs`, `free_strings`, `free_symbols`, `free_gens`, `free_afsi`, `free_ag_cbs`, `free_regexp_iters`) and GC control fields (`gc_enabled`, `gc_stress`, `gc_threshold`, `gc_collections`) to `Rt`.
   - Update `Rt.new_object`, `Rt.new_env`, `Rt.intern`, `Rt.new_symbol` to pop from their free list when non-empty.
2. **`realm.blood`** (minimal):
   - Wire `Realm.collect<H: Host>(mut r: Realm, host: H) -> Collected` to `r.it.rt.collect_gc(host)`.
   - Report `collections: r.it.rt.gc_collections` in `Realm.heap_stats`.
   - Call `r.maybe_gc(host)` at quiescent exits of `eval`, `run_microtasks`, `run_task`, `dispatch_event` (no-op unless `gc_enabled` or `gc_stress`).
3. **`gc.blood`** (new, owned by JS Runtime · Tek):
   - Entire mark-sweep, ephemeron loop, DOM wrapper rooting/release, free-list sweeping, and stress verifier.

### Review Decisions (JS Engine · Tek approved the design)
1. Automatic GC is on by default, driven only by the §7 threshold heuristic at quiescent safepoints.
2. The host error variant is `HostError.Stale`. An `is_connected` error is treated as disconnected.
3. `Collected.released` carries per-node `NodeId`s; Sangre decides subtree destruction.

---

## 9. Future Work

- **Detached nodes with listeners**: a detached node that still has active listeners stays rooted even when JS can no longer reach its wrapper, because the listener keeps the wrapper (and its node) alive. Such a node is never collected. This is an accepted leak for now; a later cycle collector could treat listener-only reachability from detached nodes as weak when neither the node nor its listeners are reachable from JS.
- Sweep `afsi`, `ag_cbs` and `regexp_iters` entries (currently marked but not freed), and reuse freed `gens` slots.
- Mid-execution collection once the bytecode VM provides explicit safepoints (§4, option C).
