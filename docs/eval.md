# eval: design (not implemented)

Status: proposal for review by JS Runtime, which owns call_user_ex, construct
and the generator VM (gen_vm). Nothing here is implemented yet.

## 1. The eval function

Create a built-in function object eval on the global object, writable,
non-configurable false, enumerable false. Its native implementation always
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
- Generator VM: the compiler emits Call for eval(...) like any call. Either
  emit a distinct DirectEval opcode when the callee is the identifier eval, or
  record a flag on the Call opcode. The runtime check that eval is the
  built-in still happens at run time.
- (eval)(...), eval?.(...), eval(...) with a comma expression, and calls
  through a member such as window.eval are indirect.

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

## 7. Tests

Corpus cases for direct vs indirect, sloppy hoisting into the caller, strict
isolation, global indirect eval, closures, and eval inside generators; then
the test262 eval directories.
