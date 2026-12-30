// click: add
// click: add
var todos = []
var input = document.getElementById('name')
var list = document.getElementById('list')
function render() {
  list.innerHTML = ''
  todos.forEach(function (t, i) {
    var li = document.createElement('li')
    li.textContent = (i + 1) + '. ' + t
    li.setAttribute('data-index', String(i))
    list.appendChild(li)
  })
  document.getElementById('out').textContent = todos.length + ' items'
}
document.getElementById('add').addEventListener('click', function () {
  var text = input.value.trim()
  if (text === '') return
  todos.push(text)
  input.value = ''
  render()
})
input.value = 'buy milk'
document.getElementById('add').dispatchEvent(new Event('click'))
input.value = 'walk dog'
