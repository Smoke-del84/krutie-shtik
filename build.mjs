import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { escapeHtml, productCard } from './public/assets/render.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const source = join(root, 'src');
const output = join(root, 'dist');
const staging = join(root, '.dist-build');
const content = JSON.parse(await readFile(join(source, 'content.json'), 'utf8'));
const template = name => readFile(join(source, 'templates', name + '.html'), 'utf8');
const [header, footer, cartButton, cartEmpty, cartFilled, cartRow, card, menuClose, catalogEmpty] =
  await Promise.all([
    template('header'),
    template('footer'),
    template('cart-button'),
    template('cart-empty'),
    template('cart-filled'),
    template('cart-row'),
    template('product-card'),
    template('menu-close'),
    template('catalog-empty'),
  ]);

function renderCards(ids, animate = false) {
  return ids.map((id, index) => {
    const product = content.products[id];
    const markup = productCard(card, id, product, content.categories[product.category]);
    return animate
      ? `<div class="animate-fade-up" style="animation-delay:${index * 40}ms">${markup}</div>`
      : markup;
  }).join('\n');
}

function document(page, body, active) {
  const navigation = header.replaceAll(/class="nav-pill(?: active)?" href="([^"]+)"/g,
    (_, href) => href === active
      ? `class="nav-pill active" href="${href}" aria-current="page"`
      : `class="nav-pill" href="${href}"`);
  return `<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(page.title)}</title>
  <meta name="description" content="${escapeHtml(page.description)}">
  <link rel="icon" href="/favicon.ico?v=2">
  <link rel="stylesheet" href="/assets/reference.css">
  <link rel="stylesheet" href="/assets/storefront.css">
  <script type="module" src="/assets/storefront.js"></script>
</head>
<body>
  <div class="flex min-h-screen flex-col">
    ${navigation}
    <main class="flex-1">${body}</main>
    ${footer}
  </div>
  ${cartButton}
  <dialog class="cart-dialog" aria-labelledby="cart-title" aria-describedby="cart-description"></dialog>
  <div class="store-notice" role="status" aria-live="polite"></div>
</body>
</html>
`;
}

async function writePage(path, page, body, active) {
  const destination = join(staging, path);
  await mkdir(destination, { recursive: true });
  await writeFile(join(destination, 'index.html'), document(page, body, active));
}

await rm(staging, { recursive: true, force: true });
await cp(join(root, 'public'), staging, { recursive: true });

const clientData = { ...content, templates: { cartEmpty, cartFilled, cartRow, card, menuClose, catalogEmpty } };
await writeFile(join(staging, 'assets', 'content.js'), 'export default ' + JSON.stringify(clientData) + ';\n');

await Promise.all([
  ...Object.entries(content.pages).map(async ([name, page]) => {
    const markup = (await template(name))
      .replace('{{homeCards}}', renderCards(content.featured))
      .replace('{{catalogCards}}', renderCards(Object.keys(content.products), true));
    if (name === 'missing') {
      await writeFile(join(staging, '404.html'), document(page, markup));
    } else {
      const path = name === 'home' ? '' : name;
      await writePage(path, page, markup, '/' + path);
    }
  }),
  ...Object.entries(content.products).map(async ([id, item]) => {
    const body = (await template('products/' + id)).replace('{{relatedCards}}', renderCards(item.related));
    await writePage('product/' + id, {
      title: item.name + ' — Krutie Shtuki',
      description: item.description,
    }, body, '/catalog');
  }),
]);

await rm(output, { recursive: true, force: true });
await rename(staging, output);
console.log('Сайт собран в dist/');
