function counter() { var c = 0; return function () { c += 1; return c; }; }
var s = 0;
for (var i = 0; i < 30000; i++) { var f = counter(); s = f(); }
console.log(s);
