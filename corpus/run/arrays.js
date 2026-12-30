const a = [3, 1, 2]
a.push(4)
console.log(a, a.pop(), a.shift(), a.unshift(9), a)
console.log([1, 2, 3, 4].slice(1, 3), [1, 2, 3, 4].splice(1, 2))
console.log(a.indexOf(2), a.includes(9), a.concat([7, 8]), [1, 2, 3].reverse())
console.log([3, 1, 2].sort(), [3, 1, 2, 10].sort((x, y) => x - y), ['b', 'a'].sort())
console.log(Array.isArray(a), Array.isArray({}), Array(3).length)
