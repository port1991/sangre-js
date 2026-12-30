// drive
fetch('/todos.json').then(function (res) {
  if (!res.ok) throw new Error('bad status ' + res.status)
  return res.json()
}).then(function (data) {
  var list = document.getElementById('list')
  data.forEach(function (t) {
    var li = document.createElement('li')
    li.textContent = t
    list.appendChild(li)
  })
  console.log('loaded', data.length)
}).catch(function (e) { console.log('error', e.message) })
fetch('/missing').catch(function (e) { console.log('missing:', e.name) })
