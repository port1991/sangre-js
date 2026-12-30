# ok (program (class Base nil (method "constructor" (function-expr nil (x = (num 1)) (block (expr (= (. this (id x)) (id x))) (expr (= (. this (id target)) new.target))))) (get "value" (function-expr nil () (block (return (. this (id x)))))) (set "value" (function-expr nil (v) (block (expr (= (. this (id x)) (id v)))))) (method (computed (str "comp")) (function-expr nil () (block (return (. this (id x)))))) (static method "create" (function-expr nil (v) (block (return (new this (id v))))))) (class Derived (id Base) (method "constructor" (function-expr nil (x) (block (decl const (f (arrow nil () (. this (id x))))) (expr (call super (id x))) (expr (= (. this (id init)) (call (id f))))))) (get "value" (function-expr nil () (block (return (+ (. super (id value)) (num 1)))))) (static method "create" (function-expr nil (v) (block (return (call (. super (id create)) (* (id v) (num 2)))))))) (decl const (Expr (class-expr Inner null (method "constructor" (function-expr nil () (block (return (object)))))))))
class Base {
  constructor(x = 1) {
    this.x = x;
    this.target = new.target;
  }
  get value() { return this.x; }
  set value(v) { this.x = v; }
  ["comp"]() { return this.x; }
  static create(v) { return new this(v); }
  ;
}

class Derived extends Base {
  constructor(x) {
    const f = () => this.x;
    super(x);
    this.init = f();
  }
  get value() { return super.value + 1; }
  static create(v) { return super.create(v * 2); }
}

const Expr = class Inner extends null {
  constructor() { return {}; }
};
