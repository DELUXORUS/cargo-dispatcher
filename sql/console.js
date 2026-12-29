import { createConsole } from './routes.js'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = fileURLToPath(new URL('../data.sqlite', import.meta.url))
if (!existsSync(path)) {
  console.error('Сначала запустите приложение через start.cmd.')
  process.exit(1)
}
const db = new DatabaseSync(path, { readOnly: true })
const serveConsole = createConsole(db)
const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET' || req.headers.host !== '127.0.0.1:3107') {
    res.writeHead(403).end()
    return
  }
  try {
    serveConsole(req.url === '/' ? '/sql' : req.url, res)
  } catch {
    res.writeHead(500).end()
  }
})
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? 'Порт занят. Проверьте http://127.0.0.1:3107/' : e)
  process.exitCode = 1
})
server.listen(3107, '127.0.0.1', () => console.log('SQL-консоль: http://127.0.0.1:3107/'))
