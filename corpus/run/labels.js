let out = []
loop: for (let i = 0; i < 3; i++) { out.push(i); if (i === 1) break loop }
console.log(out)
block: { out.push('a'); break block; out.push('never') }
console.log(out)
let c = 0
l: for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { c++; continue l } }
console.log(c)
