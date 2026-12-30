{
// SameValueZero and canonical keys
const m = new Map();
m.set(NaN, 'nan'); m.set(-0, 'zero'); m.set('1', 'str'); m.set(1, 'num');
console.log(m.get(NaN), m.get(0), m.get('1'), m.get(1), m.size, Object.is([...m.keys()][1], 0));
m.set(NaN, 'nan2'); console.log(m.get(NaN), m.size, [...m.keys()].map(String).join('|'));
const s = new Set([NaN, -0, 0, 'a', 'a']); console.log(s.size, s.has(NaN), Object.is([...s][1], 0));

// insertion order after delete and re-add
const o = new Map([['a', 1], ['b', 2], ['c', 3]]);
o.delete('b'); o.set('b', 4);
console.log([...o.keys()].join(''), o.size);

// live iteration
const live = new Map([[1, 'a'], [2, 'b'], [3, 'c']]);
const seen = [];
for (const [k] of live) { seen.push(k); if (k === 1) { live.delete(2); live.set(4, 'd'); live.delete(3); live.set(3, 'c2'); } }
console.log(seen.join(','), [...live.entries()].map(e => e.join('')).join(','));

// clear keeps suspended iterators live for later additions
const c = new Map([[1, 1], [2, 2], [3, 3]]);
const ci = c.values();
console.log(ci.next().value); c.clear(); console.log(c.size); c.set(4, 4);
console.log(ci.next().value, JSON.stringify(ci.next()));

// forEach live and thisArg
const f = new Set([1, 2, 3]); const fl = [];
f.forEach(function (v, k, coll) { fl.push(v + ':' + (v === k) + ':' + (coll === f) + ':' + this.tag); if (v === 1) { f.delete(2); f.add(4); } }, { tag: 'T' });
console.log(fl.join(','));
const mf = []; new Map([['k', 'v']]).forEach((v, k) => mf.push(k + v)); console.log(mf.join(','));

// iterators
const mi = new Map([['x', 1]]).entries();
console.log(mi[Symbol.iterator]() === mi, Object.getPrototypeOf(mi) === Object.getPrototypeOf(new Map().keys()), Object.prototype.toString.call(mi));
console.log(Object.prototype.toString.call(new Set().values()), Set.prototype.keys === Set.prototype.values, Map.prototype[Symbol.iterator] === Map.prototype.entries, Set.prototype[Symbol.iterator] === Set.prototype.values);
const chained = [...new Set(['p', 'q']).entries()].map(e => e.join('')).join(','); console.log(chained);
try { Object.getPrototypeOf(new Map().keys()).next.call({}); } catch (e) { console.log(e.name); }
try { Object.getPrototypeOf([].keys()).next.call(new Map().keys()); } catch (e) { console.log(e.name); }
try { Object.getPrototypeOf(new Map().keys()).next.call(new Set().values()); } catch (e) { console.log(e.name); }

// constructors call adder observably
const calls = [];
class ObsMap extends Map { set(k, v) { calls.push('m' + k); return super.set(k, v); } }
const om = new ObsMap([[1, 1], [2, 2]]);
console.log(calls.join(','), om instanceof ObsMap, om instanceof Map, Object.getPrototypeOf(om) === ObsMap.prototype, om.size);
class ObsSet extends Set { add(v) { calls.push('s' + v); return super.add(v); } }
new ObsSet([3, 4]); console.log(calls.join(','));
let protoSeen = '';
class ProtoMap extends Map { constructor(it) { super(it); } check() {} }
// subclass prototype visible during construction
class P2 extends Map {}
const p2 = new P2();
console.log(p2 instanceof P2);

// iterable closing
let closed = 0;
const bad = { [Symbol.iterator]() { let n = 0; return { next() { n++; return { value: n === 1 ? 5 : [1], done: false }; }, return() { closed++; return {}; } }; } };
try { new Map(bad); } catch (e) { console.log(e.name, closed); }
let closed2 = 0;
const bad2 = { [Symbol.iterator]() { return { next() { return { value: 1, done: false }; }, return() { closed2++; return {}; } }; } };
class ThrowAdd extends Set { add(v) { throw new RangeError('no'); } }
try { new ThrowAdd(bad2); } catch (e) { console.log(e.name, closed2); }
try { new Map([[1]]); } catch (e) { console.log(e.name); }
try { new Set(null); } catch (e) { console.log('null ok'); }
try { new Map(undefined); } catch (e) { console.log('undef ok'); }
try { new Set(5); } catch (e) { console.log(e.name); }

// species and descriptors
console.log(Map[Symbol.species] === Map, Set[Symbol.species] === Set, Object.getOwnPropertyDescriptor(Map, Symbol.species).set === undefined);
const d = Object.getOwnPropertyDescriptor(Map.prototype, 'size'); console.log(d.get.name, d.enumerable, d.configurable, d.set === undefined);
console.log(Map.length, Set.length, WeakMap.length, WeakSet.length, Map.name, Map.prototype.set.length, Map.prototype.forEach.length, Set.prototype.add.name, Set.prototype.keys.name);

// require new and brand checks
for (const C of [Map, Set, WeakMap, WeakSet]) { try { C(); } catch (e) { console.log(e.name); } }
try { Map.prototype.size; } catch (e) { console.log(e.name); }
try { Set.prototype.has.call(new Map(), 1); } catch (e) { console.log(e.name); }
try { Map.prototype.forEach.call(new Map(), 1); } catch (e) { console.log(e.name); }

// WeakMap / WeakSet
const wm = new WeakMap(); const key = {}; const sym = Symbol('w');
console.log(wm.set(key, 1) === wm, wm.set(sym, 2) === wm, wm.get(key), wm.get(sym), wm.has(sym), wm.delete(sym), wm.has(sym));
for (const badKey of [1, 's', null, undefined, true, Symbol.for('reg')]) {
  try { wm.set(badKey, 1); console.log('no throw'); } catch (e) { console.log(e.name); }
  console.log(wm.has(badKey), wm.get(badKey), wm.delete(badKey));
}
const ws = new WeakSet(); ws.add(key); ws.add(sym);
console.log(ws.has(key), ws.has(sym), ws.delete(key), ws.has(key), ws.has(1));
try { ws.add(Symbol.for('reg')); } catch (e) { console.log(e.name); }
const wcalls = [];
class OW extends WeakMap { set(k, v) { wcalls.push('w'); return super.set(k, v); } }
new OW([[key, 1]]); console.log(wcalls.join(','), typeof WeakMap.prototype.size, typeof WeakMap.prototype.forEach);
console.log(Object.prototype.toString.call(wm), Object.prototype.toString.call(ws));

// many keys exercise hash indexes and string buckets
const big = new Map();
for (let i = 0; i < 5000; i++) big.set('key' + i, i);
for (let i = 0; i < 5000; i += 2) big.delete('key' + i);
let sum = 0; for (const v of big.values()) sum += v;
console.log(big.size, sum, big.get('key4999'), big.has('key4998'));

}
{
// prototype from new.target observed during construction
class Sub2 extends Set { }
const ss = new Sub2([1]); console.log(Object.getPrototypeOf(ss) === Sub2.prototype, ss instanceof Sub2);
class Sub3 extends WeakSet {} console.log(new Sub3() instanceof Sub3);

// iterator closing when entry getter throws
let closed = 0;
const entry = {};
Object.defineProperty(entry, '0', { get() { throw new RangeError('k'); } });
const iterable = { [Symbol.iterator]() { let done = false; return { next() { if (done) return { done: true }; done = true; return { value: entry, done: false }; }, return() { closed++; return {}; } }; } };
try { new Map(iterable); } catch (e) { console.log(e.name, closed); }
try { new WeakMap(iterable); } catch (e) { console.log(e.name, closed); }

// adder replaced with non callable
const savedSet = Map.prototype.set; Map.prototype.set = 1;
try { new Map([[1, 2]]); } catch (e) { console.log(e.name); } Map.prototype.set = savedSet;

// string keys that are different objects with same content
const m = new Map();
m.set('ab', 1); m.set('a' + 'b', 2); m.set(String.fromCharCode(97, 98), 3);
console.log(m.size, m.get('ab'));

// keys that are objects
const k1 = {}, k2 = {};
const om = new Map([[k1, 1]]); om.set(k2, 2);
console.log(om.get(k1), om.get(k2), om.get({}), om.delete(k1), om.size);

// undefined and null and booleans
const u = new Map(); u.set(undefined, 1); u.set(null, 2); u.set(true, 3); u.set(false, 4);
console.log(u.get(undefined), u.get(null), u.get(true), u.get(false), u.delete(null), u.has(null), u.size);

// iteration protocol used by destructuring and spread and Array.from
const [first, ...rest] = new Map([[1, 'a'], [2, 'b'], [3, 'c']]);
console.log(first.join(''), rest.length);
console.log(Array.from(new Set([1, 2, 3])).join(''));
const ys = []; for (const v of new Set(['a', 'b'])) ys.push(v); console.log(ys.join(''));

// deleting while iterating sets
const st = new Set([1, 2, 3, 4]); const out = [];
for (const v of st) { out.push(v); if (v === 1) { st.delete(2); st.delete(4); st.add(5); } if (v === 3) st.add(2); }
console.log(out.join(''));

// forEach on map sees re-added keys
const fm = new Map([['a', 1], ['b', 2]]); const fo = [];
fm.forEach((v, k) => { fo.push(k); if (k === 'a') { fm.delete('b'); fm.set('c', 3); } });
console.log(fo.join(''), fm.size);

// size after operations
const sz = new Set(); sz.add(1).add(1).add(2); sz.delete(1); console.log(sz.size); sz.clear(); console.log(sz.size, sz.add(5) === sz);

// species descriptor location
console.log(Object.getOwnPropertyDescriptor(Set, Symbol.species).get.name, Object.prototype.hasOwnProperty.call(Map.prototype, Symbol.species));
console.log(Object.getOwnPropertyDescriptor(Map.prototype, Symbol.toStringTag).value, Object.getOwnPropertyDescriptor(Object.getPrototypeOf(new Set().keys()), Symbol.toStringTag).value);

}
