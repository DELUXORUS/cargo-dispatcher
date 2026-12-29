import { readFileSync } from 'node:fs'
const html = readFileSync(new URL('console.html', import.meta.url))
const queries = readFileSync(new URL('demo.sql', import.meta.url), 'utf8')
  .replace(/^--.*$/gm, '')
  .split(';')
  .filter((s) => s.trim())
  .map((s) => s.trim() + ';')

export function createConsole(db) {
  const statements = queries.map((sql) => db.prepare(sql))
  return function serveConsole(route, res) {
    if (route === '/sql') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html)
      return
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    if (route === '/queries') return res.end(JSON.stringify(queries))
    const match = route.match(/^\/query\/([01])$/)
    if (!match) return res.writeHead(404).end()
    const stmt = statements[match[1]]
    const rows = stmt.all()
    const columns = rows.length ? Object.keys(rows[0]) : (stmt.columns?.().map((c) => c.name) ?? [])
    res.end(JSON.stringify({ columns, rows: rows.map(Object.values) }))
  }
}
