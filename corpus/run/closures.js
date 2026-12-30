function counter() { let n = 0; return { inc() { return ++n }, get: () => n } }
const c = counter()
c.inc(); c.inc()
console.log(c.get(), counter().get())
const fns = []
for (let i = 0; i < 3; i++) fns.push(() => i)
console.log(fns.map(f => f()))
const gns = []
for (var j = 0; j < 3; j++) gns.push(() => j)
console.log(gns.map(f => f()))
const adder = a => b => a + b
console.log(adder(2)(3))
