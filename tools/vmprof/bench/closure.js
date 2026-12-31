function counter() { var c = 0; return function () { c += 1; return c; }; }
var f = counter();
var s = 0;
for (var i = 0; i < 60000; i++) s = f();
console.log(s);
