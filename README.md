# sangre-js

A from-scratch JavaScript engine for the [Sangre](https://github.com/port1991/sangre) web browser, written in the [Blood](https://github.com/anomalyco/blood) programming language.

> An independent project by zatoshi.dev, built with the Blood programming language, not affiliated with or endorsed by the Blood project.

## Status

Early Stage 1. What exists and is tested today:

- **Lexer** for a core ECMAScript subset: identifiers (including Unicode letters and `\u` escapes), reserved words, numeric literals (decimal, fractions, exponents, hex, binary, octal, legacy octal, numeric separators), string literals with all standard escapes, basic template literals (including nested templates and substitutions), punctuators and operators, line comments, block comments, HTML-like comments and hashbang comments, and line-terminator tracking for automatic semicolon insertion.
- **Parser** that builds an AST: `var`/`let`/`const`, function declarations and expressions, arrow functions, `return`, `if`/`else`, `for`, `for-in`, `for-of`, `while`, `do-while`, `break`/`continue` (including labels), labeled statements, `throw`, `try`/`catch`/`finally`, blocks, empty statements, and expressions with JavaScript precedence and associativity: assignment and compound assignment, the comma operator, the conditional operator, `??`, `||`, `&&`, bitwise operators, equality, relational operators (`<`, `>`, `<=`, `>=`, `in`, `instanceof`), shifts, `+`, `-`, `*`, `/`, `%`, `**`, unary `+`, `-`, `!`, `~`, `typeof`, `void`, `delete`, prefix and postfix `++`/`--`, member access, calls, and `new`. Also object literals (including methods and spread), array literals (including holes and spread), and template literals. Basic automatic semicolon insertion is implemented, including the restricted `return`, `throw`, `break` and `continue`. Syntax errors report a message with line and column.
- **Design doc**: [docs/DESIGN.md](docs/DESIGN.md) covers value representation, garbage collection, interpreter style, and the DOM binding interface agreed with Sangre.

Not done yet:

- No interpreter or evaluator yet, so no JavaScript runs. There is no test262 conformance number yet.
- Regular expression literals, BigInt literals, classes, modules, `switch`, destructuring, default parameters, computed property names, getters/setters, optional chaining, tagged templates, generators and `async` are not supported; most of these give a clear "not supported yet" syntax error.
- Lone surrogate escapes are stored as U+FFFD, because strings are kept as UTF-8.
- No DOM bindings yet.

## Build and test

Install Blood 0.0.26, then from the repository root:

```sh
blood check
blood lint
blood test
```

The parse corpus in `corpus/parse/` is run by `blood test` and can also be run with a summary:

```sh
tools/corpus.sh
```

Each corpus file starts with `# ok <expected S-expression>` or `# error <text that the error must contain>`.

## Layout

- `lexer.blood`: tokens and lexer
- `ast.blood`: AST node types
- `parser.blood`: parser
- `print.blood`: S-expression printer used by tests
- `*_tests.blood`: unit tests and the corpus runner
- `corpus/parse/`: hand-written parse tests
- `docs/DESIGN.md`: design notes
- `ci/github-workflow.yml`: CI workflow, to be copied to `.github/workflows/ci.yml`

## License

MIT. See [LICENSE](LICENSE).
