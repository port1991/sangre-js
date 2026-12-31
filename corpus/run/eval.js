// Direct and indirect eval
console.log(typeof eval, eval.length, eval.name);
var d = Object.getOwnPropertyDescriptor(globalThis, "eval");
console.log(d.writable, d.enumerable, d.configurable);
console.log(eval("1 + 2"), eval(), eval(42), eval(""), eval("var q = 1"));

// Sloppy direct eval leaks vars and functions into the caller
function leak() {
  eval("var a = 1; function fa() { return 2; }");
  return [a, fa()];
}
console.log(leak().join(","));
function param(p) { eval("var p = 5"); return p; }
console.log(param(1));

// Strict eval is isolated
function strictFn() { "use strict"; eval("var b = 1"); return typeof b; }
console.log(strictFn());
function strictCode() { eval("'use strict'; var c = 1"); return typeof c; }
console.log(strictCode());
function strictClosure() { return eval("'use strict'; let k = 3; (function () { return k; })"); }
console.log(strictClosure()(), typeof k);

// Indirect eval uses the global scope
function indirect() { (0, eval)("var g = 4"); var inner = function () { (0, eval)("var g5 = 8"); return typeof g5; }; return [typeof g, inner(), typeof g5]; }
console.log(indirect().join(","), g, globalThis.g5, typeof g2);
var e2 = eval;
function assigned() { e2("var g3 = 6"); return typeof g3; }
console.log(assigned(), g3);

// this and arguments inside eval
var obj = { v: 7, m: function () { return eval("this.v"); } };
console.log(obj.m(), (0, eval)("this") === globalThis);
function args(x) { return eval("arguments[0] + arguments.length"); }
console.log(args(10));
function arrowArgs(x) { var f = () => eval("arguments[0]"); return f(); }
console.log(arrowArgs(11));

// Closures over eval scope
function closure() {
  var get = eval("(function () { return later; })");
  var later = 12;
  return get();
}
console.log(closure());

// Lexical clashes
function clash() { let x = 1; try { eval("var x = 2"); return "no error"; } catch (e) { return e.name; } }
console.log(clash());
function clashBlock() { { let y = 1; try { eval("var y = 2"); return "no error"; } catch (e) { return e.name; } } }
console.log(clashBlock());
function clashFn() { let z = 1; try { eval("function z() {}"); return "no error"; } catch (e) { return e.name; } }
console.log(clashFn());

// Eval inside generators and async functions
function* gen() { var a = 1; yield eval("a + 1"); yield eval("var gb = 5"); yield gb; yield eval(yield "pause"); }
var gi = gen();
var gout = [gi.next().value, gi.next().value, gi.next().value, gi.next().value, gi.next(9).value];
console.log(gout.join(","));
async function af() { var a = 2; return eval("a + 3"); }
af().then(function (v) { console.log("async", v); });

// Errors
try { eval("{"); } catch (e) { console.log(e.name); }
try { eval("new.target"); } catch (e) { console.log("top new.target", e.name); }
function nt() { return eval("new.target"); }
console.log(nt());

// Annex B function-in-block inside eval code is not supported: block
// functions stay block-scoped instead of becoming var bindings.
function annexB() { eval("{ function bf() {} }"); return typeof bf; }
console.log("annexB block function:", annexB());
