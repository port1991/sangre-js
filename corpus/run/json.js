const data = { name: 'todo', items: [1, 2, { done: true }], none: null }
const text = JSON.stringify(data)
console.log(text)
console.log(JSON.stringify(data, null, 2))
const back = JSON.parse(text)
console.log(back.items[2].done, JSON.stringify(back) === text)
console.log(JSON.stringify([undefined, null, NaN]), JSON.stringify({ a: undefined, b: 1 }), JSON.stringify(undefined))
console.log(JSON.parse('"\\u0041"'), JSON.parse('  [1, 2]  ').length)
console.log(JSON.stringify({ a: 1, b: 2 }, ['b']))
