import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = fileURLToPath(new URL('../data.sqlite', import.meta.url))
if (!existsSync(path)) {
  console.error('Сначала запустите приложение через start.cmd.')
  process.exit(1)
}
const db = new DatabaseSync(path, { readOnly: true })
const html = readFileSync(new URL('console.html', import.meta.url))
const queries = readFileSync(new URL('demo.sql', import.meta.url), 'utf8')
  .replace(/^--.*$/gm, '')
  .split(';')
  .filter((s) => s.trim())
  .map((s) => s.trim() + ';')
const statements = queries.map((sql) => db.prepare(sql))
const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:3107') {
    res.writeHead(403).end()
    return
  }
  if (req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html)
    return
  }
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  if (req.url === '/queries') return res.end(JSON.stringify(queries))
  const match = req.url.match(/^\/query\/([01])$/)
  if (!match) return res.writeHead(404).end()
  try {
    const stmt = statements[match[1]]
    const rows = stmt.all()
    const columns = rows.length
      ? Object.keys(rows[0])
      : (stmt.columns?.().map((c) => c.name) ?? [])
    res.end(JSON.stringify({ columns, rows: rows.map(Object.values) }))
  } catch {
    res.writeHead(500).end()
  }
})
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? 'Порт занят. Проверьте http://127.0.0.1:3107/'
      : e,
  )
  process.exitCode = 1
})
server.listen(3107, '127.0.0.1', () =>
  console.log('SQL-консоль: http://127.0.0.1:3107/'),
)
