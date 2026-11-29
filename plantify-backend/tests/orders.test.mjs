process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/x';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.NODE_ENV = 'test';
process.env.TRUST_PROXY = '1';
// Suppliers, orders + delivery, branches/map, FAQs, carriage. Real code, in-memory DB (tests/fakeDb.mjs):  npm test
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(path.join(root, rel)).href);
const { installFake } = await imp('tests/fakeDb.mjs');
const names = ['User', 'Plant', 'Condition', 'Section', 'Inventory', 'Customer', 'Counter', 'Bill', 'Passport', 'Review', 'Employee',
  'Branch', 'Faq', 'Supplier', 'Purchase', 'SupplierPayment', 'Order', 'Vehicle', 'Carriage', 'Product', 'Subscriber'];
const M = {};
for (const n of names) M[n] = (await imp(`src/models/${n}.js`)).default;
const db = installFake(M);
const { default: app } = await imp('src/app.js');
const { isOpenNow, distanceKm } = await imp('src/utils/geo.js');

let fails = 0, total = 0;
const check = (name, cond, extra = '') => { total++; if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : JSON.stringify(extra)); };
const mails = [];
const origLog = console.log;
console.log = (...a) => { const t = a.join(' '); if (t.includes('[DEV MAIL]')) mails.push(t); else origLog(...a); };
const wait = (ms = 80) => new Promise((r) => setTimeout(r, ms));
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
let ip = 1;
const call = async (m, p, b, tok) => {
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.${(ip++ >> 8) & 255}.${ip & 255}`, ...(tok ? { authorization: `Bearer ${tok}` } : {}) }, body: b === undefined ? undefined : JSON.stringify(b) });
  return [r.status, (r.headers.get('content-type') || '').includes('json') ? await r.json() : await r.text(), r.headers];
};
const api = (m, p, b, t) => call(m, '/api' + p, b, t);

await M.User.create({ name: 'Admin', email: 'admin@plantify.pk', password: 'Admin@12345', role: 'admin', emailVerified: true });
await M.User.create({ name: 'Staff', email: 'staff@plantify.pk', password: 'Staff@12345', role: 'staff', emailVerified: true });
const tok = async (email, password) => (await api('POST', '/auth/login', { email, password }))[1].token;
const A = await tok('admin@plantify.pk', 'Admin@12345');
const ST = await tok('staff@plantify.pk', 'Staff@12345');
const reg = async (name, email) => (await api('POST', '/auth/register', { name, email, password: 'Secret@123' }))[1].token;
const C1 = await reg('Ali Khan', 'ali@example.com');
const C2 = await reg('Sara Noor', 'sara@example.com');
let s, b, h;

// ---------- catalogue
const sec = (await api('POST', '/sections', { name: 'Main Shade' }, ST))[1].data._id;
const mk = async (name, price, extra = {}) => (await api('POST', '/plants', { name, price, category: 'indoor', ...extra }, ST))[1].data;
const money = await mk('Money Plant', 350);
const rose = await mk('Rose (Desi)', 250);
const info = await mk('Info Only Fern', undefined, { isSellable: false });
const stock = async (plant) => db.raw(M.Inventory).filter((r) => r.plant === plant._id).reduce((n, r) => n + r.quantity, 0);

// ================================================================ SUPPLIERS
console.log('\n--- supplier ledger ---');
[s, b] = await api('POST', '/suppliers', { name: 'Green Nursery Lahore', openingBalance: 1000, phone: '03001234567' }, A);
const sup = b.data;
check('supplier created with SUP-0001', s === 201 && sup.code === 'SUP-0001', b);
[s] = await api('POST', '/suppliers', { name: 'X Co' }, ST);
check('staff cannot touch suppliers (admin only)', s === 403);
[s] = await api('GET', '/suppliers', undefined, C1);
check('customer cannot list suppliers', s === 403);

[s, b] = await api('POST', '/purchases', { supplier: sup._id, date: '2026-11-01', items: [{ plant: money._id, name: 'x', quantity: 10, unitCost: 200, section: sec }, { name: 'Clay pots', quantity: 5, unitCost: 100 }] }, A);
check('purchase 201, total 2500, number PUR-', s === 201 && b.data.total === 2500 && /^PUR-\d{4}-\d{4}$/.test(b.data.number), b);
const pur1 = b.data;
check('purchase added 10 to stock of Money Plant', (await stock(money)) === 10, db.raw(M.Inventory));
[s, b] = await api('POST', '/purchases', { supplier: sup._id, items: [{ plant: rose._id, quantity: 4, unitCost: 100, section: sec, addToStock: false }] }, A);
check('addToStock:false records cost only', s === 201 && (await stock(rose)) === 0, b);
const pur2 = b.data;
[s, b] = await api('POST', '/purchases', { supplier: sup._id, items: [{ plant: rose._id, quantity: 4, unitCost: 100 }] }, A);
check('plant line without a section is cost only too', s === 201 && (await stock(rose)) === 0, b);
await api('POST', `/purchases/${b.data._id}/cancel`, {}, A);
[s] = await api('POST', '/purchases', { supplier: sup._id, items: [{ name: 'Pot', quantity: 1, unitCost: 5, section: sec }] }, A);
check('section on a non-plant line -> 400', s === 400);

[s, b] = await api('POST', '/supplier-payments', { supplier: sup._id, amount: 1500, date: '2026-11-05', method: 'cash' }, A);
check('payment recorded; balance = 1000 + 2500 + 400 - 1500 = 2400', s === 201 && b.balance === 2400, b);
const pay1 = b.data;
[s, b] = await api('GET', `/suppliers/${sup._id}`, undefined, A);
check('supplier shows current balance 2400', b.account.balance === 2400, b);
[s, b] = await api('GET', `/suppliers/${sup._id}/statement`, undefined, A);
check('statement: 3 rows, running balance ends 2400', s === 200 && b.data.rows.length === 3 && b.data.closingBalance === 2400, b);
[s, b] = await api('GET', `/suppliers/${sup._id}/statement?from=2026-11-03`, undefined, A);
check('statement from date: opening 3500 carries rows before the from date', s === 200 && b.data.rows.length === 2 && b.data.openingBalance === 3500, b);
[s, b] = await api('POST', '/supplier-payments', { supplier: sup._id, amount: 5000 }, A);
check('overpay gives an overpaid warning, balance -2600 (before the 400 cancelled purchase is excluded)', s === 201 && b.balance === -2600 && b.warnings?.[0].code === 'overpaid', b);
await api('POST', `/supplier-payments/${b.data._id}/cancel`, { reason: 'typo' }, A);
[s, b] = await api('POST', `/supplier-payments/${pay1._id}/cancel`, {}, A);
check('cancel payments -> balance back to 3900', s === 200 && (await api('GET', `/suppliers/${sup._id}`, undefined, A))[1].account.balance === 3900);

// cancel purchase with stock already sold must be refused
await api('POST', '/inventory/transfer', { plant: money._id, fromSection: sec, toSection: (await api('POST', '/sections', { name: 'Back Yard' }, ST))[1].data._id, quantity: 3 }, ST);
[s, b] = await api('POST', `/purchases/${pur1._id}/cancel`, {}, A);
check('cancel purchase when its stock moved/sold -> 409, stock untouched', s === 409 && (await stock(money)) === 10, b);
[s] = await api('POST', `/purchases/${pur2._id}/cancel`, { reason: 'wrong' }, A);
check('cancel cost-only purchase ok', s === 200);

// slips (invoice number + date + total), deductions, payment per slip
const sup2 = (await api('POST', '/suppliers', { name: 'Bloom Floriculture', openingBalance: 0 }, A))[1].data;
[s, b] = await api('POST', '/purchases', { supplier: sup2._id, invoiceNumber: 'Inv#8051', date: '2026-07-21', total: 162750 }, A);
const slip = b.data;
check('slip recorded by invoice no + date + total only (no items)', s === 201 && slip.total === 162750 && slip.items.length === 0 && slip.date === '2026-07-21', b);
[s] = await api('POST', '/purchases', { supplier: sup2._id, invoiceNumber: 'Inv#8051', total: 5 }, A);
check('same invoice number twice for one supplier -> 409', s === 409);
[s] = await api('POST', '/purchases', { supplier: sup._id, invoiceNumber: 'Inv#8051', total: 5 }, A);
check('same number for a different supplier is fine', s === 201);
[s] = await api('POST', '/purchases', { supplier: sup2._id, invoiceNumber: 'X1' }, A);
check('neither items nor total -> 400', s === 400);
[s, b] = await api('POST', '/purchases', { supplier: sup2._id, invoiceNumber: 'GI-917', total: 184550, items: [{ name: 'Gazania Golden Flame', quantity: 1, unitCost: 5800 }, { name: 'Alyssum Pink', quantity: 5, unitCost: 350 }] }, A);
check('items + printed total that differs -> total_mismatch warning, ledger uses the items (7550)', s === 201 && b.data.total === 7550 && b.warnings?.[0].code === 'total_mismatch' && b.warnings[0].difference === 177000, b);

[s, b] = await api('POST', `/purchases/${slip._id}/deductions`, { amount: 2500, date: '2026-07-25', description: 'Celosia Kimono Rose short supplied' }, A);
check('deduction 2500 taken off the slip', s === 201 && b.data.net === 160250 && b.data.deducted === 2500, b);
const ded = b.data.deductions[0];
[s] = await api('POST', `/purchases/${slip._id}/deductions`, { amount: 999999, description: 'too much' }, A);
check('deduction larger than what is left -> 409', s === 409);
[s, b] = await api('POST', '/supplier-payments', { supplier: sup2._id, purchase: slip._id, amount: 100000, date: '2026-07-30', method: 'bank_transfer', note: 'Paid to HBL I-9, received by Atif' }, A);
check('payment linked to the slip', s === 201 && b.data.purchase === slip._id, b);
[s] = await api('POST', '/supplier-payments', { supplier: sup._id, purchase: slip._id, amount: 10 }, A);
check("payment cannot point at another supplier's slip -> 400", s === 400);
[s, b] = await api('GET', `/purchases/${slip._id}`, undefined, A);
check('slip detail: net 160250, paid 100000, remaining 60250', s === 200 && b.data.net === 160250 && b.paid === 100000 && b.remaining === 60250, b);
[s, b] = await api('GET', `/suppliers/${sup2._id}`, undefined, A);
check('supplier balance = 162750 + 7550 - 2500 - 100000 = 67800', b.account.balance === 67800 && b.account.deducted === 2500, b);
[s, b] = await api('GET', `/suppliers/${sup2._id}/statement`, undefined, A);
check('statement has the deduction row with its description', b.data.rows.some((r) => r.type === 'deduction' && /short supplied/.test(r.detail)) && b.data.closingBalance === 67800, b);
[s, b] = await api('DELETE', `/purchases/${slip._id}/deductions/${ded._id}`, undefined, A);
check('removing the deduction puts the amount back', s === 200 && b.data.net === 162750 && b.data.deducted === 0, b);
[s] = await api('DELETE', `/purchases/${slip._id}/deductions/${ded._id}`, undefined, A);
check('removing it twice -> 404 (nothing subtracted twice)', s === 404);
[s] = await api('POST', `/purchases/${slip._id}/cancel`, {}, A);
[s] = await api('POST', '/purchases', { supplier: sup2._id, invoiceNumber: 'Inv#8051', total: 162750 }, A);
check('after cancelling, the same invoice number can be entered again', s === 201);

// ================================================================ ORDERS
console.log('\n--- orders & delivery ---');
await api('PATCH', `/inventory/${db.raw(M.Inventory).find((r) => r.plant === money._id && r.section === sec)._id}`, { quantity: 20 }, ST);
const addr = { line: 'House 5, Street 2, Satellite Town', city: 'Rawalpindi' };
[s] = await api('POST', '/orders', { items: [{ plant: money._id, quantity: 1 }], phone: '03001234567', address: addr });
check('placing an order needs login', s === 401);
[s] = await api('POST', '/orders', { items: [{ plant: money._id, quantity: 1 }], phone: '03001234567' }, C1);
check('delivery order without address -> 400', s === 400);
[s] = await api('POST', '/orders', { items: [{ plant: info._id, quantity: 1 }], phone: '03001234567', address: addr }, C1);
check('non-sellable plant cannot be ordered -> 400', s === 400);
[s, b] = await api('POST', '/orders', { items: [{ plant: money._id, quantity: 9999 }], phone: '03001234567', address: addr }, C1);
check('more than in stock -> 400', s === 400, b);

[s, b] = await api('POST', '/orders', { items: [{ plant: money._id, quantity: 2 }, { plant: rose._id, quantity: 1 }], phone: '0300-1234567', address: addr }, C1);
check('order without rose stock refused (rose stock is 0)', s === 400);
await api('POST', '/inventory', { plant: rose._id, section: sec, quantity: 10 }, ST);
const M0 = await stock(money); // 23: 20 on the shelf + 3 moved to the back yard
const R0 = await stock(rose);
[s, b] = await api('POST', '/orders', { items: [{ plant: money._id, quantity: 2 }, { plant: rose._id, quantity: 1 }], phone: '03001234567', address: addr }, C1);
const o1 = b.data;
check('order placed: ORD number, total 950, status placed', s === 201 && /^ORD-\d{4}-\d{4}$/.test(o1.number) && o1.total === 950 && o1.status === 'placed', b);
check('placing an order does not touch stock yet', (await stock(money)) === M0);
[s, b] = await api('GET', `/orders/mine/${o1._id}`, undefined, C2);
check("another customer cannot see my order (404)", s === 404);
[s, b] = await api('GET', '/orders/mine', undefined, C1);
check('my orders lists 1', s === 200 && b.data.length === 1);
[s] = await api('GET', '/orders', undefined, C1);
check('customer cannot use staff order list', s === 403);

[s] = await api('POST', `/orders/${o1._id}/pack`, {}, ST);
check('pack before confirm -> 409', s === 409);
[s, b] = await api('POST', `/orders/${o1._id}/confirm`, { deliveryCharge: 200 }, ST);
check('confirm creates + confirms a bill (stock out, share QR)', s === 200 && b.bill?.share?.url && b.data.status === 'confirmed' && b.data.total === 1150, b);
check('stock deducted at confirm', (await stock(money)) === M0 - 2 && (await stock(rose)) === R0 - 1, [await stock(money), await stock(rose)]);
check('passports issued for 3 plants', db.raw(M.Passport).length === 3, db.raw(M.Passport).length);
[s] = await api('POST', `/orders/${o1._id}/confirm`, {}, ST);
check('confirm twice -> 409 (no second bill)', s === 409 && db.raw(M.Bill).length === 1);
[s, b] = await api('GET', `/orders/mine/${o1._id}`, undefined, C1);
check('customer sees bill summary + QR link, no staff ids', s === 200 && b.data.share?.url && b.data.bill.balance === 1150 && !b.data.history[0].by, b);

[s] = await api('POST', `/orders/${o1._id}/dispatch`, { method: 'rider', riderName: 'Bilal' }, ST);
check('dispatch before packing -> 409', s === 409);
await api('POST', `/orders/${o1._id}/pack`, {}, ST);
[s] = await api('POST', `/orders/${o1._id}/dispatch`, { method: 'courier' }, ST);
check('courier dispatch needs a courier name -> 400', s === 400);
[s] = await api('POST', `/orders/mine/${o1._id}/cancel`, {}, C1);
check('customer cannot cancel once packed -> 409', s === 409);
[s, b] = await api('POST', `/orders/${o1._id}/dispatch`, { method: 'courier', courier: 'TCS', trackingNumber: 'T123' }, ST);
check('dispatch ok', s === 200 && b.data.status === 'dispatched' && b.data.delivery.trackingNumber === 'T123', b);
[s, b] = await api('POST', `/orders/${o1._id}/deliver`, { receivedBy: 'Ali' }, ST);
check('deliver ok; COD cash payment recorded -> bill fully paid', s === 200 && b.data.status === 'delivered' && !b.paymentError, b);
const bill1 = db.raw(M.Bill)[0];
check('bill paid 1150', bill1.paidAmount === 1150, bill1.paidAmount);
[s] = await api('POST', `/orders/${o1._id}/cancel`, {}, ST);
check('delivered order cannot be cancelled -> 409', s === 409);
[s, b] = await api('POST', `/orders/${o1._id}/return`, { reason: 'dead on arrival' }, ST);
check('return restores stock and cancels the bill', s === 200 && b.data.status === 'returned' && (await stock(money)) === M0 && (await stock(rose)) === R0, [b, await stock(money)]);

// customer cancel while confirmed + pickup order
[s, b] = await api('POST', '/orders', { items: [{ plant: money._id, quantity: 5 }], phone: '03001234567', fulfilment: 'pickup' }, C2);
check('pickup order without a branch -> 400', s === 400);
const br = (await api('POST', '/branches', { name: 'Main Nursery', code: 'rwp1', address: 'Murree Rd', city: 'Rawalpindi', location: { lat: 33.6, lng: 73.05 }, isMain: true }, A))[1].data;
[s, b] = await api('POST', '/orders', { items: [{ plant: money._id, quantity: 5 }], phone: '03001234567', fulfilment: 'pickup', branch: br._id }, C2);
const o2 = b.data;
await api('POST', `/orders/${o2._id}/confirm`, {}, ST);
check('stock out 5 after confirm', (await stock(money)) === M0 - 5);
[s, b] = await api('POST', `/orders/mine/${o2._id}/cancel`, { reason: 'changed mind' }, C2);
check('customer cancels a confirmed order -> stock restored', s === 200 && b.data.status === 'cancelled' && (await stock(money)) === M0, b);
[s] = await api('POST', `/orders/${o2._id}/confirm`, {}, ST);
check('cancelled order cannot be confirmed', s === 409);

// pickup: packed -> delivered directly
[s, b] = await api('POST', '/orders', { items: [{ plant: rose._id, quantity: 1 }], phone: '03001234567', fulfilment: 'pickup', branch: br._id }, C2);
const o3 = b.data;
await api('POST', `/orders/${o3._id}/confirm`, {}, ST);
await api('POST', `/orders/${o3._id}/pack`, {}, ST);
[s, b] = await api('POST', `/orders/${o3._id}/deliver`, { receivedBy: 'Sara' }, ST);
check('pickup order: packed -> delivered without dispatch', s === 200 && b.data.status === 'delivered', b);
[s, b] = await api('GET', '/orders?status=delivered', undefined, ST);
check('staff filter by status', s === 200 && b.data.length === 1);

// ================================================================ CARRIAGE
console.log('\n--- vehicles & carriage ---');
[s, b] = await api('POST', '/vehicles', { name: 'Suzuki Ravi', plate: 'rip-1234', driverName: 'Aslam', driverPhone: '03111111111' }, ST);
const veh = b.data;
check('vehicle created, plate upper-cased', s === 201 && veh.plate === 'RIP-1234', b);
[s] = await api('POST', '/vehicles', { name: 'Dup', plate: 'RIP-1234' }, ST);
check('duplicate plate -> 409', s === 409);
[s, b] = await api('POST', '/carriages', { vehicle: veh._id, fromBranch: br._id, destination: 'Lahore', freightCost: 5000, fuelCost: 3000 }, ST);
const car = b.data;
check('carriage CAR-number, driver from vehicle, totalCost 8000', s === 201 && /^CAR-\d{4}-\d{4}$/.test(car.number) && car.driverName === 'Aslam' && car.totalCost === 8000, b);

const mkPacked = async (plant, qty) => {
  const o = (await api('POST', '/orders', { items: [{ plant: plant._id, quantity: qty }], phone: '03001234567', address: addr }, C1))[1].data;
  await api('POST', `/orders/${o._id}/confirm`, {}, ST);
  await api('POST', `/orders/${o._id}/pack`, {}, ST);
  return o;
};
const p1 = await mkPacked(money, 3), p2 = await mkPacked(rose, 2);
const unpacked = (await api('POST', '/orders', { items: [{ plant: money._id, quantity: 1 }], phone: '03001234567', address: addr }, C1))[1].data;
[s] = await api('POST', `/carriages/${car._id}/orders`, { orderId: unpacked._id }, ST);
check('unpacked order cannot be loaded -> 409', s === 409);
[s] = await api('POST', `/carriages/${car._id}/orders`, { orderId: p1._id }, ST);
await api('POST', `/carriages/${car._id}/orders`, { orderId: p2._id }, ST);
[s, b] = await api('POST', `/carriages/${car._id}/orders`, { orderId: p1._id }, ST);
check('same order twice -> 409', s === 409);
const car2 = (await api('POST', '/carriages', { vehicle: veh._id }, ST))[1].data;
[s] = await api('POST', `/carriages/${car2._id}/orders`, { orderId: p1._id }, ST);
check('order already on another carriage -> 409', s === 409);
[s, b] = await api('GET', `/carriages/${car._id}`, undefined, ST);
check('manifest sums plants (3 money + 2 rose = 5)', s === 200 && b.data.totalPlants === 5 && b.data.manifest.length === 2, b);
[s, b] = await api('DELETE', `/carriages/${car._id}/orders/${p2._id}`, undefined, ST);
check('remove an order before departure', s === 200 && b.data.orders.length === 1);
await api('POST', `/carriages/${car._id}/orders`, { orderId: p2._id }, ST);
[s] = await api('POST', `/carriages/${car._id}/damage`, { plantName: 'Money Plant', quantity: 1 }, ST);
check('damage before departure -> 409', s === 409);
[s] = await api('POST', `/carriages/${car2._id}/depart`, {}, ST);
check('empty carriage cannot depart -> 400', s === 400);
await api('POST', `/carriages/${car._id}/load`, {}, ST);
[s, b] = await api('POST', `/carriages/${car._id}/depart`, {}, ST);
check('depart: in_transit', s === 200 && b.data.status === 'in_transit' && !b.warnings, b);
check('attached orders became dispatched via own_vehicle', db.raw(M.Order).filter((o) => o.status === 'dispatched' && o.delivery.method === 'own_vehicle').length === 2);
[s] = await api('POST', `/carriages/${car._id}/orders`, { orderId: unpacked._id }, ST);
check('no more orders once departed -> 409', s === 409);
[s] = await api('POST', `/carriages/${car._id}/complete`, {}, ST);
check('complete with undelivered orders -> 409', s === 409);
[s, b] = await api('POST', `/carriages/${car._id}/damage`, { plantName: 'Money Plant', quantity: 2, reason: 'broke in transit', order: p1._id }, ST);
check('damage reported', s === 201 && b.data.damage.length === 1);
await api('POST', `/orders/${p1._id}/deliver`, {}, ST);
await api('POST', `/orders/${p2._id}/deliver`, {}, ST);
[s, b] = await api('POST', `/carriages/${car._id}/complete`, {}, ST);
check('complete after all delivered', s === 200 && b.data.status === 'completed');
[s] = await api('DELETE', `/vehicles/${veh._id}`, undefined, ST);
check('vehicle with an open carriage (car2 planned) cannot be deactivated -> 409', s === 409);
await api('POST', `/carriages/${car2._id}/cancel`, { reason: 'unused' }, ST);
[s] = await api('DELETE', `/vehicles/${veh._id}`, undefined, ST);
check('deactivate vehicle ok after', s === 200);
[s] = await api('GET', '/vehicles', undefined, C1);
check('customer cannot see vehicles', s === 403);

// ================================================================ BRANCHES
console.log('\n--- branches & map ---');
[s] = await api('POST', '/branches', { name: 'Bad', code: 'BAD', address: 'x street', city: 'Paris', location: { lat: 48.8, lng: 2.3 } }, A);
check('branch outside Pakistan -> 400', s === 400);
[s] = await api('POST', '/branches', { name: 'Dup', code: 'RWP1', address: 'x street', city: 'Rawalpindi', location: { lat: 33.6, lng: 73 } }, A);
check('duplicate branch code (case-insensitive) -> 409', s === 409);
[s] = await api('POST', '/branches', { name: 'X', code: 'XX', address: 'x street', city: 'Rawalpindi', location: { lat: 33.6, lng: 73 } }, C1);
check('customer cannot create branch', s === 403);
const lhr = (await api('POST', '/branches', { name: 'Lahore Outlet', code: 'LHR1', address: 'Canal Rd', city: 'Lahore', province: 'Punjab', location: { lat: 31.52, lng: 74.35 }, openTime: '09:00', closeTime: '21:00', isMain: true }, A))[1].data;
check('only one main branch (old one demoted)', db.raw(M.Branch).filter((x) => x.isMain).length === 1 && db.raw(M.Branch).find((x) => x.isMain)._id === lhr._id);
[s, b, h] = await api('GET', '/branches/map');
check('public map GeoJSON with isOpenNow + short cache', s === 200 && b.type === 'FeatureCollection' && b.features.length === 2 && typeof b.features[0].properties.isOpenNow === 'boolean' && /max-age/.test(h.get('cache-control') || ''), b);
check('GeoJSON coordinates are [lng, lat]', b.features.find((f) => f.properties.code === 'LHR1').geometry.coordinates[0] === 74.35);
[s, b] = await api('GET', '/branches/nearest?lat=33.7&lng=73.1&limit=1');
check('nearest to Islamabad is Rawalpindi', s === 200 && b.data[0].code === 'RWP1' && b.data[0].distanceKm < 30, b);
[s] = await api('DELETE', `/branches/${lhr._id}`, undefined, A);
[s, b] = await api('GET', '/branches/map');
check('deactivated branch disappears from the map', b.features.length === 1);
[s, b] = await api('GET', '/branches');
check('public list hides inactive', b.data.length === 1);
[s, b, h] = await call('GET', '/map');
check('/map page served with CSP allowing the tile server', s === 200 && /openstreetmap/.test(h.get('content-security-policy') || ''), h.get('content-security-policy'));
[s] = await call('GET', '/map/app.js');
check('/map/app.js served', s === 200);

// pure helpers
const b0 = { openTime: '09:00', closeTime: '21:00', weeklyOff: [5] };
check('isOpenNow: Saturday 12:00 Karachi open', isOpenNow(b0, new Date('2026-11-28T07:00:00Z')) === true);
check('isOpenNow: Saturday 22:00 Karachi closed', isOpenNow(b0, new Date('2026-11-28T17:00:00Z')) === false);
check('isOpenNow: weekly-off day closed', isOpenNow(b0, new Date('2026-11-27T07:00:00Z')) === false);
check('distanceKm Rawalpindi-Lahore ~ 270', Math.abs(distanceKm(33.6, 73.05, 31.52, 74.35) - 270) < 25);

// ================================================================ FAQs
console.log('\n--- FAQs ---');
[s, b] = await api('POST', '/faqs', { question: 'Delivery kitne din mein hoti hai?', answer: '2-4 working days', category: 'delivery', sortOrder: 1 }, ST);
const f1 = b.data;
await api('POST', '/faqs', { question: 'Draft question here', answer: 'draft', isPublished: false }, ST);
[s, b] = await api('GET', '/faqs');
check('public FAQs show only published', s === 200 && b.data.length === 1);
[s, b] = await api('GET', '/faqs/manage', undefined, ST);
check('staff manage list includes drafts', s === 200 && b.data.length === 2);
[s] = await api('GET', '/faqs/manage', undefined, C1);
check('customer cannot open manage list', s === 403);
[s, b] = await api('GET', '/faqs?category=delivery&q=kitne');
check('FAQ filter by category + search', b.data.length === 1);
[s, b] = await api('PATCH', `/faqs/${f1._id}`, { answer: '3-5 working days' }, ST);
check('FAQ update', s === 200 && b.data.answer === '3-5 working days');
[s] = await api('DELETE', `/faqs/${f1._id}`, undefined, ST);
[s, b] = await api('GET', '/faqs/manage', undefined, ST);
check('FAQ delete', b.data.length === 1);

// ================================================================ PRODUCTS + SUBSCRIPTIONS
console.log('\n--- products, kits, subscriptions ---');
const tokenFrom = (re) => re.exec(mails.at(-1))[1];
[s, b] = await api('POST', '/subscriptions', { email: 'not-an-email' });
check('bad e-mail -> 400', s === 400);
mails.length = 0;
[s, b] = await api('POST', '/subscriptions', { email: 'Fan@Example.com', name: 'Fan' });
const msg1 = b.message;
check('subscribe sends a confirmation mail only', s === 200 && mails.length === 1 && /subscribe\/confirm/.test(mails[0]));
const cTok = tokenFrom(/token=([a-f0-9]{64})/);
const dbSub = () => db.raw(M.Subscriber).find((x) => x.email === 'fan@example.com');
check('not mailed before confirming', dbSub().confirmed === false);
[s] = await api('POST', '/subscriptions/confirm', { email: 'fan@example.com', token: 'f'.repeat(64) });
check('wrong confirm token -> 400', s === 400);
[s] = await api('POST', '/subscriptions/confirm', { email: 'fan@example.com', token: cTok });
check('confirm ok', s === 200 && dbSub().confirmed === true);
mails.length = 0;
[s, b] = await api('POST', '/subscriptions', { email: 'fan@example.com' });
check('subscribing again: same answer, no extra mail', b.message === msg1 && mails.length === 0);
await api('POST', '/subscriptions', { email: 'pending@example.com' }); // never confirms
[s, b] = await api('GET', '/subscriptions', undefined, ST);
check('staff sees only confirmed subscribers', s === 200 && b.data.length === 1);
[s] = await api('GET', '/subscriptions', undefined, C1);
check('customer cannot list subscribers', s === 403);

mails.length = 0;
[s, b] = await api('POST', '/products', { name: 'Insect Repellent Kit', type: 'kit', price: 1200, stock: 10, includes: ['Neem oil 250ml', 'Sprayer', 'Yellow sticky traps x5'], description: 'Natural pest control for indoor plants' }, ST);
const kit = b.data;
await wait();
check('new kit with stock: 201 and 1 subscriber notified', s === 201 && b.subscribersNotified === 1 && mails.length === 1, b);
check('mail names the kit, price, link and an unsubscribe link', /Insect Repellent Kit/.test(mails[0]) && /Rs 1200/.test(mails[0]) && /products\/[a-f0-9]{24}/.test(mails[0]) && /unsubscribe\?email=fan%40example.com&token=[a-f0-9]{64}/.test(mails[0]) && /to: fan@example.com/.test(mails[0]), mails[0]);
check('only the confirmed address got it', !mails.some((m) => /pending@example.com/.test(m)));
mails.length = 0;
[s, b] = await api('POST', `/products/${kit._id}/stock`, { delta: 5 }, ST);
await wait();
check('more stock later: no second announcement', s === 200 && b.data.stock === 15 && b.subscribersNotified === undefined && mails.length === 0, b);
[s] = await api('POST', '/products', { name: 'Insect Repellent Kit', price: 1 }, ST);
check('duplicate product name -> 409', s === 409);
[s] = await api('POST', '/products', { name: 'Kit', price: 1 }, C1);
check('customer cannot add products', s === 403);

[s, b] = await api('POST', '/products', { name: 'Neem Spray', type: 'pesticide', price: 400 }, ST);
const neem = b.data;
await wait();
check('product created without stock: nobody mailed yet', s === 201 && b.subscribersNotified === undefined && mails.length === 0);
[s, b] = await api('POST', `/products/${neem._id}/stock`, { delta: 20 }, ST);
await wait();
check('first stock announces it', b.subscribersNotified === 1 && mails.length === 1 && /Neem Spray/.test(mails[0]), b);
[s, b] = await api('POST', `/products/${neem._id}/stock`, { delta: -50 }, ST);
check('cannot remove more than in stock -> 400', s === 400);
mails.length = 0;
[s, b] = await api('POST', '/products', { name: 'Quiet Pot', type: 'pot', price: 300, stock: 4, notifySubscribers: false }, ST);
await wait();
check('notifySubscribers:false sends nothing', s === 201 && mails.length === 0);

[s, b] = await api('GET', '/products?type=kit');
check('public list: kit visible, stock count hidden, inStock shown', s === 200 && b.data.length === 1 && b.data[0].stock === undefined && b.data[0].inStock === true, b);
[s, b] = await api('GET', `/products/${kit._id}`, undefined, ST);
check('staff sees the stock number', b.data.stock === 15);
await api('DELETE', `/products/${kit._id}`, undefined, ST);
[s] = await api('GET', `/products/${kit._id}`);
check('deactivated product is a 404 for the public', s === 404);

// a plant stocked for the first time announces too, once
mails.length = 0;
const fern = await mk('Boston Fern', 500);
[s, b] = await api('POST', '/inventory', { plant: fern._id, section: sec, quantity: 12 }, ST);
await wait();
check('new plant stocked for the first time -> subscribers mailed', s === 201 && b.subscribersNotified === 1 && /Boston Fern/.test(mails[0]), b);
mails.length = 0;
const sec3 = (await api('POST', '/sections', { name: 'Fern Corner' }, ST))[1].data._id;
[s, b] = await api('POST', '/inventory', { plant: fern._id, section: sec3, quantity: 3 }, ST);
await wait();
check('same plant in another section: no new mail', s === 201 && mails.length === 0 && b.subscribersNotified === undefined);

// unsubscribe
const uTok = /unsubscribe\?email=[^&]+&token=([a-f0-9]{64})/.exec((await (async () => { mails.length = 0; await api('POST', '/products', { name: 'Moss Pole', type: 'tool', price: 150, stock: 2 }, ST); await wait(); return mails[0]; })()))[1];
[s] = await api('POST', '/subscriptions/unsubscribe', { email: 'fan@example.com', token: 'a'.repeat(64) });
check('wrong unsubscribe token -> 400', s === 400 && dbSub().isActive === true);
[s] = await api('POST', '/subscriptions/unsubscribe', { email: 'fan@example.com', token: uTok });
check('unsubscribe with the mailed link works', s === 200 && dbSub().isActive === false);
mails.length = 0;
await api('POST', '/products', { name: 'Grow Light', type: 'tool', price: 2500, stock: 3 }, ST);
await wait();
check('unsubscribed address gets nothing more', mails.length === 0);

console.log(`\n${total - fails}/${total} passed`);
server.close();
process.exit(fails ? 1 : 0);
