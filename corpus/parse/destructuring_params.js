# ok (program (function f (a (pat-array b c) = (array) (pat-object (shorthand "d" d)) = (object) ...rest) (block)) (decl const (g (arrow nil ((pat-array x) y = (num 1)) (id x)))))
function f(a, [b, c] = [], {d} = {}, ...rest) {}
const g = ([x], y = 1) => x
