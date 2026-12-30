# ok (program (try (block (throw (new (id Error) (str "x")))) (catch e (block)) (finally (block))))
try { throw new Error("x") } catch (e) {} finally {}
