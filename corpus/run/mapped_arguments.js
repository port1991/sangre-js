function mapped(a, b) {
  a = 1;
  console.log(arguments[0], arguments[1]);
  arguments[1] = "x";
  console.log(b);
  var d = Object.getOwnPropertyDescriptor(arguments, "callee");
  console.log(arguments.callee === mapped, d.writable, d.enumerable, d.configurable);
}
mapped(10, 20);
function dup(a, a) { a = 3; console.log(arguments[0], arguments[1]); }
dup(1, 2);
function strictArgs(a) { "use strict"; a = 2; console.log(arguments[0]); try { arguments.callee; } catch (e) { console.log(e.name); } }
strictArgs(1);
function defaults(a = 1) { a = 2; console.log(arguments[0]); try { arguments.callee; } catch (e) { console.log(e.name); } }
defaults(0);
function unmap(a) { delete arguments[0]; a = 5; console.log(arguments[0]); }
unmap(1);
function frozen(a) { Object.defineProperty(arguments, "0", { writable: false }); a = 9; console.log(arguments[0], a); }
frozen(1);
function strictFn() { "use strict"; try { strictFn.caller; } catch (e) { console.log(e.name); } try { strictFn.arguments = 1; } catch (e) { console.log(e.name); } }
strictFn();
