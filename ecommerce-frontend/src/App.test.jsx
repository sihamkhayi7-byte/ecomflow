import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import api from './services/api';

const admin = { username: 'demo', roles: ['ROLE_ADMIN'], email: 'demo@example.org' };
const product = { id: 22, name: 'Carnet', price: 30, stockQuantity: 5, available: true };
const order = { id: 7, username: 'demo', status: 'PENDING', items: [], totalAmount: 30 };
const page = item => ({ content: [item], totalPages: 1, totalElements: 1 });
const responses = {
  '/admin/analytics/dashboard': {
    totalProducts: 1,
    recentOrders: [order],
    topSellingProducts: [{ productId: 22, productName: 'Carnet', unitsSold: 2, revenue: 60 }],
  },
  '/products': page(product),
  '/admin/notifications': [{ id: 9, title: 'Stock', read: false }, { id: 10, title: 'Ventes', read: false }],
  '/products/admin': page(product),
  '/products/22': product,
  '/orders/7': order,
  '/orders': page(order),
  '/orders/my-orders': [order],
  '/users/me': admin,
  '/settings': { storeName: 'Test' },
  '/categories': [{ id: 1, name: 'Papeterie' }],
  '/inventory/summary': {},
  '/admin/notifications/unread-count': { unreadCount: 1 },
};

function visit(path) {
  globalThis.history.replaceState(null, '', path);
  render(<App />);
}

function checkLabels(container, minimum) {
  const labels = Array.from(container.querySelectorAll('label'));
  expect(labels.length).toBeGreaterThanOrEqual(minimum);
  for (const label of labels) expect(label.control).not.toBeNull();
}

// jsdom does not implement the native modal top layer.
const dialogProto = HTMLDialogElement.prototype;
const dialogMethods = ['showModal', 'close'].map(name => [name, Object.getOwnPropertyDescriptor(dialogProto, name)]);

beforeEach(() => {
  Object.defineProperty(dialogProto, 'showModal', { configurable: true, value() { this.open = true; } });
  Object.defineProperty(dialogProto, 'close', { configurable: true, value() { this.open = false; } });
  localStorage.setItem('user', JSON.stringify(admin));
  localStorage.setItem('token', 'test-only');
  vi.spyOn(api, 'get').mockImplementation(async url => ({ data: responses[url.split('?')[0]] ?? [] }));
});

afterEach(() => {
  cleanup();
  for (const [name, descriptor] of dialogMethods) {
    if (descriptor) Object.defineProperty(dialogProto, name, descriptor);
    else Reflect.deleteProperty(dialogProto, name);
  }
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('Admin navigation', () => {
  it('exposes real links and opens an order through the search form', async () => {
    visit('/admin');
    const dashboard = within(screen.getByRole('main'));
    const card = await dashboard.findByRole('link', { name: /Total Produits/ }, { timeout: 10000 });
    expect(card).toHaveAttribute('href', '/admin/products');
    expect(dashboard.getByRole('link', { name: /Carnet/ })).toHaveAttribute('href', '/admin/products/22');
    expect(dashboard.getByRole('link', { name: '#7' })).toHaveAttribute('href', '/admin/orders/7');
    const search = screen.getByRole('searchbox');
    fireEvent.change(search, { target: { value: '#7' } });
    fireEvent.submit(search.form);
    await screen.findByRole('heading', { name: 'Gestion des commandes' }, { timeout: 10000 });
    const orders = await screen.findByRole('table', {}, { timeout: 10000 });
    const details = within(orders).getByRole('link', { name: /Détails commande #7/ });
    expect(globalThis.location.search).toBe('?search=7');
    fireEvent.click(details);
    expect(await screen.findByLabelText('Nouveau statut autorisé', {}, { timeout: 10000 })).toBeInTheDocument();
    checkLabels(document, 2);
  });

  it('keeps the actions separate from the product link and closes a modal without navigating', async () => {
    visit('/admin/products');
    const products = await screen.findByRole('table', {}, { timeout: 10000 });
    const link = within(products).getByRole('link', { name: /Voir les détails de Carnet/ });
    expect(link).toHaveAttribute('href', '/admin/products/22');
    fireEvent.click(within(products).getByRole('button', { name: 'Modifier' }));
    const dialog = screen.getByRole('dialog');
    checkLabels(dialog, 10);
    const input = within(dialog).getByLabelText('Nom du produit *');
    expect(input).toHaveValue('Carnet');
    fireEvent.click(input);
    expect(dialog).toBeInTheDocument();
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(within(products).getByRole('button', { name: 'Supprimer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fermer en dehors de la fenêtre' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(globalThis.location.pathname).toBe('/admin/products');
  });
});

describe('Account and settings forms', () => {
  it.each([
    ['/admin/settings', 'Nom de la boutique *', 'Test', 12],
    ['/admin/profile', 'Email *', admin.email, 7],
    ['/account', 'Email *', admin.email, 10],
  ])('associates labels with fields and preserves edits on %s', async (path, label, initial, count) => {
    visit(path);
    const field = await screen.findByLabelText(label);
    checkLabels(document, count);
    expect(field).toHaveValue(initial);
    fireEvent.change(field, { target: { value: 'edited@example.org' } });
    expect(field).toHaveValue('edited@example.org');
  });

  it('does not expose an empty form on failure and supports retry', async () => {
    api.get.mockImplementation(async url => {
      if (url === '/users/me') throw new Error('Offline');
      return { data: responses[url] ?? [] };
    });
    visit('/admin/profile');
    const retry = await screen.findByRole('button', { name: 'Réessayer' });
    expect(screen.queryByLabelText('Email *')).toBeNull();
    api.get.mockResolvedValue({ data: admin });
    fireEvent.click(retry);
    expect(await screen.findByLabelText('Email *')).toHaveValue(admin.email);
  });
});

it('refreshes available products and warns when a cart item cannot be refreshed', async () => {
  const items = [22, 23].map(productId => ({
    productId, quantity: 1, product: { ...product, id: productId, name: 'Ancien', price: 10 },
  }));
  localStorage.setItem('cart', JSON.stringify(items));
  api.get.mockImplementation(async url => {
    if (url === '/products/23') throw new Error('Unavailable');
    return { data: responses[url] ?? [] };
  });
  visit('/cart');
  expect(await screen.findByText(/Certains prix et stocks/)).toBeInTheDocument();
  expect(screen.getByText('Carnet')).toBeInTheDocument();
  expect(screen.getByText('Ancien')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('link', { name: /Passer la commande/ }));
  expect(await screen.findByLabelText('Nom complet *')).toBeInTheDocument();
  checkLabels(document, 6);
});

it('associates payment labels and descriptions and lets customers switch methods', async () => {
  localStorage.setItem('cart', JSON.stringify([{ productId: product.id, quantity: 1, product }]));
  visit('/checkout');
  const group = await screen.findByRole('radiogroup', { name: 'Mode de règlement' }, { timeout: 10000 });
  const options = within(group);
  const cashName = 'Paiement à la livraison (Cash on Delivery)';
  const transferName = 'Virement bancaire';
  const cash = options.getByRole('radio', { name: cashName });
  const transfer = options.getByRole('radio', { name: transferName });
  expect(cash).toHaveAccessibleDescription(/en espèces/);
  expect(transfer).toHaveAccessibleDescription(/vérification du virement/);
  expect(cash).toBeChecked();
  expect(transfer).not.toBeChecked();
  fireEvent.click(options.getByText(transferName));
  expect(transfer).toBeChecked();
  expect(cash).not.toBeChecked();
  fireEvent.click(options.getByText(cashName));
  expect(cash).toBeChecked();
  expect(transfer).not.toBeChecked();
});

it('opens products and categories through the storefront menus', async () => {
  visit('/');
  fireEvent.click(screen.getByRole('button', { name: 'Catégories' }));
  const category = await screen.findByRole('link', { name: 'Papeterie' });
  expect(category).toHaveAttribute('href', '/shop?categoryId=1');
  fireEvent.click(category);
  expect(await screen.findByLabelText('Prix minimum')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'demo' }));
  const accountMenu = within(document.querySelector('.admin-profile-menu'));
  fireEvent.click(accountMenu.getByRole('link', { name: 'Mes commandes' }));
  expect(await screen.findByText('Commande #7')).toBeInTheDocument();
});

it('links the admin profile and settings to the correct routes', async () => {
  visit('/admin');
  fireEvent.click(screen.getByRole('button', { name: /demo/ }));
  const menu = within(document.querySelector('.admin-profile-menu'));
  expect(menu.getByText('Mon profil')).toHaveAttribute('href', '/admin/profile');
  expect(menu.getByText('Paramètres')).toHaveAttribute('href', '/admin/settings');
  fireEvent.click(menu.getByText('Boutique client'));
  expect(await screen.findByRole('button', { name: 'Catégories' })).toBeInTheDocument();
});

it('gives separate names to both dates in a custom report', async () => {
  visit('/admin/reports');
  fireEvent.click(await screen.findByRole('button', { name: 'Personnalisé' }));
  fireEvent.change(screen.getByLabelText('Date de début'), { target: { value: '2026-10-01' } });
  fireEvent.change(screen.getByLabelText('Date de fin'), { target: { value: '2026-11-01' } });
  await waitFor(() => expect(api.get).toHaveBeenCalledWith(expect.stringContaining('endDate=2026-11-01')));
  expect(api.get).toHaveBeenCalledWith(expect.stringContaining('startDate=2026-10-01'));
});

it('updates notifications individually and in bulk', async () => {
  vi.spyOn(api, 'put').mockResolvedValue({ data: {} });
  visit('/admin/notifications');
  const mark = await screen.findAllByText('Marquer comme lue');
  fireEvent.click(mark[0]);
  await waitFor(() => expect(screen.getAllByText('Marquer comme lue')).toHaveLength(1));
  fireEvent.click(screen.getByText('Tout marquer comme lu'));
  await waitFor(() => expect(screen.queryByText('Marquer comme lue')).toBeNull());
  expect(api.put).toHaveBeenCalledTimes(2);
});

it('refreshes the category list after a successful write', async () => {
  vi.spyOn(api, 'post').mockResolvedValue({ data: { id: 2, name: 'Livres' } });
  visit('/admin/categories');
  await screen.findByText('Papeterie');
  fireEvent.click(screen.getByText('Nouvelle catégorie'));
  checkLabels(screen.getByRole('dialog'), 3);
  fireEvent.change(screen.getByLabelText('Nom *'), { target: { value: 'Livres' } });
  fireEvent.click(screen.getByText('Créer'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.get.mock.calls.filter(([url]) => url === '/categories')).toHaveLength(2);
});

it('names the stock inputs and refreshes the item after adjusting stock', async () => {
  vi.spyOn(api, 'post').mockResolvedValue({ data: {} });
  visit('/admin/products/22');
  fireEvent.click(await screen.findByText('Mettre à jour le stock'));
  checkLabels(screen.getByRole('dialog'), 3);
  fireEvent.click(screen.getByText('Appliquer'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.get.mock.calls.filter(([url]) => url === '/products/22')).toHaveLength(2);
});

it('labels stock filters and movement inputs', async () => {
  visit('/admin/inventory');
  fireEvent.click(await screen.findByText('Entrée'));
  fireEvent.change(screen.getByLabelText('Opération'), { target: { value: 'ADJUSTMENT' } });
  expect(screen.getByLabelText('Quantité *')).toHaveAttribute('min', '0');
  checkLabels(screen.getByRole('dialog'), 3);
  fireEvent.click(screen.getByRole('button', { name: 'Fermer', exact: true }));
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.change(screen.getByLabelText('État du stock'), { target: { value: 'OUT_OF_STOCK' } });
  expect(screen.queryByText('Entrée')).toBeNull();
  fireEvent.change(screen.getByLabelText('État du stock'), { target: { value: 'ALL' } });
  fireEvent.change(screen.getByLabelText('Catégorie du produit'), { target: { value: '1' } });
  expect(screen.getByLabelText('Catégorie du produit')).toHaveValue('1');
});

it('provides a labelled review field on the product page', async () => {
  visit('/products/22');
  expect(await screen.findByLabelText('Commentaire sur le produit')).toBeInTheDocument();
  checkLabels(document, 1);
});

it.each([['/login', 'Se connecter'], ['/register', 'Créer mon compte']])(
  'allows signed-out users to reach %s', async (url, name) => {
    localStorage.clear();
    visit(url);
    expect(await screen.findByRole('button', { name })).toBeInTheDocument();
    checkLabels(document, 2);
  }
);

it('updates the alert threshold and refreshes the inventory', async () => {
  vi.spyOn(api, 'put').mockResolvedValue({ data: {} });
  visit('/admin/inventory');
  fireEvent.click(await screen.findByRole('button', { name: '10' }));
  const field = screen.getByLabelText(/Seuil d'alerte stock faible/);
  fireEvent.change(field, { target: { value: '6' } });
  fireEvent.click(screen.getByText('Enregistrer'));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(api.get.mock.calls.filter(([url]) => url === '/inventory/summary')).toHaveLength(2);
});

it('shows the empty cart without issuing a product request', async () => {
  visit('/cart');
  expect(await screen.findByText('Votre panier est vide')).toBeInTheDocument();
  expect(api.get).not.toHaveBeenCalledWith(expect.stringContaining('/products/'));
});
