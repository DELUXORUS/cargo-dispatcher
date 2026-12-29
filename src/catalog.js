const capacities = { фургон: 8, грузовик: 16, фура: 32 }
export const vehicles = [
  ['V-01', 'ГАЗель Next', 'фургон'],
  ['V-02', 'Ford Transit', 'фургон'],
  ['V-03', 'КАМАЗ 4308', 'грузовик'],
  ['V-04', 'Isuzu Forward', 'грузовик'],
  ['V-05', 'Volvo FH', 'фура'],
  ['V-06', 'Scania R450', 'фура'],
].map(([id, name, type]) => ({ id, name, type, capacity: capacities[type] }))
export const destinations = [
  'Воронеж',
  'Екатеринбург',
  'Казань',
  'Москва',
  'Нижний Новгород',
  'Самара',
  'Санкт-Петербург',
  'Тверь',
  'Уфа',
  'Ярославль',
]
