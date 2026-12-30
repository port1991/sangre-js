const a = [1, 2, 3, 4]
console.log(a.map(x => x * x), a.filter(x => x % 2 === 0), a.reduce((s, x) => s + x, 0), a.reduce((s, x) => s + x))
let sum = 0
a.forEach((x, i) => { sum += x * i })
console.log(sum, a.some(x => x > 3), a.every(x => x > 0), a.find(x => x > 2), a.findIndex(x => x > 2), [1].find(x => x > 2))
console.log(a.join('-'), a.join(), [[1, 2], [3]].join())
