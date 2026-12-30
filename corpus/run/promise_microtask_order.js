// Microtask ordering: then-chains interleaved with resolved thenables.
const log = [];
Promise.resolve().then(() => log.push("p1")).then(() => log.push("p2")).then(() => log.push("p3"));
Promise.resolve().then(() => log.push("q1")).then(() => log.push("q2"));
Promise.resolve({ then(resolve) { log.push("thenable"); resolve("t"); } }).then(v => log.push("t1:" + v)).then(() => log.push("t2"));
new Promise(resolve => { log.push("executor"); resolve(Promise.resolve("adopted")); }).then(v => log.push("adopt1:" + v)).then(() => log.push("adopt2"));
Promise.resolve().then(() => log.push("r1")).then(() => { log.push("r2"); return { then(resolve) { log.push("thenable2"); resolve(); } }; }).then(() => log.push("r3"));
log.push("sync");
Promise.resolve().then(() => {}).then(() => {}).then(() => {}).then(() => {}).then(() => {}).then(() => console.log(log.join(",")));
