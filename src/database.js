import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { destinations, vehicles } from './catalog.js'

const schema = readFileSync(new URL('../sql/schema.sql', import.meta.url), 'utf8')
export function openDatabase(path, demo) {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true })
  transaction(db, () => initialize(db, demo))
  return db
}
export function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status })
}
function field(value) {
  check(typeof value === 'string' && value.trim(), 'Заполните все поля.')
  return value.trim()
}
function initialize(db, demo) {
  db.exec(schema)
  if (db.prepare('SELECT 1 FROM counters').get()) return
  db.exec("INSERT INTO counters VALUES ('T', 0), ('C', 0)")
  if (!demo) return
  for (const [destination, vehicleId] of [
    ['Казань', 'V-03'],
    ['Москва', 'V-05'],
    ['Казань', 'V-02'],
    ['Казань', 'V-06'],
    ['Самара', 'V-01'],
    ['Санкт-Петербург', 'V-04'],
  ])
    mutate(db, 'trips', null, { destination, vehicleId })
  for (const [tripId, name, size] of [
    ['T-001', 'Офисная мебель', 5],
    ['T-001', 'Бытовая техника', 3],
    ['T-001', 'Коробки с книгами', 2],
    ['T-001', 'Светильники', 1],
    ['T-002', 'Стройматериалы', 24],
    ['T-003', 'Текстиль', 8],
    ['T-004', 'Автозапчасти', 10],
    ['T-005', 'Посуда', 4],
  ])
    mutate(db, 'cargo', null, { tripId, name, size })
}

function ensureCapacity(db, tripId, vehicleId, extra = 0, exclude = '') {
  const vehicle = vehicles.find((v) => v.id === vehicleId)
  check(vehicle, 'Выберите автомобиль из списка.')
  const { used } = db
    .prepare(
      `SELECT COALESCE(SUM(size),0) AS used
    FROM cargo WHERE tripId=? AND id<>?`,
    )
    .get(tripId, exclude)
  check(
    used + extra <= vehicle.capacity,
    `Недостаточно места. Вместимость автомобиля — ${vehicle.capacity} яч., требуется — ${used + extra}. Операция отменена.`,
    409,
  )
}

export function mutate(db, table, id, body) {
  if (id) {
    check(db.prepare(`SELECT 1 FROM ${table} WHERE id=?`).get(id), 'Запись уже удалена.', 404)
    if (!body) {
      db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id)
      return
    }
  }
  check(!('id' in body), 'ID назначается автоматически и не меняется.')
  const trip = table === 'trips'
  let fields
  if (trip) {
    const { destination, vehicleId } = body
    check(destinations.includes(destination), 'Выберите пункт назначения из списка.')
    ensureCapacity(db, id ?? '', vehicleId)
    fields = { destination, vehicleId }
  } else {
    const { size } = body
    const tripId = field(body.tripId)
    const name = field(body.name)
    check(
      Number.isSafeInteger(size) && size > 0,
      'Размер груза должен быть целым положительным числом.',
    )
    const target = db.prepare('SELECT * FROM trips WHERE id=?').get(tripId)
    check(target, 'Рейс не найден.', 404)
    if (id) {
      const source = db
        .prepare(
          `SELECT destination FROM trips
        JOIN cargo ON cargo.tripId=trips.id WHERE cargo.id=?`,
        )
        .get(id)
      check(
        source.destination === target.destination,
        `Перенос невозможен. Пункты назначения не совпадают (${source.destination} и ${target.destination}).`,
        409,
      )
    }
    ensureCapacity(db, tripId, target.vehicleId, size, id ?? '')
    fields = { tripId, name, size }
  }
  const keys = Object.keys(fields)
  const values = Object.values(fields)
  if (id) {
    db.prepare(`UPDATE ${table} SET ${keys.map((k) => k + '=?')} WHERE id=?`).run(...values, id)
  } else {
    const kind = trip ? 'T' : 'C'
    const { n } = db.prepare('UPDATE counters SET n=n+1 WHERE kind=? RETURNING n').get(kind)
    id = kind + '-' + String(n).padStart(3, '0')
    db.prepare(`INSERT INTO ${table} (id,${keys}) VALUES (?,${keys.map(() => '?')})`).run(
      id,
      ...values,
    )
  }
  return { id, ...fields }
}

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
