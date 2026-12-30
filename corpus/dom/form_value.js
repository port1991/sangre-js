// input: name=Grace
// click: greet
var form = document.getElementById('name')
var greet = document.getElementById('greet')
greet.addEventListener('click', function (e) {
  var who = form.value
  var msg = document.createElement('p')
  msg.id = 'greeting'
  msg.textContent = 'Hello, ' + who + '!'
  document.body.appendChild(msg)
  console.log('greeted', who, 'length', who.length)
})
console.log('initial value:', form.value)
