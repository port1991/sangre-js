function r() { return r() }
try { r() } catch (e) { console.log(e.name) }
