// for(let) per-iteration capture, template literals, and for..in benchmark
const base = { a: 1, b: 2, c: 3, d: 4 };
let total = 0;
for (let round = 0; round < 3000; round++) {
    const fns = [];
    for (let i = 0; i < 4; i++) {
        fns.push(() => i);
    }
    for (const fn of fns) total += fn();
    for (const k in base) total += base[k];
    const s = `r=${round}:t=${total}`;
    total += s.length;
}
console.log(total);
