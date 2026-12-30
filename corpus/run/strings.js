const s = 'Hello, World'
console.log(s.length, s.toUpperCase(), s.toLowerCase(), s.indexOf('o'), s.lastIndexOf('o'))
console.log(s.slice(7), s.slice(-5), s.substring(5, 0), s.includes('lo'), s.startsWith('Hello'), s.endsWith('World'))
console.log(s.split(', ').join('|'), s.replace('World', 'Blood'), s.repeat(2), '7'.padStart(3, '0'))
console.log('  x  '.trim() + '|', 'abc'.charCodeAt(1), String.fromCharCode(72, 105), 'abc'.charAt(5) + '|')
