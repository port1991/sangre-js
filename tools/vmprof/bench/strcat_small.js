var parts = [];
for (var k = 0; k < 200; k++) { var s = ''; for (var i = 0; i < 100; i++) s += 'ab'; parts.push(s.length); }
console.log(parts.length);
