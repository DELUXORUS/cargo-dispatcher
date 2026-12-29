const $ = (selector) => document.querySelector(selector)
const dialog = $('dialog')
const paths = {
  user: 'M20 21a8 8 0 0 0-16 0M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M6 18L18 6',
  edit: 'M4 16L17 3l4 4-13 13-5 1zM14 6l4 4',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  move: 'M3 8h18l-5-5M21 16H3l5 5',
  truck:
    'M2 5h13v13H8M4 18H2V5M15 9h4l3 5v4h-1M15 18h2M8 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0M21 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  box: 'M12 2l10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10M7 5l10 5',
}
function icon(name) {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`
}
document.querySelectorAll('i[data-icon]').forEach((i) => (i.innerHTML = icon(i.dataset.icon)))
function action(name, label, symbol, id = '') {
  return `<button class="icon ${symbol}" title="${label}" aria-label="${label}" data-action="${name}" data-id="${id}">${icon(symbol)}</button>`
}
function escapeText(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
let trips = [],
  selected = sessionStorage.getItem('selectedTrip'),
  vehicles,
  destinations,
  timer
const current = () => trips.find((b) => b.id === selected)
const used = (b) => b.cargo.reduce((sum, r) => sum + r.size, 0)
const vehicle = (trip) => vehicles.find((v) => v.id === trip.vehicleId)
const free = (trip) => vehicle(trip).capacity - used(trip)

async function api(url, method = 'GET', body) {
  const response = await fetch('/api/' + url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (response.status === 204) return
  const result = await response.json()
  if (!response.ok) throw new Error(result.error)
  return result
}
async function load() {
  try {
    const data = await api('trips')
    trips = data.trips
    vehicles = data.vehicles
    destinations = data.destinations
    if (!current()) selected = trips[0]?.id
    $('#error').textContent = ''
    render()
  } catch {
    $('#error').innerHTML =
      'Не удалось загрузить данные. <button data-action="retry">Повторить</button>'
  }
}

function clock() {
  const now = new Date()
  $('time').textContent =
    now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) +
    '  /  ' +
    now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
}
clock()
setInterval(clock, 10000)

function list() {
  const query = $('#query').value.trim().toLowerCase()
  $('#count').textContent = trips.length
  $('#list').innerHTML =
    trips
      .filter((t) => (t.destination + ' ' + t.id).toLowerCase().includes(query))
      .map((t) => {
        const car = vehicle(t)
        return `<button class="item" data-action="select" data-id="${t.id}" aria-pressed="${selected === t.id}">
 <span class="code">${t.id}</span><span class="city">${t.destination}</span>
 <span class="model">${car.name}</span><span class="ratio">${used(t)} / ${car.capacity}</span>
 <span class="meter"><i style="width:${(100 * used(t)) / car.capacity}%"></i></span></button>`
      })
      .join('') || '<p>' + (trips.length ? 'Ничего не найдено' : 'Список пуст') + '</p>'
}

// Каждая ячейка связана с грузом из таблицы.
function truck(trip, capacity) {
  const slots = trip.cargo.flatMap((r) => Array(r.size).fill(r))
  const cols = capacity === 32 ? 16 : 8
  const rows = capacity / cols
  const w = 608 / cols,
    h = 108 / rows
  const cells = Array.from({ length: capacity }, (_, i) => {
    const parcel = slots[i]
    const x = 22 + (i % cols) * w,
      y = 22 + Math.floor(i / cols) * h
    return `<g ${parcel ? 'data-cargo="' + parcel.id + '"' : ''} class="slot ${parcel ? 'occupied' : ''}">
 <title>${parcel ? parcel.id + ' · ' + escapeText(parcel.name) : 'Свободно'}</title>
 <rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="${h - 4}" rx="2"/>
 <text x="${x + w / 2}" y="${y + h / 2 + 5}" text-anchor="middle">${String(i + 1).padStart(2, '0')}</text></g>`
  }).join('')
  const wheels =
    capacity === 32 ? [78, 130, 182, 570, 733] : capacity === 16 ? [95, 147, 733] : [113, 733]
  return `<svg class="vehicle" viewBox="0 0 820 200" role="img" aria-label="Занято ${slots.length} из ${capacity} ячеек">
 <path d="M0 192H820" stroke="#a9a99f"/>
 <g stroke="#232521" stroke-width="3" stroke-linejoin="round" fill="#232521">
 <path d="M20 136H781V165H23Z"/>
 <path fill="#f3f2eb" d="M14 14H638V138H14Z"/>
 <path fill="#ffda32" d="M647 139V23Q648 16 656 16H698Q722 17 734 38L750 58L773 105L786 110V155H763Q755 135 733 135Q711 135 702 155H647Z"/>
 <path d="M693 56H744L765 102H693Z"/><path fill="#555a54" d="M701 60h14l20 38h-14Z" stroke="none"/>
 <path fill="none" stroke-width="2" d="M648 46H738M685 47V146M690 112h14M751 105v20M656 62h19m-19 6h19m-19 6h19M773 94h8V76h-5"/>
 <path fill="#fffdf3" d="M770 131h16v9h-16zM205 145h76v26h-76zM293 145h120v24H293zM312 145v24m82-24v24"/>
 <path d="M765 149h28v15h-28zM10 144h18v14H10z"/>
 ${wheels.map((x) => `<g transform="translate(${x} 168)"><circle r="23"/><circle fill="#faf9f2" r="13"/><circle r="6"/></g>`).join('')}
 </g>${cells}</svg>`
}

function render() {
  if (selected) sessionStorage.setItem('selectedTrip', selected)
  list()
  const trip = current()
  if (!trip) {
    $('#detail').innerHTML = '<p>Добавьте рейс, чтобы распределять грузы.</p>'
    return
  }
  const car = vehicle(trip)
  $('#detail').innerHTML = `
 <div class="summary row"><div><div class="eyebrow">Рейс <b>${trip.id}</b></div><h2>${trip.destination}</h2></div>
 <div class="actions">${action('editTrip', 'Изменить рейс', 'edit')}${action('deleteTrip', 'Удалить рейс', 'trash')}</div></div>
 <div class="vehicle-info">${icon('truck')} <strong>${car.name}</strong> <span>${car.type} · ${car.id}</span></div>
 <section class="loading">
 <div class="row"><h3>Загрузка кузова</h3><span class="percent">${Math.round((used(trip) / car.capacity) * 100)}%</span></div>
 ${truck(trip, car.capacity)}
 <div class="legend"><span>Занято <b>${used(trip)} из ${car.capacity}</b></span><span>Свободно <b>${free(trip)}</b></span></div>
 </section>
 <div class="requests row"><h2>Грузы <small>${trip.cargo.length}</small></h2>
 <button class="primary" data-action="add">${icon('plus')}Добавить груз</button></div>
 ${
   trip.cargo.length
     ? `<table><thead><tr><th>ID</th><th>Наименование</th><th>Ячеек</th><th>Действия</th></tr></thead>
 <tbody>${trip.cargo
   .map(
     (r) => `<tr data-cargo="${r.id}">
 <td>${r.id}</td><td>${escapeText(r.name)}</td><td>${r.size}</td>
 <td>${action('edit', 'Изменить груз', 'edit', r.id)}${action('move', 'Перенести груз', 'move', r.id)}${action('delete', 'Удалить груз', 'trash', r.id)}</td></tr>`,
   )
   .join('')}</tbody></table>`
     : '<p>В рейсе пока нет грузов.</p>'
 }`
}

function highlight(id) {
  document
    .querySelectorAll('[data-cargo]')
    .forEach((el) => el.classList.toggle('highlight', el.dataset.cargo === id))
}
$('#detail').onpointerover = (e) => highlight(e.target.closest('[data-cargo]')?.dataset.cargo)
$('#detail').onpointerleave = () => highlight()
$('#detail').onfocusin = (e) => highlight(e.target.closest('[data-cargo]')?.dataset.cargo)
$('#detail').onfocusout = () => highlight()

function openForm(mode, id) {
  const trip = current()
  const parcel = trip?.cargo.find((r) => r.id === id)
  const isTrip = mode.endsWith('Trip')
  const deleting = mode.startsWith('delete')
  const moving = mode === 'move'
  const item = isTrip ? (mode === 'addTrip' ? null : trip) : parcel
  const titles = {
    addTrip: 'Добавить рейс',
    editTrip: 'Изменить рейс',
    deleteTrip: 'Удалить рейс?',
    add: 'Добавить груз',
    edit: 'Изменить груз',
    move: 'Перенести груз',
    delete: 'Удалить груз?',
  }
  $('#title').textContent = titles[mode]
  $('#warning').textContent = ''
  let fields = item ? '<small>ID ' + item.id + '</small>' : ''
  if (deleting) {
    fields +=
      `<p>${escapeText(isTrip ? trip.destination : parcel.name)}</p>` +
      (isTrip
        ? 'Вместе с рейсом будут удалены все его грузы (' + trip.cargo.length + ').'
        : 'Освободится ячеек — ' + parcel.size + '.')
  } else if (isTrip) {
    fields += `<label>Пункт назначения<select name="destination" required><option value="">Выберите город</option>
      ${destinations.map((city) => `<option ${item?.destination === city ? 'selected' : ''}>${city}</option>`).join('')}</select></label>
      <label>Автомобиль<select name="vehicleId" required><option value="">Выберите автомобиль</option>
      ${vehicles.map((v) => `<option value="${v.id}" ${item?.vehicleId === v.id ? 'selected' : ''}>${v.id} · ${v.name} · ${v.type} · ${v.capacity} яч.</option>`).join('')}</select></label>`
  } else if (moving) {
    fields += `<p>${escapeText(parcel.name)} · ${parcel.size} яч. · ${trip.destination}</p>
      <label>Новый рейс<select name="tripId" required><option value="">Выберите рейс</option>
      ${trips
        .filter((b) => b !== trip)
        .map(
          (b) =>
            `<option value="${b.id}">${b.id} · ${b.destination} · свободно ${free(b)} яч.</option>`,
        )
        .join('')}</select></label>
      <small>${trips.length === 1 ? 'Добавьте ещё один рейс.' : 'Пункты назначения должны совпадать.'}</small>`
  } else {
    fields += `<p>${trip.destination} · ${trip.id}</p>
      <label>Наименование груза<input name="name" required value="${escapeText(parcel?.name || '')}"></label>
      <label>Размер в ячейках<input name="size" type="number" min="1" step="1" required value="${parcel?.size || 1}"></label>
      <small>Доступно для этого груза — ${free(trip) + (parcel?.size || 0)} яч.</small>`
  }
  $('#fields').innerHTML = fields
  const save = $('#save')
  save.disabled = moving && trips.length === 1
  save.textContent = deleting ? 'Удалить' : moving ? 'Перенести' : item ? 'Сохранить' : 'Добавить'
  save.classList.toggle('danger', deleting)
  $('form').onsubmit = async (event) => {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.target))
    if (moving) Object.assign(data, { name: parcel.name, size: parcel.size })
    else if (!isTrip) {
      data.tripId = trip.id
      data.size = Number(data.size)
    }
    if (save.disabled) return
    save.disabled = true
    try {
      const result = await api(
        (isTrip ? 'trips' : 'cargo') + (item ? '/' + item.id : ''),
        deleting ? 'DELETE' : item ? 'PUT' : 'POST',
        deleting ? undefined : data,
      )
      if (!deleting) {
        selected = isTrip ? result.id : result.tripId
      }
      $('#query').value = ''
      dialog.close()
      await load()
      $('#toast').textContent = deleting
        ? 'Запись удалена'
        : moving
          ? 'Груз перенесён'
          : 'Изменения сохранены'
      clearTimeout(timer)
      timer = setTimeout(() => ($('#toast').textContent = ''), 2500)
    } catch (e) {
      $('#warning').textContent =
        e instanceof TypeError ? 'Нет связи с сервером. Повторите попытку.' : e.message
    } finally {
      save.disabled = false
    }
  }
  dialog.showModal()
  dialog.querySelector('input,select')?.focus()
}
$('#query').oninput = list
document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]')
  if (!button) return
  const { action: mode, id } = button.dataset
  if (mode === 'retry') return load()
  if (mode === 'close') return dialog.close()
  if (mode === 'select') selected = id
  else return openForm(mode, id)
  render()
})
load()
