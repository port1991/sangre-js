const o = { name: 'a', 1: 'one', nested: { x: [1, 2] } }
console.log(o.name, o[1], o.nested.x[1], o.missing)
o.added = true
console.log(Object.keys(o), Object.values(o).length, Object.entries(o)[0])
console.log(delete o.added, 'added' in o, o.hasOwnProperty('name'))
const p = Object.assign({}, o, { name: 'b' })
console.log(p.name, Object.keys(Object.create(null)).length)
const spread = { ...o, name: 'c' }
console.log(spread.name, spread.nested === o.nested)
