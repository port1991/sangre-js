function Point(x, y) { this.x = x; this.y = y }
Point.prototype.sum = function () { return this.x + this.y }
const p = new Point(2, 3)
console.log(p.sum(), p instanceof Point, p instanceof Object, p.constructor === Point)
const o = { v: 10, get() { return this.v }, arrow() { const f = () => this.v; return f() } }
console.log(o.get(), o.arrow())
const g = o.get
try { g() } catch (e) { console.log(e.name) }
console.log(o.get.call({ v: 5 }), o.get.apply({ v: 6 }))
const bound = o.get.bind({ v: 7 })
console.log(bound())
function Ret() { this.a = 1; return { a: 2 } }
console.log(new Ret().a)
