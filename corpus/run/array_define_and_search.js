// defineProperty on an array index grows length
var a = [1];
Object.defineProperty(a, "2", { value: 5 });
console.log(a.length, a[2]);
var b = [];
Object.defineProperty(b, "2", { get: function () { return 12; }, configurable: true });
console.log(b.length, b[2], b.every(function (v, i) { return i === 2 ? v !== 12 : true; }));
Object.defineProperties([], {});
var c = [1];
Object.defineProperties(c, { 3: { value: 7, enumerable: true } });
console.log(c.length);

// shrinking stops at a non-configurable element
var d = [0, 1];
Object.defineProperty(d, "1", { configurable: false });
try { Object.defineProperty(d, "length", { value: 1 }); } catch (e) { console.log(e.name); }
console.log(d.length, d[1]);

// index past a non-writable length is rejected
var e = [1, 2];
Object.defineProperty(e, "length", { writable: false });
try { Object.defineProperty(e, "2", { value: 3 }); } catch (err) { console.log(err.name); }
console.log(e.length, Object.getOwnPropertyDescriptor(e, "length").writable);

// String exotic indexes are found by array methods
var s = new String("undefined");
console.log(Array.prototype.lastIndexOf.call(s, "f"), Array.prototype.indexOf.call(s, "f"));
console.log(Array.prototype.map.call(s, function (ch) { return ch; }).join(""));

// primitive receivers are boxed, so the callback sees the wrapper
Boolean.prototype[0] = true;
Boolean.prototype.length = 1;
console.log(Array.prototype.map.call(false, function (v, i, o) { return o instanceof Boolean; })[0]);

// lastIndexOf fromIndex
var t = [0, true, 3, {}, false];
console.log(t.lastIndexOf(true), t.lastIndexOf(true, undefined), t.lastIndexOf(true, NaN), t.lastIndexOf(true, -Infinity));
console.log([0, 1, 2, 1].lastIndexOf(1), [0, 1, 2, 1].lastIndexOf(1, 2), [0, 1, 2, 1].lastIndexOf(1, -2), [0, 1, 2, 1].lastIndexOf(1, "-1"));
console.log([1, 2].lastIndexOf(1, 1.9), [1, 2].lastIndexOf(2, Infinity));
