// Compound assignment and updates to a global deleted during GetValue.
var count = 0;
Object.defineProperty(globalThis, "gx", { configurable: true, get: function () { delete globalThis.gx; return 2; } });
(function () {
  "use strict";
  try { count++; gx ^= 3; count++; } catch (e) { console.log(e.name); }
  count++;
})();
console.log(count, "gx" in globalThis);
Object.defineProperty(globalThis, "gy", { configurable: true, get: function () { delete globalThis.gy; return 2; } });
Object.defineProperty(globalThis, "gz", { configurable: true, get: function () { delete globalThis.gz; return 5; } });
(function () { "use strict"; try { gz++; } catch (e) { console.log(e.name); } })();
console.log("gz" in globalThis);
undeclared_sloppy = 3;
console.log(undeclared_sloppy);

// Relational comparison converts objects with the number hint.
console.log({ valueOf: function () { return 1; }, toString: function () { return "9"; } } < 2);
console.log({ toString: function () { return "1"; } } >= 1);
console.log(new Boolean(true) > false, new Number(3) <= 2);
console.log("10" < "9", "a" < "b");

// Function prototype is not configurable.
var d = Object.getOwnPropertyDescriptor(function () {}, "prototype");
console.log(d.writable, d.enumerable, d.configurable);

// Strict parameter and name early errors.
function bad(src) { try { Function(src); console.log("accepted"); } catch (e) { console.log(e.name); } }
bad("function f(a, a) { 'use strict'; }");
bad("function f(eval) { 'use strict'; }");
bad("'use strict'; function arguments() {}");
bad("'use strict'; function g() { function h(arguments) {} }");
bad("function f(a, a) { }");
bad("'use strict'; eval = 1;");
bad("'use strict'; arguments++;");
