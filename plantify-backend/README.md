# Plantify Backend

Shared REST API for the Plantify.pk **admin desktop app**, **website** and **mobile app**.

**Stack:** Node.js (ES modules), Express, MongoDB (Mongoose), Zod, JWT.

> Full API reference, Postman setup and test flows: [docs/API.md](docs/API.md)
> Hinglish versions of the docs: [docs/hinglish](docs/hinglish)

## Table of contents

- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Roles](#roles)
- [Endpoints](#endpoints)
- [Data model: Plant, Condition, Inventory](#data-model-plant-condition-inventory)
- [ML labels and the detection flow](#ml-labels-and-the-detection-flow)
- [Billing](#billing)
- [Plant Passport](#plant-passport)
- [Adding a new module](#adding-a-new-module)
- [Roadmap](#roadmap)

## Getting started

```bash
npm install
cp .env.example .env      # then set MONGODB_URI and JWT_SECRET
npm run seed:reset        # admin user, sections, conditions, plants (with ML labels), inventory
npm run dev               # http://localhost:5000/api/health
```

After seeding, sign in with `admin@plantify.pk` / `Admin@12345` (configurable through `SEED_ADMIN_*` in `.env`). **Change this password in production.**

> **Upgrading from an older seed?** The Plant model changed (`care` replaces `careInfo`, plus new fields). Run `npm run seed:reset` once. It clears and recreates sections, plants, conditions and inventory (users are left untouched). The regular `npm run seed` is safe to re-run and does not create duplicates.

### Scripts

| Script | Purpose |
|---|---|
| `npm start` | Start the server |
| `npm run dev` | Start with auto-reload (nodemon) |
| `npm run seed` | Idempotent seed |
| `npm run seed:reset` | Wipe catalog data and re-seed (users are kept) |
| `npm test` | 160 end-to-end checks against an in-memory database (no MongoDB needed) |
| `npm run check-labels -- labels.json` | Compare ML model class names with the database |

### Environment variables

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Environment |
| `PORT` | `5000` | Server port |
| `MONGODB_URI` | required | MongoDB connection string |
| `JWT_SECRET` | required, 32+ chars | Token signing secret |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CLIENT_ORIGINS` | `http://localhost:5173` | Comma-separated CORS origins |
| `PUBLIC_PASSPORT_URL` | `http://localhost:5173/p/` | Base URL encoded in passport QR codes |
| `PASSPORT_INDIVIDUAL_MAX` | `10` | Above this quantity a batch passport is issued |
| `DETECTION_MIN_CONFIDENCE` | `0.6` | Minimum confidence for a detection to be accepted |
| `SEED_ADMIN_*` | see `.env.example` | Seed admin credentials |

## Project structure

```
src/
  config/        environment validation, database connection
  models/        User, Plant, Condition, Section, Inventory, Customer, Counter, Bill, Passport, Review,
                 Employee, Advance, Adjustment, Attendance, Payroll, Branch, Faq, Supplier, Purchase,
                 SupplierPayment, Order, Vehicle, Carriage, Product, Subscriber
  services/      availability, billing, numbering, stock, billFlow, passports, orderFlow, payroll, mailer
  controllers/   request handlers
  routes/        route definitions + Zod validation
  middleware/    auth (JWT + roles), validate, error handler
  utils/         ApiError, asyncHandler, pagination, labels, phone, passportCode
  scripts/       seed.js, seedData.js, checkLabels.js
  app.js         Express app
  server.js      entry point
public/        map.html + map.js (live branch map, served at /map)
docs/
  API.md         full API reference and testing guide
```

## Roles

| Role | Permissions |
|---|---|
| `admin` | Everything, including staff accounts and deletions |
| `staff` | Create/update plants, sections, inventory, customers, bills and passports |
| `customer` | Register/login, browse the public catalog |

Public `POST /api/auth/register` always creates a `customer`. Admin and staff accounts are created only through `POST /api/auth/staff` (admin token required).

## Endpoints

Auth header: `Authorization: Bearer <token>`

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | public |
| POST | `/api/auth/register` | public |
| POST | `/api/auth/login` | public |
| GET | `/api/auth/me` | authenticated |
| POST | `/api/auth/staff` | admin |
| GET | `/api/plants?q=&category=&minPrice=&maxPrice=&page=&limit=` | public |
| GET | `/api/plants/:id` | public |
| POST / PATCH | `/api/plants`, `/api/plants/:id` | admin, staff |
| DELETE | `/api/plants/:id` (soft delete) | admin |
| GET | `/api/conditions?type=&q=`, `/api/conditions/:id` | public (active only) |
| POST / PATCH | `/api/conditions`, `/api/conditions/:id` | admin, staff |
| DELETE | `/api/conditions/:id` (409 if used by a plant) | admin |
| POST | `/api/detections/resolve` body `{ "label", "confidence" }` | public |
| GET | `/api/customers?q=&type=&includeInactive=` | admin, staff |
| POST / PATCH | `/api/customers`, `/api/customers/:id` | admin, staff |
| DELETE | `/api/customers/:id` (soft delete) | admin |
| POST | `/api/bills` (bill or quotation, created as draft) | admin, staff |
| GET | `/api/bills?type=&status=&customer=&q=&from=&to=` | admin, staff |
| GET | `/api/bills/:id`, `/api/bills/number/PL-2026-0007` | admin, staff |
| PATCH | `/api/bills/:id` (draft only) | admin, staff |
| POST | `/api/bills/:id/confirm` body `{ "payment"? }` | admin, staff |
| POST | `/api/bills/:id/payments` | admin, staff |
| POST | `/api/bills/:id/convert` (quotation to draft bill) | admin, staff |
| POST | `/api/bills/:id/cancel` | admin, staff |
| GET | `/api/bills/:id/passports?qr=true` | admin, staff |
| POST | `/api/bills/:id/passports` (issue any missing passports) | admin, staff |
| GET | `/api/passports/:code` (QR scan, e.g. `PP-7K4M-9QXE`) | **public** |
| GET | `/api/passports/bill/:number` | **public**, strict rate limit |
| GET | `/api/passports?q=&status=&bill=` | admin, staff |
| GET | `/api/passports/:code/details` | admin, staff |
| GET | `/api/passports/:code/qr` (PNG) | admin, staff |
| POST | `/api/passports/:code/history` | admin, staff |
| GET / POST / PATCH | `/api/sections` | admin, staff |
| DELETE | `/api/sections/:id` | admin |
| GET | `/api/inventory?plant=&section=&lowStock=true` | admin, staff |
| POST | `/api/inventory` | admin, staff |
| PATCH | `/api/inventory/:id` | admin, staff |
| PATCH | `/api/inventory/:id/adjust` body `{ "delta": -3 }` | admin, staff |
| DELETE | `/api/inventory/:id` | admin |
| POST / GET | `/api/orders`, `/api/orders/mine`, `/api/orders/mine/:id`, `/api/orders/mine/:id/cancel` | customer |
| GET / POST | `/api/orders`, `/api/orders/:id/{confirm,pack,dispatch,deliver,cancel,return,payments}` | admin, staff |
| GET | `/api/faqs`, `/api/branches`, `/api/branches/map` (GeoJSON), `/api/branches/nearest`, page `/map` | public |
| POST / PATCH / DELETE | `/api/faqs`, `/api/branches` | staff (FAQs), admin (branches) |
| * | `/api/suppliers`, `/api/purchases`, `/api/supplier-payments` (supplier ledger) | admin |
| * | `/api/vehicles`, `/api/carriages` (plant transport) | admin, staff |
| GET | `/api/products`, `/api/products/:id` (kits, fertilizers, pots ...) | public |
| POST / PATCH / DELETE | `/api/products`, `/api/products/:id/stock` | staff |
| POST | `/api/subscriptions` (+ `/confirm`, `/unsubscribe`): "new in stock" e-mails, double opt-in | public |

Full details for these (and everything else) are in `docs/API.md` (sections 16 and 17).

Response envelope: `{ "success": true, "data": ..., "meta"?: ... }`. Errors: `{ "success": false, "message": "...", "details"?: ... }`.

## Data model: Plant, Condition, Inventory

The catalog is split into three independent layers because a plant detected by the ML model may not be in the nursery's stock.

| Collection | Purpose |
|---|---|
| **Plant** | Knowledge base: name, care profile, routine, common conditions, ML labels. Exists whether or not the nursery stocks it. `isSellable: false` makes it information-only (no price required). |
| **Condition** | A disease or problem (`pest_damage`, `yellowing`, `leaf_scorch`, ...): symptoms, causes, treatment, prevention. One condition can apply to many plants. |
| **Inventory** | Stock rows: plant + section + quantity. Total stock is always derived from here. |

## ML labels and the detection flow

Each plant stores the exact class names of the classifier in `mlClasses`:

```json
"mlClasses": [
  { "label": "money_plant_healthy",     "condition": null },
  { "label": "money_plant_pest_damage", "condition": "<Condition _id>" }
]
```

- `condition: null` means **healthy**.
- Labels are normalized automatically (`"Money-Plant Healthy"` becomes `money_plant_healthy`).
- A label can belong to only one plant (enforced by a partial unique index).
- Keep the model's spelling exactly (for example `draecena_makai_patta_healthy`), otherwise the label will not match.

**Verifying labels** (after training, export the class names, e.g. `json.dump(class_names, open('labels.json', 'w'))`):

```bash
npm run check-labels -- labels.json
```

The script reports model labels that are **missing** in the database and database labels that the model does not know (usually a spelling difference).

### `POST /api/detections/resolve`

The client sends the model's label and confidence. The response always contains a `status`:

| Status | Meaning | Suggested client behavior |
|---|---|---|
| `identified` | Plant found | Show `plant` (care), `detected.condition` (null = healthy), `careRoutine`, `availability`, `alternatives` |
| `low_confidence` | Confidence below `DETECTION_MIN_CONFIDENCE` | Ask for a clearer photo |
| `not_plant` | The image contains no plant | Show "no plant detected" |
| `unknown_label` | Model recognized it, but it is not in the database | Show "recognized, details not available yet" (a warning is logged) |

When `availability.canBuy` is false (out of stock or `isSellable: false`), `alternatives` lists available plants from the same category.

Plant list/detail responses include `stockStatus` (`in_stock`, `low_stock`, `out_of_stock`). Exact quantities are visible to staff only, and customers never see `mlClasses`.

## Billing

- **Bill numbers:** `PL-2026-0001` (bill) and `QT-2026-0001` (quotation). Each type and year has its own atomic counter; the year is computed in Pakistan time.
- **Customer is optional.** A walk-in who gives no details gets a bill without a customer; the bill number is their identity.
- **Three kinds of line items:**
  1. Catalog plant: `{ plant, quantity, section?, unitPrice?, affectsStock? }`. Name and price are snapshotted; `unitPrice` records a negotiated rate. If the catalog has no price, `unitPrice` is required.
  2. Plant not in the catalog: `{ "kind": "other_plant", name, unitPrice, quantity }`. Tracked on the bill and in records, but never deducts stock.
  3. Custom item (pot, fertilizer, service): `{ name, unitPrice, quantity }`. No stock, no passport.
- **Bills are never blocked by stock.** If stock is missing or insufficient the bill is still created and the response contains `warnings` (`no_stock` / `insufficient_stock`). On confirm, stock is deducted only when the full quantity is available. Set `affectsStock: false` to disable deduction for a line.
- **Totals are computed on the server:** `subtotal`, `discountAmount` (amount or percent, never above the subtotal), `deliveryCharge`, `total`. Totals and numbers sent by the client are ignored.
- **Status flow:** `draft` -> `confirmed` -> `paid` (or `cancelled`). Quotation: `draft` -> `converted` (or `cancelled`). Bills are never deleted; they are cancelled and kept as a financial record.
- **Editing:** drafts only. The update is conditional, so if someone confirms the bill in the meantime the edit is rejected with 409.

### Confirm

`POST /api/bills/:id/confirm` atomically claims the bill (two users cannot confirm it simultaneously) and then deducts stock for each catalog-plant line.

- Each inventory row is updated with a conditional atomic operation (`quantity >= take`), so stock never goes negative even when two bills are sold concurrently.
- If `section` is given, stock is taken from that section; otherwise from wherever stock exists (largest first), spanning several sections if needed.
- **If the full quantity is not available, nothing is deducted for that line** (no partial deduction). The bill is still confirmed; the response `stock` array reports a per-line result (`deducted`, or `reason`: `no_stock` / `insufficient_stock` / `not_tracked`) and the line stores a `stockNote`.
- The exact deductions are stored in `items[].stockDeductions`, so a cancel restores precisely what was taken.
- On a database error mid-way, deducted stock is restored and the bill returns to `draft`. This is compensation-based rollback; MongoDB transactions can be added later on Atlas.

### Payments

- `amount > 0` and never more than the remaining `balance`. When the balance reaches zero the status becomes `paid` and `paidAt` is set.
- Compare-and-swap updates keep totals correct when payments arrive concurrently. Decimal arithmetic is rounded safely.
- Virtuals on the bill: `balance` and `paymentStatus` (`unpaid` / `partial` / `paid`).
- Methods: `cash`, `bank_transfer`, `easypaisa`, `jazzcash`, `cheque`, `card`, `other`.
- Send `payment` with `confirm` to confirm and take the first payment in a single call.

### Quotation to bill

`POST /api/bills/:id/convert` marks the quotation `converted` and creates a new `PL-` bill in `draft`. Lines, quoted rates, discount and delivery charge are preserved, and the bill is linked through `fromQuotation` / `quotationNumber`.

### Cancel

- `draft` / quotation: cancelled directly.
- `confirmed` / `paid`: stock returns to the exact sections it was taken from, `stockRestoredAt` is set, passports are voided, and if money was received `refundDue` records the amount to return (the payment history is kept).
- A second cancel returns 409, so stock is never restored twice.
- **Not public:** every `/api/bills` route is staff-only.

## Plant Passport

A digital passport for every plant sold. **It is issued automatically when a bill is confirmed**; the confirm response includes `passports` (code + URL) to print on the bill with a QR code.

- **Plant ID:** `PP-7K4M-9QXE`. Random (8 characters, excluding `0/O/1/I/L`), so it cannot be guessed, and unrelated to the sequential bill number. Hand-typed input is tolerated (`pp 7k4m 9qxe`).
- **QR code** encodes `PUBLIC_PASSPORT_URL` + code.
- **Which lines:** catalog plants and out-of-catalog plants (`other_plant`); custom items are excluded. Stock deduction does not matter: a sold plant is tracked.
- **How many:** up to `PASSPORT_INDIVIDUAL_MAX` (default 10) gives one passport per plant; above that, one **batch** passport for the whole line (with `quantity`).
- **Safe to re-run:** `POST /api/bills/:id/passports` only creates what is missing. If passport issuing fails during confirm, the confirm still succeeds (`passportError`) and can be recovered with this endpoint.
- **Void on cancel:** cancelling a bill voids its passports; the public page then shows only "no longer valid".

### What the public page exposes (and never exposes)

- **Exposed:** plant name, live care profile and routine from the catalog, common conditions, history (sale, diagnosis, maintenance, public notes), health summary, and the bill number as a reference only.
- **Never exposed:** customer name/phone/address, price, discount, payments, staff names or ids, notes marked `isPublic: false`, internal catalog fields (`mlClasses`, `isSellable`).
- Customers who give no details are identified by bill number alone: entering it on the website returns their plant codes (`GET /api/passports/bill/PL-2026-0007`). To make enumeration of sequential numbers expensive, this route is limited to 15 requests/minute and returns an identical 404 for draft, cancelled and unknown bills. A short secret code on the bill can be added later if needed.

### History

Staff add `diagnosis` (with a condition and ML `confidence`), `maintenance` or `note` entries through `POST /api/passports/:code/history`. Entries with `isPublic: false` are visible to staff only. `sale` entries are created only by the system.

## Accounts, reviews and employees (update 2)

- **Auth:** e-mail verification, forgot/reset/change password, lockout after repeated failures. In development, mails are printed to the console unless `SMTP_HOST` is set.
- **One QR per bill:** the QR on the bill opens the passports of every plant on it (`/passports/share/:shareCode`); customers can rate and review each plant and the purchase there. Staff moderate under `/reviews/manage`.
- **Employees (admin only):** employees, advances, bonuses/deductions, attendance and monthly payroll with automatic recovery of advances from salary.
- Details: [docs/API.md, section 16](docs/API.md).

## Adding a new module

1. `models/X.js`
2. `controllers/x.controller.js`
3. `routes/x.routes.js` (Zod schema + `protect` / `authorize`)
4. Mount it in `routes/index.js`: `router.use('/x', xRoutes)`

## Roadmap

- Image upload (Cloudinary) and integration of the ML service (FastAPI) with `/detections/resolve`
- Passport: owner claim / "My Plants" after login, ownership transfer, customer-side diagnosis upload
- Supplier and ledger entries (seed company running account)
- Campaigns (map tracking)
- Irrigation endpoints (device token for ESP32)
- MongoDB transactions on Atlas
