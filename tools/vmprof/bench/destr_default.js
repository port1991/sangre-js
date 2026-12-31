// Destructuring, default params, rest params benchmark
function calc({ x = 1, y = 2 }, [a, b = 3], ...rest) {
    let s = x + y + a + b;
    for (let i = 0; i < rest.length; i++) s += rest[i];
    return s;
}
const o = { x: 10 };
const arr = [4];
let total = 0;
for (let i = 0; i < 20000; i++) {
    total += calc(o, arr, 5, 6);
}
console.log(total);
