# ok (program (expr (= (pat-array (id a) (id b) = (num 2)) (id xs))) (expr (= (pat-object (prop "a" (. (id o) (id x))) (rest (id r))) (id o))))
[a, b = 2] = xs; ({a: o.x, ...r} = o)
