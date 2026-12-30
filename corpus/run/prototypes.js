const proto = { greet() { return 'hello ' + this.name } }
const o = Object.create(proto)
o.name = 'world'
console.log(o.greet(), proto.isPrototypeOf(o), Object.getPrototypeOf(o) === proto)
function A() {}
A.prototype.kind = 'A'
const a = new A()
console.log(a.kind, a instanceof A)
console.log(Object.keys(a), Object.getOwnPropertyNames(A.prototype).includes('kind'))
