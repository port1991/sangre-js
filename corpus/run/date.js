// Date built-in: construction, parsing, getters, setters, and formatting.
console.log("call", typeof Date(), Date());
console.log("now", Date.now(), new Date().getTime());
console.log("epoch", new Date(0).toISOString(), new Date(0).toString(), new Date(0).toUTCString());
console.log("parts", new Date(Date.UTC(2020, 1, 29, 3, 4, 5, 6)).toISOString());
console.log("copy", new Date(new Date(1234)).getTime());
console.log("parse", Date.parse("2020-01-02"), Date.parse("2020-01-02T03:04:05.006Z"), Date.parse("Thu, 01 Jan 1970 00:00:00 GMT"), Date.parse("nope"));
console.log("expanded", new Date("+010000-01-01T00:00:00.000Z").toISOString(), new Date(-1, 0, 1).toISOString());
console.log("year99", new Date(99, 0, 1).getFullYear(), Date.UTC(99, 0));
const d = new Date(Date.UTC(2021, 5, 15, 12, 30, 45, 100));
console.log("get", d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCDay(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCMilliseconds(), d.getTimezoneOffset());
console.log("local", d.getFullYear(), d.getMonth(), d.getDate(), d.getDay(), d.getHours());
d.setUTCDate(1);
d.setUTCMonth(0);
console.log("set", d.toISOString(), d.setTime(0), d.valueOf());
const bad = new Date(NaN);
console.log("invalid", bad.toString(), bad.getTime(), bad.setMonth(1));
try { bad.toISOString(); } catch (e) { console.log("iso", e.name); }
console.log("json", JSON.stringify(new Date(0)), JSON.stringify(new Date(NaN)));
console.log("prim", new Date(0)[Symbol.toPrimitive]("number"), new Date(0)[Symbol.toPrimitive]("string"));
console.log("tag", Object.prototype.toString.call(new Date(0)), Object.prototype.toString.call(Date.prototype));
try { Date.prototype.getTime.call({}); } catch (e) { console.log("brand", e.name); }
class Sub extends Date {}
const s = new Sub(0);
console.log("sub", s instanceof Sub, s instanceof Date, s.toISOString());
console.log("clip", new Date(8.64e15).getTime(), new Date(8.64e15 + 1).getTime());
console.log("locale", new Date(0).toLocaleString(), new Date(0).toLocaleDateString(), new Date(0).toLocaleTimeString());
console.log("year", new Date(0).getYear(), Date.prototype.toGMTString === Date.prototype.toUTCString);
console.log("datestr", new Date(0).toDateString(), new Date(0).toTimeString());
