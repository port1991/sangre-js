console.log(globalThis === globalThis, typeof globalThis.Object, globalThis.Math.max(1, 2))
globalThis.custom = 42
console.log(custom)
undeclaredGlobal = 5
console.log(undeclaredGlobal)
