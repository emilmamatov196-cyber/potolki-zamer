// Настройки. Цены в рублях; null — цена ещё не задана.
// Пока все цены null, стоимость в приложении и в заявке не показывается.
window.CONFIG = {
  title: 'Замер потолка',
  works: [
    { key: 'area',      label: 'Полотно',            unit: 'м²', price: null, auto: true },
    { key: 'perimeter', label: 'Профиль по периметру', unit: 'м', price: null, auto: true },
    { key: 'corners',   label: 'Углы',               unit: 'шт', price: null, auto: true },
    { key: 'spots',     label: 'Точечные светильники', unit: 'шт', price: null },
    { key: 'lamps',     label: 'Люстры',             unit: 'шт', price: null },
    { key: 'pipes',     label: 'Обвод трубы',        unit: 'шт', price: null },
    { key: 'vents',     label: 'Вытяжки',            unit: 'шт', price: null },
    { key: 'cornice',   label: 'Карниз или ниша',    unit: 'м',  price: null },
  ],
};
