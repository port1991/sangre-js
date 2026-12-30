// Async generators, async generator methods, yield*, and for-await-of
async function* seq(n) {
  for (let i = 1; i <= n; i++) {
    yield await Promise.resolve(i * 10);
  }
  return "end";
}

class Stream {
  async *items() {
    const r = yield* seq(3);
    yield r;
    yield* [Promise.resolve("x"), "y"];
  }
}

(async () => {
  const out = [];
  for await (const v of new Stream().items()) {
    out.push(v);
  }
  console.log("stream:", out.join(","));

  let closed = false;
  const syncIter = {
    n: 0,
    [Symbol.iterator]() { return this; },
    next() { return { value: Promise.resolve(++this.n), done: false }; },
    return() { closed = true; return { value: undefined, done: true }; }
  };
  const got = [];
  for await (const v of syncIter) {
    got.push(v);
    if (v === 2) break;
  }
  console.log("sync:", got.join(","), "closed:", closed);
})();
