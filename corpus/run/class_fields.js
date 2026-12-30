// Class fields, private elements, static blocks, and #x in obj
let trace = [];
let keyCalls = 0;
function makeKey() { keyCalls++; return "computed"; }

class Base {
  pub = (trace.push("base-pub"), 10);
  #secret = 7;
  [makeKey()] = 99;
  static count = 0;
  static #tag = "Base";
  static {
    this.count = 100;
    trace.push("static:" + this.#tag);
  }
  constructor() { trace.push("base-ctor"); }
  #twice() { return this.#secret * 2; }
  get #val() { return this.#secret; }
  set #val(v) { this.#secret = v; }
  peek() { return this.#twice() + this.#val; }
  bump(n) { this.#val = this.#val + n; }
  static isBase(o) { return (#secret in o) && (#twice in o); }
}

class Sub extends Base {
  sub = (trace.push("sub-field:" + (new.target === undefined)), super.peek() + 1);
  fn = function() {};
  constructor() {
    trace.push("sub-pre");
    super();
    trace.push("sub-post");
  }
}

let s = new Sub();
s.bump(3);
console.log(trace.join(","));
console.log(keyCalls, s.computed, s.sub, s.peek(), s.fn.name, Base.count, Base.isBase(s), Base.isBase({}));
