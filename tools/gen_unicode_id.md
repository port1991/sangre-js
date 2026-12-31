# tools/gen_unicode_id.py

Generates `unicode_id.blood`, the tables the lexer uses to decide which
characters may start or continue an identifier.

1. Download `DerivedCoreProperties.txt` from the Unicode Character Database:
   https://www.unicode.org/Public/UCD/latest/ucd/DerivedCoreProperties.txt
2. Run:

   python3 tools/gen_unicode_id.py DerivedCoreProperties.txt unicode_id.blood

The script collects the `ID_Start` and `ID_Continue` ranges, merges ranges that
touch, and writes two sorted tables of inclusive `[start, end]` pairs plus a
binary search. `unicode_id_start` and `unicode_id_continue` look characters up.

ECMA-262 identifier rules built on top of these tables, in `lexer.blood`:

- IdentifierStart: `$`, `_`, or any ID_Start character.
- IdentifierPart: IdentifierStart, `$`, ZWNJ (U+200C), ZWJ (U+200D), or any
  ID_Continue character.

The committed table was generated from Unicode 18.0.0. Regenerate it and commit
the result when moving to a newer Unicode version. The generator uses only the
Python standard library.
