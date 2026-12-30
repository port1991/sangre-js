# test262 subset

A subset of [test262](https://github.com/tc39/test262), the ECMAScript conformance suite, vendored at commit 3bdf15a6e251c469fea90cc613486b84272785a7.

test262 is licensed under the BSD license; see [LICENSE](LICENSE) in this folder. Copyright (C) 2012 Ecma International and other contributors, as stated in each file.

## How the subset was chosen

Files come from `test/language` (expressions, statements, types, literals, automatic semicolon insertion, comments, white space, line terminators, identifier resolution, block scope, arguments object, function code, global code, keywords, reserved words, punctuators, statement lists, directive prologue) and `test/built-ins/{Array,Boolean,Error,JSON,Math,Number,Object,String}`.

A file is left out when it:

- declares any `features` metadata,
- has the flags `module`, `async`, `onlyStrict` or `raw`,
- includes a harness file other than `assert.js`, `compareArray.js` or `propertyHelper.js`,
- lives under `with`, `class`, `super`, `regexp`, `eval-code`, `destructuring`, `generators`, `tagged-template`, `import` or `export`,
- mentions syntax or built-ins this engine does not have yet, such as `eval`, `Function(`, `class`, `Symbol`, `Date`, `RegExp`, `Proxy`, `Reflect`, `$262`, `with`, generators, `async`, BigInt, `Map`, `Set`, `Promise`, typed arrays, `EvalError`, `URIError`, URI encoding, spread, optional chaining, or modules.

The choice depends only on the test files, not on whether this engine passes them. Some tests for unsupported features still slip through, and they count as failures.

`manifest.txt` lists the 9097 selected files. Run them with `python3 tools/test262.py`.
