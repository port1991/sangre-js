# ok (program (function counter () (block (decl let (n (num 0))) (return (arrow nil () (pre-++ (id n)))))))
function counter() { let n = 0; return () => ++n }
