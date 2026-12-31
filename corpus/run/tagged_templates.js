function tag(strings) {
  var parts = [];
  for (var i = 0; i < strings.length; i++) parts.push(strings[i] + "/" + strings.raw[i]);
  return parts.join(",") + " args:" + Array.prototype.slice.call(arguments, 1).join("|");
}
console.log(tag`a\nb\\${1 + 1}c\u0041`);
function site() { return tag`x`; }
console.log(site() === site(), Object.isFrozen(site()), Object.isFrozen(site().raw));
console.log((function (s) { return this === undefined ? "undef" : "this"; }).call(null, 0) === "undef");
var obj = { m: function (s) { return this === obj; } };
console.log(obj.m`y`);
console.log(String.raw`a\nb${"-"}${"\t"}`, String.raw({ raw: ["p", "q"] }, 1), String.raw({ raw: "ab" }, "-"));
function bad(src) { try { new Function(src); return "ok"; } catch (e) { return e.name; } }
console.log(bad("`\\unicode`"), bad("(s => s)`\\unicode`"), bad("`\\00`"), bad("(s => s)`\\00`"));
