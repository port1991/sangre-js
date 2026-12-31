var arr = [];
for (var i = 0; i < 1000; i++) arr.push(i);
var sum = 0;
for (var r = 0; r < 300; r++) {
  for (var x of arr) sum += x;
}
console.log(sum);
