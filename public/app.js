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
  selected,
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

function list() {
  const query = $('#query').value.trim().toLowerCase()
  $('#count').textContent = trips.length
  $('#list').innerHTML =
    trips
      .filter((b) => (b.destination + ' ' + b.id).toLowerCase().includes(query))
      .map(
        (b) =>
          `<button class="item" data-action="select" data-id="${b.id}" aria-pressed="${selected === b.id}">
      <i>${icon('truck')}</i><span>${escapeText(b.destination)}<small>${b.id} · ${used(b)} из ${vehicle(b).capacity} яч.</small></span>
    </button>`,
      )
      .join('') || `<p>${trips.length ? 'Ничего не найдено' : 'Список пуст'}</p>`
}
function render() {
  list()
  const b = current()
  if (!b) {
    $('#detail').innerHTML = '<p>Добавьте рейс, чтобы распределять грузы.</p>'
    return
  }
  const load = used(b)
  const car = vehicle(b),
    limit = car.capacity
  $('#detail').innerHTML = `
    <div class="summary row"><i>${icon('truck')}</i><div><h2>${escapeText(b.destination)}</h2><small>${b.id} · ${car.name} · ${car.type} (${car.id})</small></div>
      ${action('editTrip', 'Изменить рейс', 'edit')}${action('deleteTrip', 'Удалить рейс', 'trash')}
    </div>
    <div class="workload">
      <div class="row"><strong>Загрузка автомобиля</strong><span>${load} из ${limit} яч.</span></div>
      <div class="bar" aria-hidden="true">${Array.from({ length: limit }, (_, i) => (i < load ? '<b></b>' : '<i></i>')).join('')}</div>
      <small>${load === limit ? 'Автомобиль заполнен' : 'Свободно ' + (limit - load) + ' яч.'}</small>
    </div>
    <div class="requests row"><h2>Грузы <small>${b.cargo.length}</small></h2>
    <button class="primary" data-action="add">${icon('plus')}Добавить груз</button></div>
    ${
      b.cargo.length
        ? `<table><thead><tr><th>ID</th><th>Наименование</th><th>Размер</th><th>Действия</th></tr></thead>
    <tbody>${b.cargo
      .map(
        (r) => `<tr>
      <td>${r.id}</td><td><div class="address">${icon('box')}${escapeText(r.name)}</div></td>
      <td><span class="level l${r.size >= 5 ? 5 : r.size}">${r.size} яч.</span></td>
      <td>${action('edit', 'Изменить груз', 'edit', r.id)}${action('move', 'Перенести груз', 'move', r.id)}${action('delete', 'Удалить груз', 'trash', r.id)}</td>
    </tr>`,
      )
      .join('')}</tbody></table>`
        : '<p>В рейсе пока нет грузов.</p>'
    }`
}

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
