// click: btn
// click: btn
// click: btn
var count = 0
var button = document.getElementById('btn')
var out = document.getElementById('out')
button.addEventListener('click', function (e) {
  count += 1
  out.textContent = 'Clicked ' + count + ' times'
  out.classList.toggle('even', count % 2 === 0)
})
button.addEventListener('click', function () {
  console.log('count is now', count, 'even:', out.classList.contains('even'))
})
