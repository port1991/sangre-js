// Generator suspension/unwinding and async/await microtask interleaving
function* seq() {
  try {
    yield "g1";
    yield* ["g2", "g3"];
  } finally {
    console.log("gen-finally");
  }
}
const g = seq();
console.log(g.next().value, g.next().value, g.return("done").value);

const log = [];
async function a() {
  log.push("a0");
  const x = await Promise.resolve(1);
  log.push("a1:" + x);
  const y = await { then(res) { log.push("thenable"); res(2); } };
  log.push("a2:" + y);
  return x + y;
}
async function b() {
  log.push("b0");
  await Promise.resolve();
  log.push("b1");
}
a().then(v => log.push("a-done:" + v));
b().then(() => log.push("b-done"));
Promise.resolve()
  .then(() => log.push("p1"))
  .then(() => log.push("p2"))
  .then(() => log.push("p3"))
  .then(() => log.push("p4"))
  .then(() => console.log(log.join(",")));
