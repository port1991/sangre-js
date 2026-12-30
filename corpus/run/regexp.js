// RegExp literals, engine features, flags, and String regex methods.
const a = 12, b = 3;
console.log("div", a / b, (a) / b, [12][0] / b, { v: 12 }.v / b);
if (true) /ok/.test("ok") && console.log("if-re", true);
{ 1 } /ok/.test("ok") && console.log("blk-re", true);
function fn() {} /ok/.test("ok") && console.log("fn-re", true);
console.log("ret-re", (() => { return /foo/i.test("FOO"); })());

console.log("alt", /a(b|c)+d/.exec("zzabcbd")[0], /a(b|c)+d/.exec("zzabcbd")[1]);
console.log("backref", /(\w+)-\1/.exec("hi-hi")[0], /(\w+)-\1/.exec("hi-ho"));
console.log("named", /(?<y>\d{4})-(?<m>\d{2})/.exec("2026-12").groups.y, /(?<w>\w+)=\k<w>/.test("ab=ab"));
console.log("lookahead", /foo(?=bar)/.exec("foobar")[0], /foo(?!bar)/.test("foobar"), /foo(?!bar)/.test("foobaz"));
console.log("lookbehind", /(?<=\$)\d+/.exec("$42")[0], /(?<!\$)\d+/.exec("#42")[0], /(?<=a(.)c)d/.exec("abcd")[1]);
console.log("greedy-lazy", /a.+b/.exec("axbxb")[0], /a.+?b/.exec("axbxb")[0]);
console.log("empty-quant", /(a*)*/.exec("aa")[0], /(a*)*/.exec("aa")[1], /(a*){2,4}/.exec("a")[1]);

console.log("flags", /a/gimsuyd.flags, new RegExp("").source, new RegExp("a/b").source);
console.log("dotall", /a.b/.test("a\nb"), /a.b/s.test("a\nb"));
console.log("multiline", /^b/m.test("a\nb"), /^b/.test("a\nb"));
console.log("unicode", /^.$/u.test("😀"), /^.$/.test("😀"), /\u{1F600}/u.test("😀"));
console.log("casefold", /\u017F/iu.test("s"), /\u212A/iu.test("k"), /\u017F/i.test("s"));
const ry = /\d+/y;
ry.lastIndex = 2;
console.log("sticky", ry.exec("ab123")[0], ry.lastIndex, ry.exec("ab123"));
const rd = /(?<x>b)(c)?/d;
const md = rd.exec("ab");
console.log("indices", JSON.stringify(md.indices), JSON.stringify(md.indices.groups));

console.log("match", JSON.stringify("a1b2c3".match(/\d/g)));
console.log("matchAll", JSON.stringify([...("a1b2".matchAll(/(\w)(\d)/g))].map(m => m[0] + "@" + m.index)));
console.log("search", "hello world".search(/wor/));
console.log("replace", "2026-12-30".replace(/(?<y>\d{4})-(\d{2})-(\d{2})/, "$2/$3/$<y> ($$ $&)"));
console.log("replaceFn", "a1b2".replace(/\d/g, (m, off) => "[" + m + "@" + off + "]"));
console.log("replaceAll", "a-b-c".replaceAll(/-/g, "_"));
console.log("split", JSON.stringify("a1b2c".split(/(\d)/)));
console.log("splitLim", JSON.stringify("a,b,c,d".split(/,/, 2)));
console.log("proto", RegExp.prototype.source, RegExp.prototype.flags, RegExp.prototype.global, Object.prototype.toString.call(/a/));
class SubRe extends RegExp {}
const sr = new SubRe("a+", "g");
console.log("sub", sr instanceof SubRe, sr instanceof RegExp, "baaab".match(sr)[0]);
