try { throw new Error('boom') } catch (e) { console.log(e.name, e.message) } finally { console.log('finally') }
try { null.x } catch (e) { console.log(e instanceof TypeError, e.name) }
try { undefinedFn() } catch (e) { console.log(e.name) }
function f() { try { return 'try' } finally { console.log('f finally') } }
console.log(f())
function g() { try { throw 'x' } finally { return 'finally wins' } }
console.log(g())
try { try { throw 1 } finally { throw 2 } } catch (e) { console.log('caught', e) }
try { JSON.parse('{') } catch (e) { console.log(e.name) }
console.log(String(new TypeError('bad')), new RangeError().name)
