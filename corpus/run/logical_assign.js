let a = null
a ??= 5
let b = 0
b ||= 3
let c = 1
c &&= 7
let d = 2
d &&= 0
console.log(a, b, c, d)
let o = {}
o.x ??= 1
o.x ??= 2
console.log(o.x)
