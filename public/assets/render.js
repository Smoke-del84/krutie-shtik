export const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 0,
});

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => entities[character]);
}

export function productCard(template, id, product, category) {
  const fields = {
    id,
    image: product.image,
    name: product.name,
    category: category.name,
    stockClasses: product.stockClasses,
    status: product.status,
    description: product.description,
    price: rubles.format(product.price),
    buttonText: product.available ? 'В корзину' : 'Нет',
  };

  const markup = template.replace(/\{\{(\w+)\}\}/g, (_, key) => escapeHtml(fields[key]));
  return markup.replace('data-stock-button=""', product.available ? '' : 'disabled');
}
