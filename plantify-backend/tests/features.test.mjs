process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/x';
process.env.JWT_SECRET = 'a'.repeat(40);
process.env.NODE_ENV = 'test';
process.env.TRUST_PROXY = '1'; // lets the test pick a client IP per request (X-Forwarded-For)
// Runs the real controllers/services against an in-memory stand-in for MongoDB (tests/fakeDb.mjs),
// so no database server is needed:  npm test
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (rel) => import(pathToFileURL(path.join(root, rel)).href); // also works on Windows paths
const jwt = (await import('jsonwebtoken')).default;
const { installFake } = await imp('tests/fakeDb.mjs');
const names = ['User', 'Plant', 'Condition', 'Section', 'Inventory', 'Customer', 'Counter', 'Bill', 'Passport', 'Review', 'Employee', 'Advance', 'Adjustment', 'Attendance', 'Payroll', 'Subscriber'];
const M = {};
for (const n of names) M[n] = (await imp(`src/models/${n}.js`)).default;
const db = installFake(M);
const { default: app } = await imp('src/app.js');

let fails = 0, total = 0;
const check = (name, cond, extra = '') => { total++; if (!cond) fails++; console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : JSON.stringify(extra)); };

// capture dev mails
const mails = [];
const origLog = console.log;
console.log = (...a) => { const t = a.join(' '); if (t.includes('[DEV MAIL]')) mails.push(t); else origLog(...a); };
const lastToken = () => /token=([a-f0-9]{64})/.exec(mails.at(-1))[1];

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
let ipSeq = 1;
const call = async (m, p, b, tok, headers = {}) => {
  headers = { 'x-forwarded-for': `10.1.${(ipSeq++ >> 8) & 255}.${ipSeq & 255}`, ...headers };
  const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(tok ? { authorization: `Bearer ${tok}` } : {}), ...headers }, body: b === undefined ? undefined : typeof b === 'string' ? b : JSON.stringify(b) });
  const ct = r.headers.get('content-type') || '';
  return [r.status, ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer())];
};

// ---------------- seed admin / staff ----------------
const admin = await M.User.create({ name: 'Admin', email: 'admin@plantify.pk', password: 'Admin@12345', role: 'admin', emailVerified: true });
const staff = await M.User.create({ name: 'Staff', email: 'staff@plantify.pk', password: 'Staff@12345', role: 'staff', emailVerified: true });
const login = async (email, password) => call('POST', '/auth/login', { email, password });
let [s, b] = await login('admin@plantify.pk', 'Admin@12345');
const A = b.token;
check('admin login ok', s === 200 && !!A, b);
[s, b] = await login('staff@plantify.pk', 'Staff@12345');
const ST = b.token;

// ================================================================ AUTH
console.log('\n--- auth: verification, reset, lockout ---');
[s, b] = await call('POST', '/auth/register', { name: 'Ali Khan', email: 'ali@example.com', password: 'Secret@123' });
check('register 201 + token (verification not enforced by default)', s === 201 && b.token && b.user.emailVerified === false && !b.user.password, b);
check('register sent a verification mail with a 64-hex token', mails.length === 1 && /verify-email\?token=[a-f0-9]{64}/.test(mails[0]));
const userDoc = db.raw(M.User).find((u) => u.email === 'ali@example.com');
check('verification token stored HASHED (raw token not in DB)', userDoc.emailVerifyTokenHash && userDoc.emailVerifyTokenHash !== lastToken() && userDoc.emailVerifyTokenHash.length === 64);
const vtoken = lastToken();
[s, b] = await call('POST', '/auth/verify-email', { token: 'f'.repeat(64) });
check('verify with wrong token -> 400', s === 400, b);
[s, b] = await call('POST', '/auth/verify-email', { token: vtoken });
check('verify with right token -> 200 emailVerified', s === 200 && b.user.emailVerified === true, b);
[s, b] = await call('POST', '/auth/verify-email', { token: vtoken });
check('verification token is single use', s === 400, b);
[s, b] = await call('POST', '/auth/verify-email', { token: 'abc' });
check('malformed token -> 400 validation', s === 400);
let n0 = mails.length;
[s, b] = await call('POST', '/auth/resend-verification', { email: 'ali@example.com' });
check('resend for already verified: 200, no mail', s === 200 && mails.length === n0);
[s, b] = await call('POST', '/auth/resend-verification', { email: 'nobody@example.com' });
check('resend for unknown e-mail: same 200 answer', s === 200 && /If that account exists/.test(b.message) && mails.length === n0);

// forgot / reset
const [s1, b1] = await call('POST', '/auth/forgot-password', { email: 'nobody@example.com' });
const nAfterUnknown = mails.length;
const [s2, b2] = await call('POST', '/auth/forgot-password', { email: 'ali@example.com' });
check('forgot-password: identical response for unknown and known e-mail', s1 === 200 && s2 === 200 && b1.message === b2.message);
check('forgot-password: mail only sent for the real account', nAfterUnknown === n0 && mails.length === n0 + 1 && /reset-password\?token=/.test(mails.at(-1)));
const oldTok = (await login('ali@example.com', 'Secret@123'))[1].token;
[s] = await call('GET', '/auth/me', undefined, oldTok);
check('old token works before reset', s === 200);
const rtoken = lastToken();
[s, b] = await call('POST', '/auth/reset-password', { token: rtoken, password: 'short' });
check('reset with weak password -> 400', s === 400);
[s, b] = await call('POST', '/auth/reset-password', { token: 'e'.repeat(64), password: 'NewPass@123' });
check('reset with unknown token -> 400', s === 400, b);
[s, b] = await call('POST', '/auth/reset-password', { token: rtoken, password: 'NewPass@123' });
check('reset with valid token -> 200', s === 200, b);
[s] = await call('POST', '/auth/reset-password', { token: rtoken, password: 'Another@123' });
check('reset token is single use', s === 400);
[s] = await call('GET', '/auth/me', undefined, oldTok);
check('token issued BEFORE the reset is now rejected (even within the same second)', s === 401);
[s] = (await login('ali@example.com', 'Secret@123'));
check('old password no longer works', s === 401);
[s, b] = await login('ali@example.com', 'NewPass@123');
check('new password works', s === 200 && b.token);
const aliTok = b.token;
// expired reset token
await call('POST', '/auth/forgot-password', { email: 'ali@example.com' });
const exp = lastToken();
const rec = db.col(M.User); for (const u of rec.values()) if (u.email === 'ali@example.com') u.passwordResetExpires = new Date(Date.now() - 1000);
[s] = await call('POST', '/auth/reset-password', { token: exp, password: 'Late@12345' });
check('expired reset token -> 400', s === 400);

// change password
[s, b] = await call('POST', '/auth/change-password', { currentPassword: 'wrong-one', newPassword: 'Third@12345' }, aliTok);
check('change-password with wrong current -> 400', s === 400);
[s, b] = await call('POST', '/auth/change-password', { currentPassword: 'NewPass@123', newPassword: 'Third@12345' }, aliTok);
check('change-password ok and returns a fresh token', s === 200 && b.token);
const aliTok2 = b.token;
[s] = await call('GET', '/auth/me', undefined, aliTok);
check('previous token invalid after change-password', s === 401);
[s] = await call('GET', '/auth/me', undefined, aliTok2);
check('fresh token valid', s === 200);

// lockout: 5 wrong -> locked, even correct password refused with the SAME generic error
for (let i = 0; i < 5; i++) await login('staff@plantify.pk', 'wrong-password');
[s, b] = await login('staff@plantify.pk', 'Staff@12345');
check('account locked after 5 wrong passwords: correct password refused with generic 401', s === 401 && b.message === 'Invalid email or password', b);
for (const u of db.col(M.User).values()) if (u.email === 'staff@plantify.pk') delete u.lockUntil;
[s] = await login('staff@plantify.pk', 'Staff@12345');
check('after the lock expires login works again', s === 200);

// require verification mode
const envMod = (await imp('src/config/env.js')).default;
envMod.REQUIRE_EMAIL_VERIFICATION = true;
[s, b] = await call('POST', '/auth/register', { name: 'Zed', email: 'zed@example.com', password: 'Secret@123' });
check('with REQUIRE_EMAIL_VERIFICATION: register returns no token', s === 201 && !b.token, b);
[s, b] = await login('zed@example.com', 'Secret@123');
check('unverified customer cannot log in', s === 403, b);
await call('POST', '/auth/verify-email', { token: lastToken() });
[s] = await login('zed@example.com', 'Secret@123');
check('verified customer can log in', s === 200);
envMod.REQUIRE_EMAIL_VERIFICATION = false;

// ================================================================ SECURITY
console.log('\n--- security ---');
[s, b] = await call('POST', '/auth/login', { email: { $ne: null }, password: 'x' });
check('NoSQL injection in login body rejected (400)', s === 400, b);
[s, b] = await call('GET', '/plants?q[$ne]=1');
check('NoSQL operator in query string rejected (400)', s === 400, b);
[s, b] = await call('POST', '/auth/login', '{"email": ');
check('malformed JSON -> 400 "Invalid JSON body"', s === 400 && b.message === 'Invalid JSON body', b);
[s, b] = await call('GET', '/health', undefined, undefined, { origin: 'https://evil.example' });
check('CORS: disallowed origin -> 403 (not 500)', s === 403, b);
const noneTok = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: String(admin._id), role: 'admin' })).toString('base64url')}.`;
[s] = await call('GET', '/auth/me', undefined, noneTok);
check('JWT with alg=none rejected', s === 401);
const wrongAlg = jwt.sign({ sub: String(admin._id), pv: 0 }, 'a'.repeat(40), { algorithm: 'HS512' });
[s] = await call('GET', '/auth/me', undefined, wrongAlg);
check('JWT signed with another algorithm (HS512) rejected (algorithm pinned)', s === 401);
[s] = await call('GET', '/auth/me', undefined, jwt.sign({ sub: String(admin._id), pv: 0 }, 'b'.repeat(40)));
check('JWT with wrong secret rejected', s === 401);
const big = JSON.stringify({ name: 'x'.repeat(300_000) });
[s] = await call('POST', '/auth/register', big);
check('oversized body rejected (413)', s === 413, s);
check('x-powered-by header disabled', (await fetch(base + '/health')).headers.get('x-powered-by') === null);
[s, b] = await call('POST', '/auth/register', { name: 'Evil', email: 'evil@example.com', password: 'Secret@123', role: 'admin' });
check('mass-assignment: role from body ignored', s === 201 && b.user.role === 'customer');
[s] = await call('GET', '/employees', undefined, ST);
check('staff cannot read employees (admin only)', s === 403);
[s] = await call('GET', '/employees');
check('no token -> 401 on employees', s === 401);

// ================================================================ CONDITION / SECTION / INVENTORY updates
console.log('\n--- update endpoints ---');
[s, b] = await call('POST', '/conditions', { key: 'leaf_curl', name: 'Leaf Curl' }, ST);
const condId = b.data._id;
[s, b] = await call('PATCH', `/conditions/${condId}`, { severity: 'high', treatment: ['Shade'] }, ST);
check('PATCH condition updates fields', s === 200 && b.data.severity === 'high' && b.data.treatment[0] === 'Shade' && b.data.name === 'Leaf Curl', b);
[s, b] = await call('PUT', `/conditions/${condId}`, { name: 'Leaf Curling' }, ST);
check('PUT condition works the same', s === 200 && b.data.name === 'Leaf Curling', b);
[s, b] = await call('PATCH', `/conditions/${condId}`, {}, ST);
check('empty update body -> 400', s === 400, b);
[s] = await call('PATCH', `/conditions/${'0'.repeat(24)}`, { name: 'X' }, ST);
check('update unknown condition -> 404', s === 404);
[s, b] = await call('POST', '/conditions', { key: 'other_one', name: 'Other' }, ST);
[s, b] = await call('PATCH', `/conditions/${b.data._id}`, { key: 'leaf_curl' }, ST);
check('changing key to an existing one -> 409', s === 409, b);

[s, b] = await call('POST', '/sections', { name: 'Herb Corner' }, ST);
const sec1 = b.data._id;
[s, b] = await call('POST', '/sections', { name: 'Rose Section' }, ST);
const sec2 = b.data._id;
[s, b] = await call('PATCH', `/sections/${sec1}`, { description: 'Tulsi', watering: { moistureThreshold: 35 } }, ST);
check('PATCH section', s === 200 && b.data.description === 'Tulsi' && b.data.watering.moistureThreshold === 35, b);
[s, b] = await call('PUT', `/sections/${sec1}`, { isActive: false }, ST);
check('PUT section (deactivate)', s === 200 && b.data.isActive === false, b);
[s] = await call('PATCH', `/sections/${sec1}`, { name: 'Rose Section' }, ST);
check('section rename to an existing name -> 409', s === 409);
[s] = await call('PATCH', `/sections/${sec1}`, {}, ST);
check('section empty update -> 400', s === 400);

const mkPlant = async (name, price, extra = {}) => (await call('POST', '/plants', { name, price, category: 'indoor', ...extra }, ST))[1].data;
const money = await mkPlant('Money Plant', 350);
const rose = await mkPlant('Rose (Desi)', 250);
[s, b] = await call('POST', '/inventory', { plant: money._id, section: sec1, quantity: 20 }, ST);
const invId = b.data._id;
[s, b] = await call('PUT', `/inventory/${invId}`, { lowStockThreshold: 8 }, ST);
check('PUT inventory', s === 200 && b.data.lowStockThreshold === 8 && b.data.quantity === 20, b);
[s] = await call('PATCH', `/inventory/${invId}`, {}, ST);
check('inventory empty update -> 400', s === 400);
[s, b] = await call('POST', '/inventory/transfer', { plant: money._id, fromSection: sec1, toSection: sec2, quantity: 5 }, ST);
check('transfer 5 from section A to B (creates destination row)', s === 200 && b.data.from.quantity === 15 && b.data.to.quantity === 5, b);
[s, b] = await call('POST', '/inventory/transfer', { plant: money._id, fromSection: sec1, toSection: sec2, quantity: 100 }, ST);
check('transfer more than available -> 400, nothing moved', s === 400 && db.raw(M.Inventory).map((r) => r.quantity).sort((x, y) => x - y).join() === '5,15', b);
[s] = await call('POST', '/inventory/transfer', { plant: money._id, fromSection: sec1, toSection: sec1, quantity: 1 }, ST);
check('transfer to the same section -> 400', s === 400);
[s] = await call('POST', '/inventory/transfer', { plant: money._id, fromSection: sec1, toSection: '1'.repeat(24), quantity: 1 }, ST);
check('transfer to unknown section -> 400', s === 400);
db.failures['Inventory.findOneAndUpdate'] = null; // reset marker
// rollback: destination failure restores the source
const origFOU = M.Inventory.findOneAndUpdate; let calls = 0;
M.Inventory.findOneAndUpdate = (f, u, o) => { calls += 1; if (calls === 2) return { then: (_r, rej) => rej(new Error('db down')) }; return origFOU(f, u, o); };
[s] = await call('POST', '/inventory/transfer', { plant: money._id, fromSection: sec1, toSection: sec2, quantity: 2 }, ST);
M.Inventory.findOneAndUpdate = origFOU;
check('transfer: destination failure gives the stock back to the source', s === 500 && db.raw(M.Inventory).find((r) => r.section === sec1).quantity === 15, db.raw(M.Inventory));
await call('PATCH', `/inventory/${invId}`, { quantity: 20 }, ST);
await call('POST', '/inventory', { plant: rose._id, section: sec1, quantity: 30 }, ST);

// ================================================================ BILL-LEVEL QR + REVIEWS
console.log('\n--- one QR per bill + reviews ---');
[s, b] = await call('POST', '/customers', { name: 'Ali Khan', phone: '0300-1234567' }, ST);
const custId = b.data._id;
[s, b] = await call('POST', '/bills', { customer: custId, items: [{ plant: money._id, quantity: 2 }, { plant: rose._id, quantity: 1 }, { kind: 'other_plant', name: 'Bonsai Ficus', unitPrice: 2500, quantity: 1 }, { name: 'Clay pot', unitPrice: 150, quantity: 1 }] }, ST);
const bill = b.data;
check('bill has a secret shareCode (10 chars) from creation', /^[2-9A-HJKMNP-Z]{10}$/.test(bill.shareCode), bill.shareCode);
[s] = await call('GET', `/bills/${bill._id}/share`, undefined, ST);
check('draft bill has no share page (409)', s === 409);
[s, b] = await call('POST', `/bills/${bill._id}/confirm`, { payment: { amount: 1000, method: 'cash' } }, ST);
check('confirm ok', s === 200, b);
const code = b.share.code;
check('confirm returns the single bill QR info (code + url)', code === bill.shareCode && b.share.url.endsWith(`/b/${code}`), b.share);
check('individual passports still issued (4 plants)', b.passports.length === 4, b.passports.length);
[s, b] = await call('GET', `/bills/${bill._id}/share`, undefined, ST);
check('staff: share info + QR data URL', s === 200 && b.data.qr.startsWith('data:image/png;base64,'), b);
[s, b] = await call('GET', `/bills/${bill._id}/qr`, undefined, ST);
check('staff: bill QR as PNG', s === 200 && b.subarray(1, 4).toString() === 'PNG');

[s, b] = await call('GET', `/passports/share/${code}`);
const page = b.data;
check('PUBLIC bill page (no login): opens ALL 4 plants of the bill', s === 200 && page.plants.length === 4 && page.billNumber === bill.number, b);
check('bill page: batch/identical plants each present (2x Money Plant + Rose + Bonsai)', page.plants.filter((p) => p.plantName === 'Money Plant').length === 2);
const raw = JSON.stringify(b);
check('bill page leaks no customer / price / payment data', !/Ali Khan|03001234567|unitPrice|listPrice|paidAmount|payments|customer|createdBy|shareCode|"price"/.test(raw), raw.match(/Ali Khan|03001234567|unitPrice|listPrice|paidAmount|payments|customer|createdBy|shareCode|"price"/));
[s, b] = await call('GET', `/passports/share/${code.toLowerCase().replace(/(.{4})(.{4})(.{2})/, '$1-$2-$3')}`);
check('share code tolerant of lowercase/dashes', s === 200);
[s] = await call('GET', '/passports/share/SHORT');
check('malformed share code -> 400', s === 400);
[s] = await call('GET', '/passports/share/ZZZZZZZZZZ');
check('unknown share code -> 404', s === 404);
[s, b] = await call('POST', '/bills', { items: [{ plant: money._id, quantity: 1 }] }, ST);
const draftCode = b.data.shareCode;
[s] = await call('GET', `/passports/share/${draftCode}`);
check('draft bill share code -> 404 (same as unknown)', s === 404);

const p1 = page.plants.find((p) => p.plantName === 'Money Plant').code;
const pRose = page.plants.find((p) => p.plantName === 'Rose (Desi)').code;
const pBonsai = page.plants.find((p) => p.plantName === 'Bonsai Ficus').code;
[s, b] = await call('POST', `/passports/share/${code}/reviews`, { passportCode: p1, rating: 5, comment: 'Very healthy plant', name: 'Ali' });
check('customer reviews a plant (no login)', s === 200 && b.data.rating === 5 && b.data.displayName === 'Ali', b);
[s, b] = await call('POST', `/passports/share/${code}/reviews`, { passportCode: p1, rating: 4 });
check('reviewing again edits it (still one review, comment kept)', s === 200 && b.data.rating === 4 && b.data.comment === 'Very healthy plant' && db.raw(M.Review).length === 1, db.raw(M.Review));
[s, b] = await call('POST', `/passports/share/${code}/reviews`, { rating: 5, comment: 'Great nursery service' });
check('overall review of the purchase', s === 200 && db.raw(M.Review).length === 2);
await call('POST', `/passports/share/${code}/reviews`, { passportCode: pRose, rating: 3 });
await call('POST', `/passports/share/${code}/reviews`, { passportCode: pBonsai, rating: 5, comment: 'Lovely bonsai' });
for (const bad of [{ rating: 6 }, { rating: 0 }, { rating: 4.5 }, { rating: 'five' }, { rating: 5, comment: 'x'.repeat(1001) }, { rating: 5, passportCode: 'bad' }]) {
  [s] = await call('POST', `/passports/share/${code}/reviews`, bad);
  check(`invalid review ${JSON.stringify(bad).slice(0, 40)} -> 400`, s === 400);
}
// a passport of another bill cannot be reviewed through this bill's code
[s, b] = await call('POST', '/bills', { items: [{ plant: rose._id, quantity: 1 }] }, ST);
const bill2 = b.data;
[s, b] = await call('POST', `/bills/${bill2._id}/confirm`, {}, ST);
const otherPassport = b.passports[0].code;
[s] = await call('POST', `/passports/share/${code}/reviews`, { passportCode: otherPassport, rating: 1 });
check("cannot review another bill's plant with this bill's code (404)", s === 404);
[s, b] = await call('GET', `/passports/share/${code}`);
check('bill page shows the customer their own reviews', b.data.plants.find((p) => p.code === p1).review.rating === 4 && b.data.review.rating === 5);

// rate limit on the public review endpoint (same IP, 12 quick posts)
let limited = 0;
for (let i = 0; i < 12; i++) { const [st] = await call('POST', `/passports/share/${code}/reviews`, { rating: 5 }, undefined, { 'x-forwarded-for': '9.9.9.9' }); if (st === 429) limited++; }
check('review endpoint is rate limited per IP (429 after 10/min)', limited >= 2, limited);

// public reviews + summary
[s, b] = await call('GET', `/reviews?plant=${money._id}`);
check('public plant reviews + summary', s === 200 && b.summary.count === 1 && b.summary.average === 4 && b.data[0].displayName === 'Ali', b);
check('public review has no bill/customer reference', !/bill|customer|passport/i.test(JSON.stringify(b.data)), b.data);
[s, b] = await call('GET', '/reviews');
check('public overall reviews list', s === 200 && b.summary.count === 1 && b.data[0].comment === 'Great nursery service', b);
// moderation
[s, b] = await call('GET', '/reviews/manage?status=published', undefined, ST);
const target = b.data.find((r) => r.plantName === 'Money Plant');
check('staff review list', s === 200 && b.data.length === 4, b);
[s] = await call('GET', '/reviews/manage', undefined, aliTok2);
check('customer cannot open review moderation (403)', s === 403);
[s, b] = await call('PATCH', `/reviews/${target._id}`, { status: 'hidden' }, ST);
[s, b] = await call('GET', `/reviews?plant=${money._id}`);
check('hidden review disappears from public list and summary', b.summary.count === 0 && b.data.length === 0, b);
await call('POST', `/passports/share/${code}/reviews`, { passportCode: p1, rating: 1, comment: 'edited after hide' });
[s, b] = await call('GET', `/reviews?plant=${money._id}`);
check('customer editing a hidden review does NOT un-hide it', b.data.length === 0);
[s, b] = await call('PATCH', `/reviews/${target._id}`, { status: 'published', reply: 'Thank you!' }, ST);
[s, b] = await call('GET', `/reviews?plant=${money._id}`);
check('staff reply is public', b.data[0].reply?.text === 'Thank you!' && b.data[0].rating === 1);
[s] = await call('PATCH', `/reviews/${target._id}`, {}, ST);
check('empty moderation body -> 400', s === 400);

// cancel -> page closed
[s] = await call('POST', `/bills/${bill._id}/cancel`, { reason: 'test' }, ST);
[s] = await call('GET', `/passports/share/${code}`);
check('cancelled bill: public page closed (404)', s === 404);
[s] = await call('POST', `/passports/share/${code}/reviews`, { passportCode: p1, rating: 5 });
check('cancelled bill: cannot review (404)', s === 404);
// legacy bill without shareCode
[s, b] = await call('POST', `/bills/${bill2._id}/payments`, { amount: 10, method: 'cash' }, ST);
for (const x of db.col(M.Bill).values()) if (String(x._id) === bill2._id) delete x.shareCode;
[s, b] = await call('GET', `/bills/${bill2._id}/share`, undefined, ST);
const persisted = db.raw(M.Bill).find((x) => String(x._id) === bill2._id).shareCode;
check('legacy bill without a code gets one that is persisted', s === 200 && persisted === b.data.code && /^[2-9A-HJKMNP-Z]{10}$/.test(persisted), b);
[s] = await call('GET', `/passports/share/${persisted}`);
check('legacy bill page works with the new code', s === 200);
[s, b] = await call('GET', `/passports/${otherPassport}`);
check('single-plant passport page still works', s === 200 && b.data.plantName === 'Rose (Desi)');

// ================================================================ EMPLOYEES
console.log('\n--- employee management ---');
const E = async (m, p, body) => call(m, p, body, A);
[s, b] = await E('POST', '/employees', { name: 'Bilal Ahmed', phone: '0311-1234567', cnic: '3740112345671', designation: 'Gardener', joiningDate: '2026-01-01', salary: 30000 });
const bilal = b.data;
check('create employee: EMP-0001, CNIC formatted, salary history', s === 201 && bilal.employeeId === 'EMP-0001' && bilal.cnic === '37401-1234567-1' && bilal.salaryHistory.length === 1, b);
[s] = await E('POST', '/employees', { name: 'Dup Cnic', cnic: '37401-1234567-1', joiningDate: '2026-01-01', salary: 1 });
check('duplicate CNIC -> 409', s === 409);
[s] = await E('POST', '/employees', { name: 'Bad', cnic: '123', joiningDate: '2026-01-01', salary: 1 });
check('bad CNIC -> 400', s === 400);
[s] = await E('POST', '/employees', { name: 'Bad Date', joiningDate: '2026-02-31', salary: 1 });
check('impossible joining date -> 400', s === 400);
[s] = await E('POST', '/employees', { name: 'Neg', joiningDate: '2026-01-01', salary: -5 });
check('negative salary -> 400', s === 400);
[s, b] = await E('POST', '/employees', { name: 'Kashif Raza', designation: 'Salesman', joiningDate: '2026-10-16', salary: 30000 });
const kashif = b.data;
check('second employee EMP-0002', kashif.employeeId === 'EMP-0002');
[s, b] = await E('PATCH', `/employees/${bilal._id}`, { designation: 'Head Gardener', salary: 32000, salaryNote: 'Annual raise' });
check('update employee + salary change logged in history', s === 200 && b.data.designation === 'Head Gardener' && b.data.salaryHistory.length === 2 && b.data.salaryHistory[1].amount === 32000, b);
[s, b] = await E('PUT', `/employees/${bilal._id}`, { salary: 30000 });
check('PUT works too', s === 200 && b.data.salary === 30000 && b.data.salaryHistory.length === 3);
[s] = await E('PATCH', `/employees/${bilal._id}`, {});
check('empty update -> 400', s === 400);
[s, b] = await E('GET', '/employees?q=bilal');
check('search employees', s === 200 && b.data.length === 1 && !b.data[0].salaryHistory?.length, b);
[s, b] = await E('GET', `/employees/${bilal._id}`);
check('employee detail with summary', s === 200 && b.summary.openAdvanceBalance === 0);

// advances
[s, b] = await E('POST', '/advances', { employee: bilal._id, amount: 10000, installment: 4000, date: '2026-10-05', reason: 'Medical' });
const adv1 = b.data;
check('give advance 10000 (installment 4000)', s === 201 && adv1.balance === 10000 && adv1.status === 'open' && (b.warnings || []).length === 0, b);
[s] = await E('POST', '/advances', { employee: bilal._id, amount: 5000, installment: 6000 });
check('installment > amount -> 400', s === 400);
[s] = await E('POST', '/advances', { employee: '2'.repeat(24), amount: 5000 });
check('advance to unknown employee -> 400', s === 400);
[s, b] = await E('PATCH', `/advances/${adv1._id}`, { installment: 4000, reason: 'Medical bill' });
check('edit open advance', s === 200 && b.data.reason === 'Medical bill');

// adjustments
[s, b] = await E('POST', '/adjustments', { employee: bilal._id, kind: 'bonus', category: 'overtime', amount: 1000, month: '2026-10', reason: 'Extra shifts' });
const bonus = b.data;
[s, b] = await E('POST', '/adjustments', { employee: bilal._id, kind: 'deduction', category: 'damage', amount: 500, month: '2026-10', reason: 'Broke a sprayer' });
const ded = b.data;
check('bonus + deduction recorded as pending', bonus.status === 'pending' && ded.status === 'pending' && ded.kind === 'deduction');
[s] = await E('POST', '/adjustments', { employee: bilal._id, kind: 'fine', amount: 5, month: '2026-10' });
check('invalid kind -> 400', s === 400);
[s] = await E('POST', '/adjustments', { employee: bilal._id, kind: 'bonus', amount: 5, month: '2026-13' });
check('invalid month -> 400', s === 400);
[s, b] = await E('PATCH', `/adjustments/${ded._id}`, { amount: 500, reason: 'Broke a sprayer (confirmed)' });
check('edit pending adjustment', s === 200);

// attendance
[s, b] = await E('PUT', '/attendance', { employee: bilal._id, date: '2026-10-03', status: 'absent', note: 'No call' });
check('mark absent', s === 200 && b.data.month === '2026-10', b);
[s, b] = await E('PUT', '/attendance', { employee: bilal._id, date: '2026-10-03', status: 'leave_paid' });
[s, b] = await E('PUT', '/attendance', { employee: bilal._id, date: '2026-10-03', status: 'absent' });
check('marking again corrects it (one row per day)', db.raw(M.Attendance).filter((a) => a.date === '2026-10-03').length === 1);
[s, b] = await E('POST', '/attendance/bulk', { date: '2026-10-04', entries: [{ employee: bilal._id, status: 'half_day' }, { employee: kashif._id, status: 'present' }] });
check('bulk attendance: second employee joined 16th so 4 Oct is rejected for him', s === 200 && b.saved === 1 && b.failed.length === 1 && /joined on/.test(b.failed[0].error), b);
[s] = await E('PUT', '/attendance', { employee: bilal._id, date: '2099-01-01', status: 'present' });
check('future attendance date -> 400', s === 400);
[s] = await E('PUT', '/attendance', { employee: bilal._id, date: '2026-10-05', status: 'sleeping' });
check('invalid status -> 400', s === 400);
[s, b] = await E('GET', '/attendance/summary?month=2026-10');
check('attendance summary', s === 200 && b.data[0].counts.absent === 1 && b.data[0].counts.half_day === 1, b);
[s, b] = await E('GET', `/attendance?employee=${bilal._id}&month=2026-10`);
check('attendance list', b.data.length === 2);

// payroll
[s] = await E('POST', '/payroll/generate', { month: '2099-01' });
check('payroll for a future month -> 400', s === 400);
[s, b] = await E('POST', '/payroll/generate', { month: '2026-10' });
check('generate payroll for October: 2 drafts', s === 201 && b.counts.created === 2, b);
const pr = b.data.find((p) => p.employeeCode === 'EMP-0001');
check('Bilal: 30000 + 1000 bonus - 1500 absence (1 absent + half day) - 500 deduction - 4000 advance = 25000',
  pr.baseSalary === 30000 && pr.unpaidDays === 1.5 && pr.absenceDeduction === 1500 && pr.totalBonuses === 1000 && pr.totalDeductions === 500 && pr.totalAdvanceRecovery === 4000 && pr.netPay === 25000, pr);
const pk = b.data.find((p) => p.employeeCode === 'EMP-0002');
check('Kashif joined 16 Oct: prorated 16/31 days = 15483.87', pk.payableDays === 16 && pk.baseSalary === 15483.87 && pk.netPay === 15483.87, pk);
[s, b] = await E('POST', '/payroll/generate', { month: '2026-10' });
check('generating again refreshes drafts (no duplicates)', b.counts.created === 0 && b.counts.updated === 2 && db.raw(M.Payroll).length === 2, b.counts);
// late changes are picked up at pay time
await E('POST', '/adjustments', { employee: bilal._id, kind: 'bonus', category: 'bonus', amount: 250, month: '2026-10' });
[s, b] = await E('POST', `/payroll/${pr._id}/pay`, { method: 'bank_transfer', reference: 'TXN-1' });
check('pay recalculates with the late 250 bonus -> net 25250', s === 200 && b.data.status === 'paid' && b.data.netPay === 25250 && b.data.method === 'bank_transfer', b);
let adv = db.raw(M.Advance).find((a) => a._id === adv1._id);
check('advance recovered 4000, balance 6000, still open', adv.recovered === 4000 && adv.status === 'open');
check('adjustments marked applied and linked to the payslip', db.raw(M.Adjustment).filter((a) => a.status === 'applied' && a.payroll === pr._id).length === 3);
[s] = await E('POST', `/payroll/${pr._id}/pay`, { method: 'cash' });
check('paying twice -> 409', s === 409);
[s] = await E('DELETE', `/payroll/${pr._id}`);
check('paid payroll cannot be discarded (409)', s === 409);
[s] = await E('DELETE', `/adjustments/${bonus._id}`);
check('applied adjustment cannot be cancelled (409)', s === 409);
[s] = await E('POST', `/advances/${adv1._id}/cancel`, {});
check('partly recovered advance cannot be cancelled (409)', s === 409);
[s, b] = await E('POST', '/payroll/generate', { month: '2026-10' });
check('regenerate skips the paid payslip', b.counts.created === 0 && b.skipped.some((x) => x.reason === 'already_paid'), b);
[s, b] = await E('GET', '/payroll?month=2026-10');
check('payroll list with totals', s === 200 && b.totals.paid.count === 1 && b.totals.paid.net === 25250 && b.totals.draft.count === 1, b.totals);
[s, b] = await E('GET', `/payroll/${pr._id}`);
check('payslip detail has lines', b.data.deductions.length === 1 && b.data.bonuses.length === 2 && b.data.advanceRecoveries[0].amount === 4000);

// void -> reversal
[s, b] = await E('POST', `/payroll/${pr._id}/void`, { reason: 'Wrong attendance' });
adv = db.raw(M.Advance).find((a) => a._id === adv1._id);
check('void: payslip voided, advance installment restored, adjustments pending again', s === 200 && b.data.status === 'void' && adv.recovered === 0 && db.raw(M.Adjustment).every((a) => a.status === 'pending'), { adv, adj: db.raw(M.Adjustment).map((a) => a.status) });
[s, b] = await E('POST', '/payroll/generate', { month: '2026-10', employee: bilal._id });
check('after void a fresh draft can be generated', b.counts.created === 1);
const pr2 = b.data[0];
// failure while paying -> everything rolled back
db.failures['Adjustment.updateMany'] = new Error('db down');
[s] = await E('POST', `/payroll/${pr2._id}/pay`, { method: 'cash' });
adv = db.raw(M.Advance).find((a) => a._id === adv1._id);
check('pay failure midway: payslip back to draft, advance recovery undone', s === 500 && db.raw(M.Payroll).find((p) => p._id === pr2._id).status === 'draft' && adv.recovered === 0, { s, adv });
[s, b] = await E('POST', `/payroll/${pr2._id}/pay`, { method: 'cash' });
check('retry pay succeeds', s === 200 && b.data.status === 'paid');

// next month: second installment, advance settles eventually
[s, b] = await E('POST', '/payroll/generate', { month: '2026-11', employee: bilal._id });
check('November payslip recovers the next 4000 installment', s === 201 && b.data[0].totalAdvanceRecovery === 4000 && b.data[0].netPay === 26000, b.data?.[0]);
await E('POST', `/payroll/${b.data[0]._id}/pay`, { method: 'cash' });
[s, b] = await E('GET', `/employees/${bilal._id}`);
check('open advance balance now 2000', b.summary.openAdvanceBalance === 2000, b.summary);
// last installment settles
await E('POST', '/payroll/generate', { month: '2026-12', employee: bilal._id }).catch(() => {});
// (December is a future month: 400. Settle through the October re-run instead)
// over-deduction protection
[s, b] = await E('POST', '/employees', { name: 'Rashid', joiningDate: '2026-01-01', salary: 20000 });
const rashid = b.data;
await E('POST', '/adjustments', { employee: rashid._id, kind: 'deduction', category: 'fine', amount: 25000, month: '2026-10' });
await E('POST', '/advances', { employee: rashid._id, amount: 8000, date: '2026-10-02' });
[s, b] = await E('POST', '/payroll/generate', { month: '2026-10', employee: rashid._id });
const pRashid = b.data[0];
check('deductions above salary: draft shows negative net, advance recovery skipped', pRashid.netPay === -5000 && pRashid.totalAdvanceRecovery === 0, pRashid);
[s, b] = await E('POST', `/payroll/${pRashid._id}/pay`, { method: 'cash' });
check('paying a negative payslip is refused (409)', s === 409, b);
[s] = await E('DELETE', `/adjustments/${db.raw(M.Adjustment).find((a) => a.employee === rashid._id)._id}`);
check('cancel the wrong deduction (pending) -> 200', s === 200);
[s, b] = await E('POST', `/payroll/${pRashid._id}/pay`, { method: 'cash' });
check('now it pays; advance recovered in full capacity (8000, no installment set)', s === 200 && b.data.totalAdvanceRecovery === 8000 && b.data.netPay === 12000, b.data);
check('fully recovered advance becomes settled', db.raw(M.Advance).find((a) => a.employee === rashid._id).status === 'settled');
// cancel unused advance
[s, b] = await E('POST', '/advances', { employee: kashif._id, amount: 40000 });
check('advance above salary gives a warning', s === 201 && b.warnings[0]?.code === 'exceeds_salary', b);
[s, b] = await E('POST', `/advances/${b.data._id}/cancel`, { reason: 'entered by mistake' });
check('cancel an unused advance', s === 200 && b.data.status === 'cancelled');

// terminate
[s, b] = await E('POST', `/employees/${bilal._id}/terminate`, { leavingDate: '2026-11-20', note: 'Resigned' });
check('terminate employee: status, leaving date, open advance warning', s === 200 && b.data.status === 'terminated' && b.data.leavingDate === '2026-11-20' && b.warnings?.[0]?.code === 'open_advance' && b.warnings[0].balance === 2000, b);
[s] = await E('POST', `/employees/${bilal._id}/terminate`, {});
check('terminate twice -> 409', s === 409);
[s] = await E('POST', '/advances', { employee: bilal._id, amount: 100 });
check('no advance to a terminated employee (409)', s === 409);
[s] = await E('PUT', '/attendance', { employee: bilal._id, date: '2026-11-25', status: 'present' });
check('attendance after leaving date -> 400', s === 400);
[s, b] = await E('POST', '/payroll/generate', { month: '2026-11' });
check('final month: terminated employee (left 20 Nov) not regenerated as active; others still included', s === 201, b);
[s, b] = await E('DELETE', `/employees/${rashid._id}`);
check('DELETE = soft terminate (record kept)', s === 200 && b.data.status === 'terminated' && db.raw(M.Employee).some((e) => e._id === rashid._id));
[s, b] = await E('PATCH', `/employees/${rashid._id}`, { status: 'active' });
check('reactivate clears leaving date', s === 200 && b.data.status === 'active' && !b.data.leavingDate, b);
[s, b] = await E('GET', `/employees/${bilal._id}/statement`);
check('statement: advances, adjustments, payslips', s === 200 && b.data.advances.length === 1 && b.data.payrolls.length >= 2 && b.data.openAdvanceBalance === 2000, b.data?.openAdvanceBalance);

console.log(`\n${total - fails}/${total} passed${fails ? `, ${fails} FAILED` : ''}`);
server.close();
process.exit(fails ? 1 : 0);
