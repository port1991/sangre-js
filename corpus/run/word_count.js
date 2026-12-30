const text = 'the quick brown fox jumps over the lazy dog the end'
const counts = {}
for (const w of text.split(' ')) counts[w] = (counts[w] || 0) + 1
const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
console.log(sorted.map(e => e[0] + '=' + e[1]).join(' '))
console.log(Object.keys(counts).length)
