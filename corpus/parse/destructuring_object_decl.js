# ok (program (decl const ((pat-object (shorthand "a" a) (prop "b" c) (shorthand "d" d = (num 4)) (prop "e" (pat-array f)) (rest g)) (id o))))
const {a, b: c, d = 4, e: [f], ...g} = o
