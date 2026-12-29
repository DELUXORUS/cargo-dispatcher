import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createApp } from '../src/app.js'

async function start(path = ':memory:') {
  const server = createApp(path, false).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/api/'
  async function request(route, method = 'GET', body, status = 200) {
    const res = await fetch(url + route, { method, body: JSON.stringify(body) })
    const data = res.status === 204 ? null : await res.json()
    assert.equal(res.status, status, JSON.stringify(data))
    return data
  }
  return { request, close: () => new Promise((resolve) => server.close(resolve)) }
}

const trip = { destination: 'Казань', vehicleId: 'V-01' }
const cargo = { name: 'Посуда', size: 5, tripId: 'T-001' }

test('Справочники, выбор из списка и неизменяемые ID', async (t) => {
  const { request, close } = await start()
  t.after(close)
  const { vehicles } = await request('trips')
  assert.deepEqual([...new Set(vehicles.map((v) => v.capacity))], [8, 16, 32])
  await request('trips', 'POST', { ...trip, destination: '?' }, 400)
  await request('trips', 'POST', { ...trip, vehicleId: '?' }, 400)
  const created = await request('trips', 'POST', trip, 201)
  assert.equal(created.id, 'T-001')
  await request('trips/T-001', 'PUT', { ...trip, id: 'T-008' }, 400)
  await request('cargo', 'POST', cargo, 201)
  await request('cargo/C-001', 'PUT', { ...cargo, id: 'C-002' }, 400)
  for (const size of [0, -1, 1.2, '5']) await request('cargo', 'POST', { ...cargo, size }, 400)
  await request('cargo', 'POST', { ...cargo, name: '  ' }, 400)
})

test('Заполнение до лимита, перегруз и смена автомобиля', async (t) => {
  const { request, close } = await start()
  t.after(close)
  await request('trips', 'POST', trip, 201)
  await request('cargo', 'POST', cargo, 201)
  await request('cargo', 'POST', { ...cargo, size: 3 }, 201)
  await request('cargo', 'POST', { ...cargo, size: 1 }, 409)
  await request('cargo/C-001', 'PUT', { ...cargo, size: 6 }, 409)
  assert.equal((await request('cargo/C-001')).size, 5)
  await request('trips/T-001', 'PUT', { ...trip, vehicleId: 'V-03' })
  await request('cargo/C-001', 'PUT', { ...cargo, size: 13 })
  await request('trips/T-001', 'PUT', trip, 409)
  assert.equal((await request('trips/T-001')).vehicleId, 'V-03')
})

test('Перенос между рейсами и удаление', async (t) => {
  const { request, close } = await start()
  t.after(close)
  await request('trips', 'POST', trip, 201)
  await request('trips', 'POST', { destination: 'Москва', vehicleId: 'V-02' }, 201)
  await request('cargo', 'POST', cargo, 201)
  const moved = { ...cargo, tripId: 'T-002' }
  await request('cargo/C-001', 'PUT', moved, 409)
  await request('trips/T-002', 'PUT', { ...trip, vehicleId: 'V-02' })
  await request('cargo', 'POST', moved, 201)
  await request('cargo/C-001', 'PUT', moved, 409)
  assert.equal((await request('cargo/C-001')).tripId, cargo.tripId)
  await request('cargo/C-002', 'DELETE', null, 204)
  assert.equal((await request('cargo/C-001', 'PUT', moved)).id, 'C-001')
  assert.deepEqual(
    (await request('trips')).trips.map((t) => t.cargo.length),
    [0, 1],
  )
  await request('trips/T-002', 'DELETE', null, 204)
  assert.deepEqual(await request('cargo'), [])
})

test('Сохранение в SQLite после перезапуска', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'trvp006-'))
  const path = join(dir, 'test.sqlite')
  let app = await start(path)
  try {
    await app.request('trips', 'POST', trip, 201)
    await app.request('cargo', 'POST', cargo, 201)
    await app.close()
    app = await start(path)
    assert.deepEqual(await app.request('cargo/C-001'), { ...cargo, id: 'C-001' })
  } finally {
    await app.close()
    rmSync(path)

    rmdirSync(dir)
  }
})

test('Демонстрационные данные, SQL-запросы и доступ к файлам', async (t) => {
  const { openDatabase } = await import('../src/database.js')
  const { readFileSync } = await import('node:fs')
  const db = openDatabase(':memory:', true)
  t.after(() => db.close())
  db.exec(readFileSync(new URL('../sql/demo.sql', import.meta.url), 'utf8'))
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM trips').get().n, 6)
  const server = createApp(':memory:').listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  for (const path of ['/', '/app.js', '/style.css'])
    assert.equal((await fetch(url + path)).status, 200)
  assert.equal((await fetch(url + '/data.sqlite')).status, 404)
  const result = await fetch(url + '/api/trips', { method: 'POST', body: 'x'.repeat(70000) })
  assert.equal(result.status, 413)
})

test('Встроенная консоль показывает изменения в той же базе и отклоняет другие запросы', async (t) => {
  const server = createApp(':memory:', false).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port
  const get = async (path) => (await fetch(url + path)).json()
  assert.match(await (await fetch(url + '/')).text(), /href="\/sql"/)
  assert.match(await (await fetch(url + '/sql')).text(), /К рейсам/)
  assert.equal((await get('/queries')).length, 2)
  assert.deepEqual((await get('/query/0')).rows, [])
  for (const [path, body] of [['trips', trip], ['cargo', cargo]]) {
    const res = await fetch(url + '/api/' + path, { method: 'POST', body: JSON.stringify(body) })
    assert.equal(res.status, 201)
  }
  assert.deepEqual((await get('/query/0')).rows, [['T-001', 'Казань', 'V-01', 1, 5]])
  assert.deepEqual((await get('/query/1')).rows, [['C-001', 'Посуда', 5, 'T-001', 'Казань']])
  assert.equal((await fetch(url + '/query/2')).status, 404)
  assert.equal((await fetch(url + '/query/0', { method: 'POST' })).status, 404)
})
