const config = {
  name: 'sangre',
  version: 1,
  flags: { js: true, dom: false },
  pages: [
    { url: 'https://example.com/', scripts: ['a.js', 'b.js'] },
    { url: 'https://example.org/', scripts: [] },
  ],
  note: 'quotes " and newline \n inside',
}
const pretty = JSON.stringify(config, null, 2)
console.log(pretty)
const copy = JSON.parse(pretty)
console.log(JSON.stringify(copy) === JSON.stringify(config))
copy.pages.forEach(p => console.log(p.url, p.scripts.length))
const clone = JSON.parse(JSON.stringify(config))
clone.flags.js = false
console.log(config.flags.js, clone.flags.js)
