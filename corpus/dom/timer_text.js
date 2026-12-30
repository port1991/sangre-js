// drive
var out = document.getElementById('out')
var ticks = 0
out.textContent = 'waiting'
var id = setInterval(function () {
  ticks += 1
  out.textContent = 'tick ' + ticks
  if (ticks === 3) {
    clearInterval(id)
    console.log('stopped after', ticks)
  }
}, 100)
setTimeout(function () { console.log('timeout fired, text =', out.textContent) }, 1000)
requestAnimationFrame(function (t) { console.log('frame at', t) })
