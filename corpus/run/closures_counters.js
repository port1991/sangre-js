function makeCounter(start) { let n = start || 0; return () => ++n }
function makeBank(initial) {
  let balance = initial
  const history = []
  return {
    deposit(x) { balance += x; history.push(['deposit', x]); return balance },
    withdraw(x) { if (x > balance) throw new RangeError('insufficient funds'); balance -= x; history.push(['withdraw', x]); return balance },
    statement() { return history.map(h => h.join(':')).join(', ') },
  }
}
const c1 = makeCounter()
const c2 = makeCounter()
c1(); c1()
console.log(c1(), c2())
const bank = makeBank(100)
bank.deposit(50)
bank.withdraw(30)
try { bank.withdraw(1000) } catch (e) { console.log(e.name + ': ' + e.message) }
console.log(bank.statement())
const handlers = []
for (let i = 0; i < 3; i++) {
  const label = 'h' + i
  handlers.push(function () { return label })
}
console.log(handlers.map(h => h()).join(' '))
