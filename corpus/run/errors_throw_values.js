try { throw 'text' } catch (e) { console.log(e) }
try { throw 42 } catch (e) { console.log(e + 1) }
try { throw { code: 7 } } catch (e) { console.log(e.code) }
