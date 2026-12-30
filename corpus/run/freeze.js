const o = Object.freeze({ a: 1 })
o.a = 2
o.b = 3
console.log(o.a, o.b)
const arr = Object.freeze([1])
try { arr.push(2) } catch (e) { console.log(e.name) }
console.log(arr.length)
