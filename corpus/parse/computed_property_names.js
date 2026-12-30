# ok (program (decl const (o (object (prop (computed (id k)) (num 1)) (method (computed (+ (id k) (num 2))) (function-expr nil () (block))) (get (computed (str "g")) (function-expr nil () (block)))))) (decl let ((pat-object (prop (computed (id k)) v)) (id o))))
const o = { [k]: 1, [k + 2]() {}, get ["g"]() {} };
let { [k]: v } = o;
