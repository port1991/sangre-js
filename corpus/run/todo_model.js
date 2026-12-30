function createStore() {
  let items = []
  let nextId = 1
  return {
    add(title) { const item = { id: nextId++, title, done: false }; items.push(item); return item.id },
    toggle(id) { const it = items.find(i => i.id === id); if (it) it.done = !it.done },
    remove(id) { items = items.filter(i => i.id !== id) },
    pending() { return items.filter(i => !i.done).map(i => i.title) },
    toJSON() { return JSON.stringify(items) },
    load(text) { items = JSON.parse(text); nextId = items.reduce((m, i) => Math.max(m, i.id), 0) + 1 },
    count() { return items.length },
  }
}
const store = createStore()
store.add('write lexer')
store.add('write parser')
const id = store.add('write interpreter')
store.toggle(1)
store.remove(id)
console.log(store.pending(), store.count())
const saved = store.toJSON()
console.log(saved)
const other = createStore()
other.load(saved)
other.add('add tests')
console.log(other.pending(), other.toJSON())
