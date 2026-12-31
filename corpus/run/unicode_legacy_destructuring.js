var \u{10400}x = 1;
console.log(\u{10400}x);
var a𐐁 = 2;
console.log(a𐐁);
function bad(src) { try { new Function(src); return "ok"; } catch (e) { return e.name; } }
console.log(bad("var \u0301 = 1"), bad("'use strict'; var s = '\\052'"), bad("var s = '\\052'"), bad("'\\8'"), bad("'use strict'; 012"), bad("012"));
var o = {};
[{} = 1] = [[]];
[[a = 3] = []] = [[]];
console.log(a);
console.log(bad("var a, b; ({ a: ([b]) } = { a: [42] });"), bad("var a; [(a)] = [1];"), bad("for (let let in {}) {}"));
