// Prototype-chain 1-hop & 2-hop IC benchmark
const grand = { scale: 3 };
const proto = Object.create(grand);
proto.bias = 7;
proto.step = function(n) { return (this.v + this.bias) * this.scale + n; };
const objs = [];
for (let i = 0; i < 16; i++) {
    const o = Object.create(proto);
    o.v = i;
    objs.push(o);
}
let acc = 0;
for (let i = 0; i < 100000; i++) {
    const o = objs[i & 15];
    acc += o.bias + o.scale;
}
console.log(acc);
