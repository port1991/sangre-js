let s = ''
for (let i = 0; i < 5; i++) { if (i === 1) continue; if (i === 4) break; s += i }
console.log(s)
let n = 0
while (n < 3) n++
do { n += 10 } while (false)
console.log(n)
outer: for (let i = 0; i < 3; i++) { for (let k = 0; k < 3; k++) { if (k === 1) continue outer; if (i === 2) break outer; console.log(i, k) } }
let m = 0
for (const x of [1, 2, 3]) m += x
for (const key in { a: 1, b: 2 }) m += key
for (const ch of 'xyz') m += ch
console.log(m)
console.log(1 ? 'yes' : 'no', 0 || 'or', 1 && 'and', null ?? 'nil', '' ?? 'empty')
