// click: btn
var order = []
var btn = document.getElementById('btn')
window.addEventListener('click', function () { order.push('window') }, true)
document.body.addEventListener('click', function () { order.push('body-capture') }, true)
btn.addEventListener('click', function (e) { order.push('button:' + e.type) })
document.body.addEventListener('click', function () { order.push('body-bubble') })
window.addEventListener('click', function () { order.push('window-bubble') })
btn.addEventListener('click', function () {
  Promise.resolve().then(function () { console.log('order:', order.join(' > ')) })
})
