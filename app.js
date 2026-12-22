const STEPS = ['Заявка получена', 'Подбор товаров', 'Счёт и оплата', 'Подготовка отгрузки', 'Отгружено'];
const STATES = [
  { id: 'received', name: 'Заявка получена', step: 0, pay: 'Счёт не выставлен',
    title: 'Мы получили вашу заявку', text: 'Она ждёт обработки сотрудником.', next: 'Подберём товары поставщиков.', action: 'Ничего, ожидайте.' },
  { id: 'matching', name: 'Подбираем товары', step: 1, pay: 'Счёт не выставлен',
    title: 'Подбираем товары', text: 'Проверяем предложения, цены и сроки.', next: 'Подготовим счёт.', action: 'Ничего, ожидайте.' },
  { id: 'invoice', name: 'Счёт готов, 9 из 10', step: 2, pay: 'Оплата: не оплачено',
    title: 'Счёт на 9 позиций из 10 готов', text: 'Тройник DN160/110 45° ещё подбираем. В счёт он не входит.', next: 'После оплаты подготовим отгрузку.', action: 'Скачайте и оплатите счёт. Сроки отгрузки считаются после оплаты.' },
  { id: 'checking', name: 'Проверяем оплату', step: 2, pay: 'Оплата: проверяется',
    title: 'Проверяем вашу оплату', text: 'Ждём подтверждения поступления денег.', next: 'Подготовим 9 позиций к отгрузке.', action: 'Повторно платить не нужно.' },
  { id: 'preparing', name: 'Готовим отгрузку', step: 3, pay: 'Оплата: получена',
    title: 'Готовим 9 позиций к отгрузке', text: 'Оплата получена. Позиция 10 ещё в подборе и не оплачена.', next: 'Отгрузим товары в указанные сроки.', action: 'Ничего, ожидайте.' },
  { id: 'shipped', name: 'Отгружено 9 из 10', step: 4, pay: 'Оплата: получена',
    title: '9 позиций отгружены', text: 'Отгрузка не означает, что товар уже доставлен. Позиция 10 ещё в подборе.', next: 'Подберём позицию 10 и предложим отдельный счёт.', action: 'По отгруженным позициям ничего.' }
];
const $ = id => document.getElementById(id);
const money = kopecks => new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: kopecks % 100 ? 2 : 0 }).format(kopecks / 100);
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const block = (cls, ...children) => {
  const node = el('div', '', cls);
  node.append(...children);
  return node;
};

function renderItem(item, state) {
  const matched = item.status === 'matched';
  const priced = matched && state.step >= 2;
  const row = el('li', '', !matched && state.step ? 'pending' : '');
  let offer = 'Ещё не подбирали';
  if (state.step) offer = matched ? item.supplierName : 'Ожидает подбора';
  let price = 'Цена появится после подбора';
  if (matched && state.step === 1) price = 'Цена уточняется';
  row.append(
    block('', el('p', `${item.id}. Ваш запрос`, 'label'), el('p', item.clientName), el('p', `${item.quantity} ${item.unit}`, 'label')),
    block('', el('p', 'Наше предложение', 'label'), el('p', offer),
      el('small', priced ? `Артикул ${item.supplierSku}. Отгрузка: ${item.shippingEta}` : '')),
    block('sum', ...(priced
      ? [el('p', `${money(item.unitPriceKopecks)} за ${item.unit}`, 'label'), el('strong', money(item.lineTotalKopecks))]
      : [el('p', price, 'label')]))
  );
  return row;
}

function render(order) {
  const state = STATES.find(s => s.id === location.hash.slice(1)) || STATES[2];
  $('state').value = state.id;
  $('headline').textContent = state.title;
  for (const key of ['pay', 'text', 'next', 'action']) $(key).textContent = state[key];
  $('steps').replaceChildren(...STEPS.map((name, i) => {
    const done = i < state.step || state.id === 'shipped';
    const li = el('li', done ? `✓ ${name}` : name, done ? 'done' : i === state.step ? 'now' : '');
    if (i === state.step) li.setAttribute('aria-current', 'step');
    return li;
  }));
  const matched = order.items.filter(i => i.status === 'matched');
  const total = matched.reduce((sum, i) => sum + i.lineTotalKopecks, 0);
  $('money').hidden = state.step < 2;
  $('total').textContent = money(total);
  $('totalLabel').textContent = `Сумма счёта за ${matched.length} из ${order.items.length} позиций`;
  $('totalNote').textContent = state.step > 2
    ? 'Позиция 10 не входит в эту сумму. Для неё понадобится отдельный счёт.'
    : 'Это не окончательная стоимость всей заявки: после подбора позиции 10 общая сумма увеличится.';
  $('items').replaceChildren(...order.items.map(i => renderItem(i, state)));
}

async function init() {
  try {
    const response = await fetch('order.json');
    if (!response.ok) throw new Error(response.status);
    const order = await response.json();
    $('state').append(...STATES.map(s => new Option(s.name, s.id)));
    $('invoice').href = order.invoice.filename;
    const p = order.payer;
    for (const [label, value] of [['Организация', p.name], ['ИНН', p.inn], ['КПП', p.kpp], ['Адрес', p.address], ['Email', p.email]])
      $('payer').append(el('dt', label), el('dd', value));
    $('payer').after(el('small', p.note));
    $('state').addEventListener('change', e => { location.hash = e.target.value; });
    addEventListener('hashchange', () => render(order));
    render(order);
  } catch (error) {
    console.error(error);
    $('headline').textContent = 'Не удалось загрузить заявку';
    $('text').textContent = 'Обновите страницу.';
    $('money').hidden = true;
  }
}
init();
