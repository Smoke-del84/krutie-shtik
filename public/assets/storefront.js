import content from './content.js';
import { productCard, rubles } from './render.js';

const { products, categories, categoryClasses, templates } = content;
const storageKeys = { cart: 'krutie-shtuki:cart', favorites: 'krutie-shtuki:favorites' };
const quantityLimit = 20;
const find = (selector, root = document) => root.querySelector(selector);
const findAll = (selector, root = document) => [...root.querySelectorAll(selector)];

function readList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function saveList(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Browsers with storage disabled can still use the store for the current page.
  }
}

function readFavorites() {
  return new Set(readList(storageKeys.favorites).filter(id => Object.hasOwn(products, id)));
}

function readCart() {
  const lines = readList(storageKeys.cart)
    .filter(line => line && Object.hasOwn(products, line.id) && Number.isFinite(line.qty))
    .map(({ id, qty }) => [id, Math.max(1, Math.min(quantityLimit, Math.floor(qty)))]);
  return new Map(lines);
}

let favorites = readFavorites();
let cart = readCart();
let productQuantity = 1;
let noticeTimer;
let cartTrigger;
const notice = find('.store-notice');
const dialog = find('.cart-dialog');
const cartBadge = find('[data-cart-badge]');
const cartButton = cartBadge.parentElement;
const favoritesGrid = find('[data-favorites-grid]');
const catalogGrid = find('[data-catalog-grid]');
const productDetails = find('[data-product-details]');

function notify(title, details) {
  clearTimeout(noticeTimer);
  const heading = document.createElement('strong');
  heading.textContent = title;
  notice.replaceChildren(heading);
  if (details) {
    const text = document.createElement('p');
    text.textContent = details;
    notice.append(text);
  }
  noticeTimer = setTimeout(() => notice.replaceChildren(), 4800);
}

function cards(ids, animate = false) {
  return ids.map((id, index) => {
    const item = products[id];
    const markup = productCard(templates.card, id, item, categories[item.category]);
    return animate
      ? `<div class="animate-fade-up" style="animation-delay:${Math.min(index, 8) * 40}ms">${markup}</div>`
      : markup;
  }).join('');
}

function syncFavoriteButtons() {
  for (const button of findAll('[data-favorite]')) {
    const selected = favorites.has(button.dataset.favorite);
    button.setAttribute('aria-pressed', String(selected));
    button.setAttribute('aria-label', selected ? 'Убрать из избранного' : 'Добавить в избранное');
  }
  const count = find('[data-favorites-count]');
  if (count) count.textContent = favorites.size;
}

function syncFavorites() {
  if (favoritesGrid) {
    favoritesGrid.innerHTML = cards(Object.keys(products).filter(id => favorites.has(id)));
    favoritesGrid.hidden = favorites.size === 0;
    find('[data-favorites-empty]').hidden = favorites.size > 0;
  }
  syncFavoriteButtons();
}

const sortOptions = ['popular', 'price-asc', 'price-desc'];

function catalogFilters() {
  const url = new URL(location.href);
  const category = url.searchParams.get('category');
  const sort = url.searchParams.get('sort');
  return {
    category: Object.hasOwn(categories, category) ? category : '',
    sort: sortOptions.includes(sort) ? sort : 'popular',
    q: url.searchParams.get('q') || '',
  };
}

function catalogURL({ category, sort, q }) {
  const params = new URLSearchParams();
  if (sort) params.set('sort', sort);
  if (category) params.set('category', category);
  if (q.trim()) params.set('q', q.trim());
  return params.size ? '/catalog?' + params : '/catalog';
}

function renderCatalog(filters, syncSearch = true) {
  const category = categories[filters.category];
  const normalized = text => text.toLocaleLowerCase('ru').replaceAll('ё', 'е');
  const query = normalized(filters.q.trim());
  const matches = Object.keys(products).filter(id => {
    const product = products[id];
    if (filters.category && product.category !== filters.category) return false;
    return normalized([product.name, product.description, categories[product.category].name].join(' ')).includes(query);
  });

  if (filters.sort === 'price-asc') matches.sort((a, b) => products[a].price - products[b].price);
  if (filters.sort === 'price-desc') matches.sort((a, b) => products[b].price - products[a].price);

  find('[data-category-heading]').textContent = category.heading;
  find('[data-category-description]').textContent = category.description;
  find('[data-results-count]').textContent = 'Найдено товаров: ' + matches.length;
  if (syncSearch) find('[data-search]').value = filters.q;
  find('[data-sort]').value = filters.sort;
  for (const link of findAll('[data-category]')) {
    const active = String(link.dataset.category === filters.category);
    link.className = categoryClasses[active];
    link.setAttribute('aria-pressed', active);
    link.href = catalogURL({ ...filters, category: link.dataset.category });
  }

  catalogGrid.innerHTML = cards(matches, !query);
  catalogGrid.hidden = matches.length === 0;
  find('[data-catalog-empty]').hidden = matches.length > 0;
  syncFavoriteButtons();
}

if (catalogGrid) {
  const empty = document.createElement('div');
  empty.dataset.catalogEmpty = '';
  empty.innerHTML = templates.catalogEmpty;
  catalogGrid.after(empty);

  const search = find('[data-search]');
  const sort = find('[data-sort]');
  const update = (push, syncSearch) => {
    const filters = { ...catalogFilters(), q: search.value, sort: sort.value };
    history[push ? 'pushState' : 'replaceState'](null, '', catalogURL(filters));
    renderCatalog(filters, syncSearch);
  };
  search.addEventListener('input', () => update(false, false));
  sort.addEventListener('change', () => update(true, true));
  window.addEventListener('popstate', () => renderCatalog(catalogFilters()));
  renderCatalog(catalogFilters());
}

function syncCartBadge() {
  const count = [...cart.values()].reduce((total, quantity) => total + quantity, 0);
  cartButton.setAttribute('aria-label', 'Открыть корзину, товаров: ' + count);
  cartBadge.textContent = count;
  cartBadge.hidden = count === 0;
  return count;
}

function renderCart() {
  const focused = dialog.contains(document.activeElement) ? document.activeElement : null;
  const activeRow = focused?.closest('[data-cart-row]')?.dataset.cartRow;
  const activeStep = focused?.dataset.cartStep;
  const listTop = find('[data-cart-items]', dialog)?.scrollTop || 0;
  const count = syncCartBadge();
  dialog.innerHTML = count ? templates.cartFilled : templates.cartEmpty;
  if (!count) {
    if (focused) find('[data-close-cart]', dialog).focus();
    return;
  }

  const list = find('[data-cart-items]', dialog);
  const rowTemplate = document.createElement('template');
  rowTemplate.innerHTML = templates.cartRow;
  let total = 0;
  for (const [id, quantity] of cart) {
    const product = products[id];
    const row = rowTemplate.content.firstElementChild.cloneNode(true);
    row.dataset.cartRow = id;
    find('a', row).href = '/product/' + id;
    const picture = find('[data-row-image]', row);
    picture.src = product.image;
    picture.alt = product.name;
    find('[data-row-name]', row).textContent = product.name;
    find('[data-remove-row]', row).setAttribute('aria-label', 'Удалить ' + product.name);
    find('[data-row-quantity]', row).textContent = quantity;
    const lineTotal = quantity * product.price;
    find('[data-row-total]', row).textContent = rubles.format(lineTotal);
    total += lineTotal;
    list.append(row);
  }
  find('[data-cart-count]', dialog).textContent = 'Товаров в корзине: ' + count;
  find('[data-cart-total]', dialog).textContent = rubles.format(total);
  if (total >= 5000) find('[data-cart-delivery]', dialog).textContent = 'Бесплатно';
  list.scrollTop = listTop;

  if (focused) {
    const row = findAll('[data-cart-row]', list).find(item => item.dataset.cartRow === activeRow);
    const control = row && activeStep ? find(`[data-cart-step="${activeStep}"]`, row) : null;
    (control || find('[data-close-cart]', dialog)).focus({ preventScroll: true });
  }
}

function saveCart() {
  saveList(storageKeys.cart, Array.from(cart, ([id, qty]) => ({ id, qty })));
  if (dialog.open) renderCart();
  else syncCartBadge();
}

function openCart(trigger) {
  cartTrigger = trigger;
  renderCart();
  dialog.showModal();
  find('[data-close-cart]', dialog).focus();
}

dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
dialog.addEventListener('close', () => {
  cartTrigger?.focus();
});

function setProductQuantity(change) {
  productQuantity = Math.min(quantityLimit, Math.max(1, productQuantity + change));
  find('[data-product-quantity]', productDetails).textContent = productQuantity;
  find('[data-product-step="-1"]', productDetails).disabled = productQuantity === 1;
  find('[data-product-step="1"]', productDetails).disabled = productQuantity === quantityLimit;
  const price = products[productDetails.dataset.productDetails].price;
  find('[data-product-price]', productDetails).textContent = 'В корзину · ' + rubles.format(price * productQuantity);
}

const menuToggle = find('[data-menu-toggle]');
const mobileMenu = find('#mobile-navigation');
const menuIcon = menuToggle.innerHTML;

function toggleMenu(open) {
  mobileMenu.hidden = !open;
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  menuToggle.innerHTML = open ? templates.menuClose : menuIcon;
}

function toggleFaq(button) {
  const expand = button.getAttribute('aria-expanded') === 'false';
  for (const item of findAll('[data-faq-button]')) {
    const open = item === button && expand;
    item.setAttribute('aria-expanded', String(open));
    item.dataset.state = open ? 'open' : 'closed';
    const region = document.getElementById(item.getAttribute('aria-controls'));
    region.dataset.state = item.dataset.state;
    region.hidden = !open;
  }
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !mobileMenu.hidden && !dialog.open) {
    toggleMenu(false);
    menuToggle.focus();
  }
});

document.addEventListener('click', event => {
  const control = event.target.closest('button, a');
  if (!control) return;
  const { dataset } = control;

  if ('menuToggle' in dataset) toggleMenu(mobileMenu.hidden);
  if ('faqButton' in dataset) toggleFaq(control);
  if ('openCart' in dataset) openCart(control);
  if ('closeCart' in dataset) dialog.close();
  if ('productStep' in dataset) setProductQuantity(Number(dataset.productStep));

  if ('category' in dataset && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    history.pushState(null, '', control.href);
    renderCatalog(catalogFilters());
  }

  if (dataset.favorite) {
    const id = dataset.favorite;
    const removing = favorites.has(id);
    if (removing) favorites.delete(id);
    else favorites.add(id);
    saveList(storageKeys.favorites, [...favorites]);
    syncFavorites();
    if (favoritesGrid) {
      (find('[data-favorite]', favoritesGrid) || find('[data-favorites-empty] a')).focus();
    }
    notify(removing ? 'Убрано из избранного' : 'Добавлено в избранное ♡');
  }

  if (dataset.addCart && products[dataset.addCart].available) {
    const id = dataset.addCart;
    const added = 'productAdd' in dataset ? productQuantity : 1;
    cart.set(id, Math.min((cart.get(id) || 0) + added, quantityLimit));
    saveCart();
    notify('Добавлено в корзину', products[id].name);
  }

  if ('cartStep' in dataset || 'removeRow' in dataset) {
    const id = control.closest('[data-cart-row]').dataset.cartRow;
    const quantity = 'removeRow' in dataset ? 0 : cart.get(id) + Number(dataset.cartStep);
    if (quantity <= 0) cart.delete(id);
    else cart.set(id, Math.min(quantity, quantityLimit));
    saveCart();
  }

  if ('clearCart' in dataset || 'checkout' in dataset) {
    cart.clear();
    saveCart();
    if ('checkout' in dataset) {
      dialog.close();
      notify('Спасибо за демо-заказ! ✿', 'Это демонстрационный сайт — оплата не списывается и данные не собираются.');
    }
  }
});

window.addEventListener('storage', event => {
  if (!event.key || event.key === storageKeys.favorites) {
    favorites = readFavorites();
    syncFavorites();
  }
  if (!event.key || event.key === storageKeys.cart) {
    cart = readCart();
    if (dialog.open) renderCart();
    else syncCartBadge();
  }
});

window.addEventListener('pageshow', event => {
  if (event.persisted) {
    favorites = readFavorites();
    cart = readCart();
    syncFavorites();
    if (dialog.open) renderCart();
    else syncCartBadge();
  }
});

syncFavorites();
syncCartBadge();
