const STORAGE_KEY = 'best-price-items-v1';
const ITEM_COUNT = 4;
const DEFAULT_UNIT = 'fl-oz';

// base is the size of one unit in the dimension's base unit (mL, g, or items).
const UNITS = {
  'fl-oz': { label: 'fl oz', dimension: 'volume', system: 'us', base: 29.5735295625 },
  cup: { label: 'cup', dimension: 'volume', system: 'us', base: 236.5882365 },
  pint: { label: 'pint', dimension: 'volume', system: 'us', base: 473.176473 },
  quart: { label: 'quart', dimension: 'volume', system: 'us', base: 946.352946 },
  gallon: { label: 'gal', dimension: 'volume', system: 'us', base: 3785.411784 },
  ml: { label: 'mL', dimension: 'volume', system: 'metric', base: 1 },
  l: { label: 'L', dimension: 'volume', system: 'metric', base: 1000 },
  oz: { label: 'oz', dimension: 'weight', system: 'us', base: 28.349523125 },
  lb: { label: 'lb', dimension: 'weight', system: 'us', base: 453.59237 },
  g: { label: 'g', dimension: 'weight', system: 'metric', base: 1 },
  kg: { label: 'kg', dimension: 'weight', system: 'metric', base: 1000 },
  each: { label: 'each', dimension: 'count', system: 'any', base: 1 }
};

const DIMENSIONS = {
  volume: { label: 'Volume', display: { us: 'fl-oz', metric: 'l' } },
  weight: { label: 'Weight', display: { us: 'oz', metric: 'kg' } },
  count: { label: 'Count', display: { us: 'each', metric: 'each' } }
};

const rowsContainer = document.querySelector('#rows');
const template = document.querySelector('#item-row-template');
const clearButton = document.querySelector('#clear-all');
const mixedNote = document.querySelector('#mixed-note');
const refreshIndicator = document.querySelector('#refresh-indicator');
const refreshMessage = refreshIndicator.querySelector('.refresh-message');

const savedItems = readSavedItems();

for (let index = 0; index < ITEM_COUNT; index += 1) {
  const fragment = template.content.cloneNode(true);
  const row = fragment.querySelector('.item-row');
  const price = fragment.querySelector('.price');
  const quantity = fragment.querySelector('.quantity');
  const unit = fragment.querySelector('.unit');

  row.dataset.index = String(index);
  fragment.querySelector('.item-number').textContent = `Item ${index + 1}`;
  price.setAttribute('aria-label', `Item ${index + 1} price`);
  quantity.setAttribute('aria-label', `Item ${index + 1} quantity`);
  unit.setAttribute('aria-label', `Item ${index + 1} unit`);
  addUnitOptions(unit);
  price.value = savedItems[index]?.price ?? '';
  quantity.value = savedItems[index]?.quantity ?? '';
  unit.value = UNITS[savedItems[index]?.unit] ? savedItems[index].unit : DEFAULT_UNIT;
  rowsContainer.append(fragment);
}

function addUnitOptions(select) {
  Object.entries(DIMENSIONS).forEach(([dimension, { label }]) => {
    const group = document.createElement('optgroup');
    group.label = label;
    Object.entries(UNITS).forEach(([id, unit]) => {
      if (unit.dimension !== dimension) return;
      const option = document.createElement('option');
      option.value = id;
      option.textContent = unit.label;
      group.append(option);
    });
    select.append(group);
  });
}

function calculate() {
  const items = [...document.querySelectorAll('.item-row')].map((row) => {
    const priceInput = row.querySelector('.price');
    const quantityInput = row.querySelector('.quantity');
    const unitSelect = row.querySelector('.unit');
    const unit = UNITS[unitSelect.value] ?? UNITS[DEFAULT_UNIT];
    const price = Number.parseFloat(priceInput.value);
    const quantity = Number.parseFloat(quantityInput.value);
    // Price per base unit, so rows entered in different units stay comparable.
    const perBase = Number.isFinite(price) && Number.isFinite(quantity) && quantity > 0
      ? price / (quantity * unit.base)
      : null;

    row.classList.remove('best');
    return {
      row,
      unit,
      perBase,
      price: priceInput.value,
      quantity: quantityInput.value,
      unitId: unitSelect.value
    };
  });

  let dimensionsInUse = 0;

  Object.entries(DIMENSIONS).forEach(([dimension, config]) => {
    const group = items.filter((item) => item.perBase !== null && item.unit.dimension === dimension);
    if (group.length === 0) return;
    dimensionsInUse += 1;

    // Show every row in one unit so the numbers can be read side by side.
    const metric = group.filter((item) => item.unit.system === 'metric').length;
    const display = UNITS[config.display[metric > group.length - metric ? 'metric' : 'us']];

    group.forEach((item) => {
      item.row.querySelector('.result-value').textContent = formatPrice(item.perBase * display.base);
      item.row.querySelector('.result-unit').textContent = `per ${display.label}`;
    });

    if (group.length < 2) return;
    const lowest = Math.min(...group.map((item) => item.perBase));
    group.forEach((item) => {
      if (item.perBase - lowest <= Math.max(lowest, 1) * 1e-9) item.row.classList.add('best');
    });
  });

  items.forEach((item) => {
    if (item.perBase !== null) return;
    item.row.querySelector('.result-value').textContent = '—';
    item.row.querySelector('.result-unit').textContent = '';
  });

  mixedNote.hidden = dimensionsInUse < 2;

  localStorage.setItem(STORAGE_KEY, JSON.stringify(
    items.map(({ price, quantity, unitId }) => ({ price, quantity, unit: unitId }))
  ));
}

function formatPrice(value) {
  const digits = value < 0.01 ? 4 : value < 1 ? 3 : 2;
  return `$${value.toFixed(digits)}`;
}

// Changing one unit carries over to rows you have not filled in yet.
function syncEmptyRows(changed) {
  const source = changed.closest('.item-row');
  document.querySelectorAll('.item-row').forEach((row) => {
    if (row === source) return;
    const hasPrice = row.querySelector('.price').value.trim() !== '';
    const hasQuantity = row.querySelector('.quantity').value.trim() !== '';
    if (!hasPrice && !hasQuantity) row.querySelector('.unit').value = changed.value;
  });
}

function readSavedItems() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

rowsContainer.addEventListener('input', (event) => {
  const unitSelect = event.target.closest('.unit');
  if (unitSelect) syncEmptyRows(unitSelect);
  calculate();
});

clearButton.addEventListener('click', () => {
  document.querySelectorAll('input').forEach((input) => { input.value = ''; });
  calculate();
  clearButton.blur();
});

calculate();

enablePullToRefresh();

function enablePullToRefresh() {
  const threshold = 72;
  const maximumPull = 120;
  let startX = 0;
  let startY = 0;
  let pulling = false;
  let ready = false;

  window.addEventListener('touchstart', (event) => {
    if (
      window.scrollY > 2
      || event.touches.length !== 1
      || event.target.closest('input, button, a, select')
    ) {
      pulling = false;
      return;
    }

    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    pulling = true;
    ready = false;
  }, { passive: true });

  window.addEventListener('touchmove', (event) => {
    if (!pulling) return;

    const distance = event.touches[0].clientY - startY;
    const sideways = Math.abs(event.touches[0].clientX - startX);

    if (distance <= 0 || sideways > Math.max(28, distance * 0.8)) {
      resetIndicator();
      pulling = false;
      return;
    }

    event.preventDefault();
    const pull = Math.min(maximumPull, distance * 0.55);
    ready = pull >= threshold;
    refreshIndicator.classList.add('visible');
    refreshIndicator.classList.toggle('ready', ready);
    refreshIndicator.style.transform = `translate(-50%, ${pull - 64}px)`;
    refreshMessage.textContent = ready ? 'Release to refresh' : 'Pull to refresh';
  }, { passive: false });

  const finishPull = () => {
    if (!pulling) return;
    pulling = false;

    if (ready) {
      refreshIndicator.classList.remove('ready');
      refreshIndicator.classList.add('refreshing');
      refreshIndicator.style.transform = 'translate(-50%, 8px)';
      refreshMessage.textContent = 'Refreshing…';
      window.setTimeout(() => window.location.reload(), 180);
      return;
    }

    resetIndicator();
  };

  window.addEventListener('touchend', finishPull);
  window.addEventListener('touchcancel', finishPull);

  function resetIndicator() {
    ready = false;
    refreshIndicator.classList.remove('visible', 'ready', 'refreshing');
    refreshIndicator.style.transform = 'translate(-50%, -76px)';
    refreshMessage.textContent = 'Pull to refresh';
  }
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
}
