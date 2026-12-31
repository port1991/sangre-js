# sangre-js

A from-scratch JavaScript engine for the [Sangre](https://github.com/port1991/sangre) web browser, written in the [Blood](https://github.com/anomalyco/blood) programming language.

> An independent project by zatoshi.dev, built with the Blood programming language, not affiliated with or endorsed by the Blood project.

## Status

Stage 1 in progress. What exists and is tested today:

- **Lexer** for a core ECMAScript subset: identifiers (including Unicode letters and `\u` escapes), reserved words, numeric literals (decimal, fractions, exponents, hex, binary, octal, legacy octal, numeric separators), string literals with all standard escapes, basic template literals (including nested templates and substitutions), punctuators and operators, comments, and line-terminator tracking for automatic semicolon insertion.
- **Parser** that builds an AST: `var`/`let`/`const`, function declarations and expressions, arrow functions, `return`, `if`/`else`, `for`, `for-in`, `for-of`, `while`, `do-while`, `switch`, `break`/`continue` (including labels), labeled statements, `throw`, `try`/`catch`/`finally`, blocks, and expressions with JavaScript precedence and associativity, including assignment, logical and nullish operators, `in`, `instanceof`, `typeof`, `delete`, `new`, member access and calls. Object literals support methods, getters, setters, shorthand and spread; array literals support holes and spread. Syntax errors report a message with line and column.
- **Tree-walking interpreter**: values with arena-backed objects and prototypes, property attributes, lexical environments for `var`, `let` and `const` (including the temporal dead zone and hoisting), closures, `this`, `new`, `arguments`, getters and setters, all control flow the parser accepts, labeled `break`/`continue`, exceptions, and sloppy-mode rules for `this` and undeclared assignment. Coercion, `==`/`===`, `typeof` and number-to-string follow ECMAScript for the common cases. A call-depth limit turns runaway recursion into a catchable `RangeError`, and a step limit stops runaway loops.
- **Built-ins**: `Object` (keys, values, entries, assign, create, defineProperty, defineProperties, getOwnPropertyDescriptor, getOwnPropertyDescriptors, freeze, seal, preventExtensions, isFrozen, isSealed, isExtensible, getPrototypeOf, setPrototypeOf, is), `Function` (call, apply, bind), `Array` (push, pop, shift, unshift, slice, splice, indexOf, lastIndexOf, includes, join, map, filter, reduce, reduceRight, forEach, some, every, find, findIndex, sort, concat, reverse, isArray), `String` (the common methods, charCodeAt, charAt, fromCharCode, split, trim), `Number` (isNaN, isFinite, isInteger, parseInt, parseFloat, toFixed, toString with radix, numeric constants), `Math`, `JSON.parse` and `JSON.stringify` (replacer, reviver, indent), `Boolean`, the `Error` types (Error, TypeError, RangeError, SyntaxError, ReferenceError), `console.log`, and `globalThis`.
- **Command-line runner**: `blood build cli`, then `./sangre_js_cli file.js` prints `console.log` output. An uncaught error goes to stderr and exits with 1.
- **Design doc**: [docs/DESIGN.md](docs/DESIGN.md) covers value representation, garbage collection, interpreter style, and the DOM binding interface agreed with Sangre.

Test results with Blood 0.0.26:

- `blood test`: 76 passed, 0 failed. This includes the parse corpus (39 of 39), the execution corpus (33 of 33), 17 DOM tests and the DOM corpus (6 of 6).
- `corpus/run/`: 33 of 33 scripts match their expected output. Expected output was generated with Node.js.
- test262 subset in `test262/`: 11679 of 12881 passed (1202 failed), run with `python3 tools/test262.py`. The original core subset passes 8239 of 9097 (858 failed), run with `python3 tools/test262.py --manifest=test262/manifest-core.txt`. The widened subset adds every runnable test whose `features` metadata is limited to destructuring-binding, destructuring-assignment, default-parameters, rest-parameters, class, computed-property-names, new.target, super, Symbol, Symbol.prototype.description, Symbol.iterator, Symbol.toPrimitive, Symbol.hasInstance and Symbol.toStringTag. See [test262/README.md](test262/README.md) for how the subset was chosen and for attribution.

- **DOM binding layer (engine side)**: the shared types and the `Host` trait in `sangre_js.binding`, and the `Realm` Engine API (`create_realm`, `eval`, `run_microtasks`, `queue_task`, `run_task`, `dispatch_event`, `nodes_destroyed`, `release_callback`, `set_limits`, `heap_stats`, `collect` as a stub). JS-visible bindings: `window`, `document` (getElementById, querySelector, querySelectorAll, createElement, createTextNode, body, documentElement, head), node and element wrappers with one wrapper per node (tree navigation and mutation, textContent, innerHTML, attributes, id, className, classList, style properties, value, checked, tagName, matches, closest, offsetWidth and getBoundingClientRect), events (addEventListener and removeEventListener with capture, once and passive, bubbling, stopPropagation, preventDefault, script dispatchEvent, inline `on*` handlers), timers, requestAnimationFrame, queueMicrotask, fetch with a minimal `Response`, and a minimal `Promise`. Stale nodes throw `InvalidStateError`.
- DOM tests use a fake in-memory `Host` (`fake_host.blood`, `fake_host_impl.blood`).

Not done in the DOM layer:

- No garbage collector, so `collect` does nothing.
- No `DOMException` constructor; host errors are `Error` objects with DOMException names.
- Promises have no `Promise.all`, `race` or `allSettled`, and there is no `async`/`await`.
- Events have no `EventTarget` constructor, custom event details, or shadow DOM retargeting. `window` listeners attach to the document node.
- `fetch` ignores headers and credentials options, and `Response` has no headers object.
- The fake host's selectors support tags, `*`, `#id`, `.class`, attributes, descendant and child combinators, and comma lists only.
- Sangre has not implemented `Host` yet, so nothing has been hooked up to the browser.

Not done yet:

- Class fields and private names, regular expressions, tagged templates, optional chaining, modules, generators and `async`. A minimal `Promise` exists in DOM realms only.
- `eval`, `Date`, `RegExp`, `Map`, `Set`, `Proxy`, and some methods such as `String.prototype.match` and locale methods.
- Some early errors are not enforced, for example function declarations in some statement positions, and some sloppy-mode failed assignments are silent.
- No garbage collector yet; objects live until the realm is dropped.
- Lone surrogate escapes are stored as U+FFFD, because strings are kept as UTF-8.
- `Error.stack` is not provided. `console.log` prints array holes as `<empty>`.

## Build and test

Install Blood 0.0.26, then from the repository root:

```sh
blood check
blood lint
blood test
```

The parse corpus in `corpus/parse/` is run by `blood test` and can also be run with a summary:

```sh
tools/corpus.sh
```

JavaScript runs on the bytecode VM by default. To use the tree-walking interpreter instead, call `Realm.set_exec_mode(.Tree)` on a realm, or pass `--tree` to the `sangre-js` runner (`--vm` selects the VM explicitly). `python3 tools/test262.py --tree` runs the test262 subset on the tree-walker.

Build the runner with `blood build cli`. Run the execution corpus through `blood test`, and the test262 subset with `python3 tools/test262.py` (add `-v` to list failures).

Each parse corpus file starts with `# ok <expected S-expression>` or `# error <text that the error must contain>`.

## Layout

- `lexer.blood`: tokens and lexer
- `ast.blood`: AST node types
- `parser.blood`: parser
- `print.blood`: S-expression printer used by tests
- `value.blood`, `heap.blood`, `interp.blood`, `expr.blood`, `ops.blood`, `stmt.blood`, `convert.blood`, `number.blood`: interpreter
- `builtins.blood`, `native.blood`, `*_builtins.blood`, `json.blood`, `bigint.blood`: built-ins
- `run.blood`: script runner
- `cli/`: command-line runner, a separate workspace package so the library needs no host access
- `workspace.blood`: groups the library and `cli/`
- `*_tests.blood`: unit tests and the corpus runners
- `corpus/run/`: execution tests, each with a `.expected` file
- `corpus/parse/`: hand-written parse tests
- `test262/`: vendored test262 subset (BSD license)
- `corpus/dom/`: DOM corpus scripts with `.expected` files
- `binding.blood`, `realm.blood`, `dom*.blood`: DOM binding types, Engine API and bindings
- `fake_host.blood`, `fake_host_impl.blood`: fake in-memory Host for tests
- `tools/test262.py`: test262 subset runner
- `tools/dom_bench/run.py`: DOM event dispatch benchmark; see the script for usage
- `docs/DESIGN.md`: design notes
- `.github/workflows/ci.yml`: CI workflow (check, lint, test, parse corpus)
- `ci/github-workflow.yml`: copy of the CI workflow

## License

MIT. See [LICENSE](LICENSE).

## Depending on sangre-js from Sangre

The repository root is the `sangre_js` library package. The command-line runner
lives in `cli/` (`sangre_js_cli`), so the library has no `main` and needs no
`Env`, `Fs` or `Stdio` access. Depend on the root and drop the caps:

```blood
Dep { name: "sangre_js", source: .Git { url: "https://github.com/port1991/sangre-js.git", rev: "<commit>" } }
```

Before this change the dependency needed `caps: [.Env, .Fs, .Stdio]`, because
`blood check` checks the library's `main`.

## Step limits and wrappers

Every engine entry (`eval`, `run_task`, `dispatch_event`, `run_microtasks`)
starts with a fresh step budget, so the host does not reset the counter. When
an entry goes over `steps_per_task`, the stop cannot be caught by JS `try`,
`catch` or `finally`. `eval` returns `Completion.Aborted { why: "step limit" }`,
`run_task` sets `TaskRun.aborted`, `dispatch_event` sets `Dispatched.aborted`,
and after `run_microtasks` the host reads `Realm.aborted()`.

`Realm.steps_used() -> u64` returns the steps consumed by the most recent
engine entry, including microtasks run by `run_task`. If the entry aborted, the
count includes the aborting step, so it is `steps_per_task + 1`. It is 0 before
any entry and after a `run_task` with no queued task. Reading it does not change
the count. A host can add it to a running total after each entry to enforce a
budget across many entries.

`Realm.wrapper_nodes()` returns the `NodeId`s the realm holds wrappers for, one
per node, in the same shape as `Collected.released`.
