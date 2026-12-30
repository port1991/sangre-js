const a = [1, 2, 3]
a.length = 1
console.log(a, a.length)
a[3] = 9
console.log(a.length, a[1], JSON.stringify(a))
const b = [1, , 3]
console.log(b.length, JSON.stringify(b), b.map(x => x * 2).length)
