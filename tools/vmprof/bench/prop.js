var o = { a: 1, b: 2, c: 3, d: 4 };
var sum = 0;
for (var i = 0; i < 300000; i++) {
  o.a = i;
  sum += o.a + o.b + o.c + o.d;
}
console.log(sum);
