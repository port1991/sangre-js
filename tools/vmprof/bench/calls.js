function add(a, b) { return a + b; }
var s = 0;
for (var i = 0; i < 60000; i++) s = add(s, 1);
console.log(s);
