import { createConsole } from '../sql/routes.js'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openDatabase, check, transaction, mutate } from './database.js'
import { vehicles, destinations } from './catalog.js'
const file = (name) => fileURLToPath(new URL('../' + name, import.meta.url))
export function createApp(path = file('data.sqlite'), demo = true) {
  const db = openDatabase(path, demo)
  const serveConsole = createConsole(db)
  const assets = new Map([
    ['/', 'html'],
    ['/style.css', 'css'],
    ['/app.js', 'javascript'],
  ])
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    function json(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(data))
    }
    try {
      const route = req.url.split('?')[0]
      const method = req.method
      if (
        method === 'GET' &&
        (route === '/sql' || route === '/queries' || route.startsWith('/query/'))
      )
        return serveConsole(route, res)
      if (assets.has(route) && method === 'GET') {
        res.setHeader('Content-Type', 'text/' + assets.get(route) + '; charset=utf-8')
        return res.end(readFileSync(file('public' + (route === '/' ? '/index.html' : route))))
      }
      const match = route.match(/^\/api\/(trips|cargo)(?:\/([TC]-\d+))?$/)
      check(match, 'Адрес не найден.', 404)
      const [, table, id] = match
      if (method === 'GET') {
        if (id) {
          const row = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id)
          check(row, 'Запись не найдена.', 404)
          return json(200, row)
        }
        if (table === 'cargo')
          return json(200, db.prepare('SELECT * FROM cargo ORDER BY rowid').all())
        const trips = db.prepare('SELECT * FROM trips ORDER BY rowid').all()
        const cargo = db.prepare('SELECT * FROM cargo WHERE tripId=? ORDER BY rowid')
        for (const b of trips) b.cargo = cargo.all(b.id)
        return json(200, { trips, vehicles, destinations })
      }
      check(id ? ['DELETE', 'PUT'].includes(method) : method === 'POST', 'Недопустимый метод.', 405)
      let body
      if (method !== 'DELETE') {
        let raw = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          raw += chunk
          if (raw.length > 65536) {
            req.resume()
            return json(413, { error: 'Слишком большой запрос.' })
          }
        }
        try {
          body = JSON.parse(raw)
        } catch {
          check(false, 'Некорректный JSON.')
        }
        check(body && typeof body === 'object' && !Array.isArray(body), 'Укажите данные записи.')
      }
      const result = transaction(db, () => mutate(db, table, id, body))
      json(result ? (id ? 200 : 201) : 204, result)
    } catch (e) {
      if (!e.status) console.error(e)
      json(e.status || 500, { error: e.status ? e.message : 'Ошибка сервера.' })
    }
  })
  server.on('close', () => db.close())
  return server
}
