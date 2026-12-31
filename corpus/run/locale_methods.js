console.log("ß".toLocaleUpperCase() === "ß" || "ß".toLocaleUpperCase() === "SS", "ABC".toLocaleLowerCase());
console.log("a".localeCompare("b"), "b".localeCompare("a"), "a".localeCompare("a"), "ab".localeCompare("a"), "a".localeCompare("ab"));
console.log(new String("h").localeCompare("\u0068"), "abc".localeCompare());
console.log([1, null, [2, 3], undefined, "x"].toLocaleString(), ({}).toLocaleString(), "x".toLocaleString());
console.log((5).toLocaleString(), (255).toLocaleString(16));
var o = { toString: function () { return "custom"; } };
console.log(o.toLocaleString(), [o].toLocaleString());
var a = { toLocaleString: function () { return "A"; } };
console.log([a, 2].toLocaleString());
try { String.prototype.localeCompare.call(null, "a"); } catch (e) { console.log(e.name); }
try { Object.prototype.toLocaleString.call(undefined); } catch (e) { console.log(e.name); }
console.log(String.prototype.toLocaleLowerCase.length, String.prototype.localeCompare.length, typeof [].toLocaleString);
