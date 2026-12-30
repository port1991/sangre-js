# ok (program (try (block) (catch (pat-array e (pat-object (shorthand "m" m))) (block))) (for-of (decl const ((pat-array k v) nil)) (id pairs) (block)) (for-in (pat-object (shorthand "a" (id a))) (id o) (block)))
try {} catch ([e, {m}]) {}
for (const [k, v] of pairs) {}
for ({a} in o) {}
