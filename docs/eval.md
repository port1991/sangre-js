# eval: design

Status: reviewed and approved by JS Runtime, which owns call_user_ex, construct
and the generator VM (gen_vm), with the changes listed in section 8. Implemented
in eval.blood.

## 1. The eval function

Create a built-in function object eval on the global object, writable true,
enumerable false, configurable true. Its native implementation always
performs an indirect eval: it runs in global scope. Direct eval is decided at
the call site, not inside the function.

## 2. Direct eval detection

A call is a direct eval when all of these hold:

- the callee expression is the identifier eval (after decoding escapes), and
- resolving that name finds no binding, and the global object's eval property
  is still the original built-in eval function.

Detection happens where calls are evaluated:

- Tree walker: Interp.eval_call in expr.blood, before evaluating the callee as
  a value. If the callee node is Ident("eval") and the check above passes,
  evaluate the arguments and run PerformEval with direct = true.
- Generator VM: the compiler emits Call for eval(...) like any call.   Record a flag on the existing Call opcode (and on CallSpread, for
  eval(...spread)) when the callee is the identifier eval. No new opcode. The runtime check that eval is the built-in
  still happens at run time, in the same helper the tree walker uses.
- eval?.(...), (0, eval)(...), and calls through a member such as
  window.eval are indirect.
- (eval)(...) is direct: a parenthesized expression evaluates to the same
  reference as the expression inside it, so the callee is still the identifier
  reference eval. The original draft listed it as indirect, which is wrong.
- eval(a, b) with extra arguments is still direct: every argument is evaluated,
  then all but the first are ignored.
- The callee name may be written with escapes (ev\u0061l) and still counts.
- If the name eval resolves to a local binding whose value is the original
  built-in eval, the call is still direct (the reference is not a property
  reference and the value is %eval%). A local binding with any other value
  makes it an ordinary call.

Optional calls and super calls are never direct eval.

## 3. Parsing eval code

- The argument, if it is not a string, is returned unchanged.
- Parse as a Script. A SyntaxError is thrown to the caller.
- Strictness of the eval code: direct eval in strict code, or code whose
  directive prologue has "use strict", is strict. Indirect eval is strict only
  by its own directive.
- Early errors use the same checks as scripts, plus eval-specific ones:
  new.target is not allowed in eval code outside a function; in direct eval
  inside a function, return, and super in the right places, follow the
  containing function; in direct eval, ContainsArguments is allowed only when
  the caller is not in a class field initializer or static block.
- Private names: direct eval code may use private names visible in the
  caller's scope. parse_with_privs already accepts outer private names.

## 4. Scopes

Let caller_env be the environment where the eval call runs.

Rules:

- Indirect eval: variable environment and lexical environment are the global
  environment. this is the global object.
- Direct eval, sloppy eval code: variable environment is the caller's variable
  environment (the nearest function or global var scope). Lexical environment
  is a new declarative environment whose outer environment is the caller's
  lexical environment. var declarations and function declarations in the eval
  code are hoisted into the caller's variable environment, unless they would
  conflict with a lexical binding between that scope and the caller; a
  conflict is a SyntaxError. Global var declarations create global object
  properties as in scripts, and cannot be deleted.
- Direct eval, strict eval code: both environments are a new declarative
  environment whose outer environment is the caller's lexical environment.
  Declarations stay inside the eval code and disappear afterwards, except
  through closures created inside it.

Lexical declarations (let, const, class) in eval code always go into the fresh
lexical environment.

this, new.target, super and arguments inside direct eval come from the
caller's function environment, found by walking the environment chain the same
way they are resolved today. Indirect eval gets global this and no
new.target, super or arguments.

## 5. Closures

Functions created inside eval capture the environment they are defined in.
For sloppy direct eval, var bindings live in the caller's variable
environment, so closures see later changes to the caller's variables and the
caller sees variables declared by eval. For strict eval, closures keep the
eval's own declarative environment alive; the collector already traces
environments from function objects, so no new roots are needed.

Eval code is stored as a new Program in rt.progs, like Function constructor
code. Function objects created by eval record that program in their source
field, so they keep working after eval returns.
The collector frees programs that no live function, class initializer or
generator state references, and always keeps the newest program. Closures
created by eval code keep their eval program through that source field.

## 6. Generator VM and steps

- Eval from inside a generator or async function is still direct eval if the
  call syntax matches. The eval code itself runs on the tree walker as a
  nested script; it does not suspend. yield or await inside eval code is a
  SyntaxError unless it is inside a nested function that allows it.
- Step counting: eval code runs through the same tick path, so it counts
  toward steps_used and the step limit. Parsing does not count steps.
- Recursion depth: eval counts as a call for the depth limit.
- The call path change is limited to detecting direct eval and passing the
  caller environment and strictness to a new PerformEval routine. Normal calls
  are unchanged.

VM interplay (bytecode VM, stage 1):

- A function containing direct eval (in its body or in nested arrows) stays on
  the tree-walker.
- Any function lexically nested inside a function containing sloppy direct
  eval also falls back to the tree-walker, because sloppy eval can add var
  bindings that shadow names seen by nested functions. Strict eval does not
  need this, since its declarations stay in the eval's own scope.
- The reserved VM Eval op stays unused until a later stage.
- Helpers for this scan live in eval.blood: contains_direct_eval(prog, fn) and
  nested_in_sloppy_direct_eval(prog, fn). They are syntactic: a call counts
  when its callee is the bare identifier eval, whether or not eval is still
  the built-in at run time.
- The bytecode VM compiler (compile.blood) already refuses these functions
  with its own scan, so no hook was added there. corpus/run/eval.js and the
  eval unit cases give the same output with the VM on and off.

## 7. Tests

Corpus cases for direct vs indirect, sloppy hoisting into the caller, strict
isolation, global indirect eval, closures, and eval inside generators; then
the test262 eval directories.

## 8. Review changes and known gaps

Approved review changes:

1. The global eval property is writable true, enumerable false, configurable true.
2. (0, eval)(...) is indirect; eval(a, b) with extra arguments is still direct.
3. gen_vm uses a flag on the existing Call op, and the built-in check lives in
   one runtime helper.
4. VM interplay added to section 6.
5. A function containing direct eval must create arguments. The engine creates
   arguments for every non-arrow function today, and arguments.blood completes
   it lazily on first read of the binding, so this already holds.
6. Annex B function-in-block hoisting from eval code is not supported (below).

Known gaps:

- Annex B.3.3: in browsers, a sloppy function declaration inside a block, if
  or switch in eval code also creates a var binding in the enclosing var
  scope. sangre-js keeps block function declarations block-scoped everywhere,
  so such a name is not visible outside its block after eval returns.
- Annex B.3.5: in browsers, sloppy direct eval inside a catch block may add a
  var with the same name as the catch parameter. sangre-js throws a
  SyntaxError for that clash, as the normative rules without Annex B say.
- Deletable eval bindings: vars created by eval inside a function can be
  deleted with the delete operator in browsers. sangre-js keeps them
  undeletable, like ordinary function vars.
- Class field initializers and static blocks are recognized because they run
  with the class constructor as the active function but with no new.target.
  Direct eval there rejects `arguments` and `super()`.
- Script-level "use strict" is not applied at run time by the engine (only
  early errors and function directives are). Direct eval at the top level of a
  strict script is therefore treated as sloppy unless the eval code itself is
  strict. Functions with their own "use strict" and class code are detected.
