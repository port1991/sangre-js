function check(src) {
  try { new Function(src); return "ok"; } catch (e) { return e.name; }
}
var cases = [
  "{ let f; let f }",
  "{ let f; var f }",
  "{ var f; { let f } }",
  "{ function f() {} let f }",
  "switch (0) { case 1: let f; default: const f = 1 }",
  "switch (0) { case 1: let f; default: var f }",
  "try {} catch (e) { let e }",
  "function g() { let a; var a }",
  "if (true) const x = 1",
  "while (false) let x;",
  "for (;;) let x;",
  "label: let x;",
  "if (true) function f() {}",
  "{ let a } let a",
  "for (let i = 0; i < 1; i++) { let i }",
  "function h() { var a; { let a } }",
  "function k(x) { function x() {} }",
  "{ let a; { let a } }",
  "let\\nx = 1",
  "function* f() { let\\n yield 0; }"
];
for (var i = 0; i < cases.length; i++) console.log(cases[i].replace(/\\n/g, "\\\\n"), check(cases[i]));
