function add(a, b) { return a + b }
console.log(add(1, 2), add(1), add.length, add.name)
const sq = function (x) { return x * x }
console.log(sq(4), (x => x + 1)(1), ((x, y) => x * y)(3, 4))
function args() { let s = 0; for (let i = 0; i < arguments.length; i++) s += arguments[i]; return s }
console.log(args(1, 2, 3), args())
console.log(Math.max(...[1, 5, 2]), add(...[10, 20]))
function outer() { return inner(); function inner() { return 'inner' } }
console.log(outer())
