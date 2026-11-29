# Plantify Backend: API Reference and Testing Guide

This document describes every endpoint implemented so far: requests, responses, business rules, and a complete Postman-based testing procedure.

**Modules:** Auth, Plants (catalog), Conditions, Detections (ML label resolver), Sections, Inventory, Customers, Bills and Quotations (confirm, payments, convert, cancel), Plant Passports (Plant ID + QR).

---

## Table of contents

1. [Fundamentals](#1-fundamentals)
2. [Endpoint summary](#2-endpoint-summary)
3. [Auth](#3-auth)
4. [Plants](#4-plants-catalog)
5. [Conditions](#5-conditions)
6. [Detections](#6-detections-ml-label-resolver)
7. [Sections](#7-sections)
8. [Inventory](#8-inventory)
9. [Customers](#9-customers)
10. [Bills and Quotations](#10-bills-and-quotations)
11. [Plant Passports](#11-plant-passports)
12. [Testing guide (Postman)](#12-testing-guide-postman)
13. [Reference: enums and rules](#13-reference-enums-and-rules)
14. [Troubleshooting](#14-troubleshooting)
15. [Testing status](#15-testing-status)

---

## 1. Fundamentals

### Base URL

```
http://localhost:5000/api
```

All paths in this document are relative to the base URL (`/plants` means `http://localhost:5000/api/plants`).

### Authentication

Send the token returned by login in the header of every protected request:

```
Authorization: Bearer <token>
```

Token lifetime is controlled by `JWT_EXPIRES_IN` (default 7 days).

### Roles

| Role | Permissions |
|---|---|
| `admin` | Everything: staff accounts, deletes/deactivation, all modules |
| `staff` | Plants, sections, inventory, conditions, customers, bills and passports (except deletes) |
| `customer` | Register/login, public catalog and public routes. Staff routes return 403 |
| Guest (no token) | **Public** routes only (marked "public" in the Access column) |

### Response format

Success:

```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 57, "pages": 3 } }
```

`meta` appears on paginated lists only. Some endpoints add extra top-level fields next to `data` (`warnings`, `stock`, `passports`); these are documented per endpoint.

Error:

```json
{ "success": false, "message": "Validation failed", "details": [ { "field": "email", "message": "Invalid email address" } ] }
```

### Status codes

| Code | Meaning |
|---|---|
| 200 / 201 | Success / created |
| 400 | Invalid input (validation) or a business rule violation (for example overpayment, unknown plant) |
| 401 | Missing, invalid or expired token |
| 403 | Role not permitted |
| 404 | Not found |
| 409 | Conflict (duplicate, or the action is not allowed in the current state, such as editing a confirmed bill) |
| 429 | Rate limit exceeded |
| 500 | Server error (`stack` is included in development only) |

### Pagination

List endpoints accept `?page=1&limit=20`. Defaults: `page=1`, `limit=20`; maximum `limit` is 100.

### Rate limits

| Route | Limit |
|---|---|
| `POST /auth/register`, `POST /auth/login` | 30 per 15 minutes |
| `POST /detections/resolve` | 60 per minute |
| `GET /passports/:code` | 120 per minute |
| `GET /passports/bill/:number` | 15 per minute (intentionally strict) |

### IDs

All `_id` values are 24-character hexadecimal MongoDB ObjectIds. Malformed ids return 400 (`Invalid id`).

### Seed data (for testing)

After `npm run seed:reset`:

| Item | Value |
|---|---|
| Admin login | `admin@plantify.pk` / `Admin@12345` |
| Sections | Rose Section, Sunflower Section, Indoor Greenhouse |
| Plants (price, stock) | Money Plant (350, 120), Snake Plant (600, 60), Aloe Vera (300, **4**, low stock), Marigold (80, 300), Kungi Palm (1800, **no stock**), Gull-e-Daudi (150, **no stock**), Song of India (**information only, not sold**), Dracaena Makai Patta (900, 25), Rose (Desi) (250, 200), Sunflower (120, 150) |
| Conditions | `pest_damage`, `yellowing`, `leaf_scorch`, `lower_leaf_drying`, `root_rot`, `fungal_leaf_spot`, `powdery_mildew` |
| Mapped ML labels | `money_plant_healthy`, `money_plant_pest_damage`, `money_plant_yellowing`, `marigold_healthy`, `marigold_leaf_scorch`, `kungi_palm_pest_damage`, `kungi_palm_lower_leaf_drying`, `gull_e_daudi_yellowing`, `song_of_india_green_healthy`, `draecena_makai_patta_healthy` |

---

## 2. Endpoint summary

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | public | Liveness check |
| **Auth** | | | |
| POST | `/auth/register` | public | Create a customer account |
| POST | `/auth/login` | public | Log in, receive a token |
| GET | `/auth/me` | authenticated | Current profile |
| POST | `/auth/staff` | admin | Create a staff/admin account |
| POST | `/auth/verify-email` | public | Verify e-mail with the token from the mail |
| POST | `/auth/resend-verification` | public | Send a new verification mail (uniform answer) |
| POST | `/auth/forgot-password` | public | Send a reset link (uniform answer) |
| POST | `/auth/reset-password` | public | Set a new password with the reset token |
| POST | `/auth/change-password` | authenticated | Change password (returns a fresh token) |
| **Plants** | | | |
| GET | `/plants` | public | Catalog list (search, filters, stock status) |
| GET | `/plants/:id` | public | Full plant detail |
| POST | `/plants` | admin, staff | Create a plant |
| PATCH | `/plants/:id` | admin, staff | Update a plant |
| DELETE | `/plants/:id` | admin | Soft delete (deactivate) |
| **Conditions** | | | |
| GET | `/conditions` | public | List conditions |
| GET | `/conditions/:id` | public | Condition detail |
| POST | `/conditions` | admin, staff | Create a condition |
| PATCH | `/conditions/:id` | admin, staff | Update a condition |
| DELETE | `/conditions/:id` | admin | Delete (409 if used by a plant) |
| **Detections** | | | |
| POST | `/detections/resolve` | public | Map a model label to plant, condition and stock |
| **Sections** | | | |
| GET | `/sections` | admin, staff | List |
| GET | `/sections/:id` | admin, staff | Detail |
| POST | `/sections` | admin, staff | Create |
| PATCH | `/sections/:id` | admin, staff | Update |
| DELETE | `/sections/:id` | admin | Delete (409 if it holds stock) |
| **Inventory** | | | |
| GET | `/inventory` | admin, staff | List (`lowStock` filter) |
| GET | `/inventory/:id` | admin, staff | Detail |
| POST | `/inventory` | admin, staff | Create a plant + section stock row |
| PATCH | `/inventory/:id` | admin, staff | Set quantity / threshold |
| PATCH / PUT | `/inventory/:id` | admin, staff | Set quantity / threshold |
| POST | `/inventory/transfer` | admin, staff | Move stock between two sections |
| PATCH | `/inventory/:id/adjust` | admin, staff | Atomic stock increment/decrement |
| DELETE | `/inventory/:id` | admin | Delete |
| **Customers** | | | |
| GET | `/customers` | admin, staff | List / search (name, phone, company) |
| GET | `/customers/:id` | admin, staff | Detail |
| POST | `/customers` | admin, staff | Create |
| PATCH | `/customers/:id` | admin, staff | Update |
| DELETE | `/customers/:id` | admin | Soft delete |
| **Bills / Quotations** | | | |
| POST | `/bills` | admin, staff | Create a draft bill or quotation |
| GET | `/bills` | admin, staff | List / filter |
| GET | `/bills/:id` | admin, staff | Detail |
| GET | `/bills/number/:number` | admin, staff | Look up by bill number |
| PATCH | `/bills/:id` | admin, staff | Edit a draft |
| POST | `/bills/:id/confirm` | admin, staff | Confirm, deduct stock, issue passports (optional first payment) |
| POST | `/bills/:id/payments` | admin, staff | Record a payment |
| POST | `/bills/:id/convert` | admin, staff | Convert a quotation to a bill |
| POST | `/bills/:id/cancel` | admin, staff | Cancel (restores stock) |
| GET | `/bills/:id/passports` | admin, staff | Plant IDs of a bill (optionally with QR) |
| POST | `/bills/:id/passports` | admin, staff | Issue any missing Plant IDs |
| GET | `/bills/:id/share` | admin, staff | The single bill QR: code, URL, QR data URL |
| GET | `/bills/:id/qr` | admin, staff | The single bill QR as PNG |
| **Passports** | | | |
| GET | `/passports/share/:shareCode` | **public** | Bill QR page: ALL plants of the bill |
| POST | `/passports/share/:shareCode/reviews` | **public** | Customer rating/review (plant or overall) |
| GET | `/passports/:code` | **public** | QR scan page (nothing private) |
| GET | `/passports/bill/:number` | **public** | Plant codes by bill number |
| GET | `/passports` | admin, staff | List / search |
| GET | `/passports/:code/details` | admin, staff | Full internal view |
| GET | `/passports/:code/qr` | admin, staff | QR code PNG |
| POST | `/passports/:code/history` | admin, staff | Add diagnosis / maintenance / note |

---

## 3. Auth

### `GET /health` (public)

```json
{ "success": true, "status": "ok", "uptime": 123.45 }
```

### `POST /auth/register` (public)

Always creates a **customer**; any `role` in the body is ignored.

```json
{ "name": "Ali Khan", "email": "ali@example.com", "password": "Secret@123", "phone": "0300-1234567" }
```

| Field | Rule |
|---|---|
| `name` | 2 to 80 characters |
| `email` | valid email (lowercased) |
| `password` | 8 to 72 characters |
| `phone` | optional, max 20 |

**201:** `{ "success": true, "token": "...", "user": { "_id", "name", "email", "role": "customer", "isActive": true, ... } }` (the password is never returned)
**409:** `Email already registered`

### `POST /auth/login` (public)

```json
{ "email": "admin@plantify.pk", "password": "Admin@12345" }
```

**200:** `{ "success": true, "token": "...", "user": { ... } }`
**401:** `Invalid email or password` (same message for unknown email and wrong password)
**403:** `Account is disabled`

### `GET /auth/me` (authenticated)

**200:** `{ "success": true, "user": { ... } }`

### `POST /auth/staff` (admin only)

```json
{ "name": "Bilal", "email": "bilal@plantify.pk", "password": "Staff@12345", "phone": "0310-0000000", "role": "staff" }
```

`role`: `staff` (default) or `admin`.
**201:** `{ "success": true, "user": { ... } }` | **403** if the caller is not an admin.

---

## 4. Plants (catalog)

A plant is a **knowledge base** entry that exists whether or not the nursery stocks it. Stock lives in Inventory.

### `GET /plants` (public)

| Query | Description |
|---|---|
| `q` | Text search (name, Urdu name, scientific name, local names, tags) |
| `category` | `indoor`, `outdoor`, `flowering`, `succulent`, `palm`, `herb`, `fruit`, `seasonal`, `other` |
| `minPrice`, `maxPrice` | Price range |
| `sellable` | `true` / `false` |
| `page`, `limit` | Pagination |

**200:** `data` is a list of plants, each with `stockStatus`: `in_stock`, `low_stock` or `out_of_stock`.

- **Guests/customers** see active plants only and never see `mlClasses` (the model's internal mapping).
- **Staff** also see inactive plants, `mlClasses` and the exact `stockQuantity`.

Example: `GET /plants?category=indoor&q=money`

### `GET /plants/:id` (public)

Full detail: care, `careRoutine`, `commonConditions` (with full condition details) and `stockStatus`. Staff also get `mlClasses.condition` populated.
**404** if the plant does not exist (or is inactive, for guests).

### `POST /plants` (admin, staff)

Minimum:

```json
{ "name": "Test Plant", "price": 500, "category": "indoor" }
```

Full shape:

```json
{
  "name": "Money Plant",
  "urduName": "منی پلانٹ",
  "scientificName": "Epipremnum aureum",
  "family": "Araceae",
  "localNames": ["Pothos"],
  "category": "indoor",
  "description": "Hardy trailing vine",
  "images": ["https://..."],
  "tags": ["indoor", "beginner"],
  "isSellable": true,
  "price": 350,
  "care": {
    "difficulty": "easy",
    "placement": "indoor",
    "sunlight": { "level": "indirect", "note": "Bright indirect light" },
    "water": { "intervalDays": { "min": 3, "max": 7 }, "overwateringRisk": "high", "note": "When the top 2-3 cm is dry" },
    "soil": "Light, well-draining mix",
    "temperature": { "minC": 15, "maxC": 35 },
    "humidity": "medium",
    "fertilizer": { "intervalDays": 30, "note": "Half-strength" },
    "toxicToPets": true,
    "bestSeason": ["spring", "summer", "monsoon"],
    "notes": ""
  },
  "careRoutine": [ { "task": "Water", "frequencyDays": 5, "season": "all", "note": "" } ],
  "commonConditions": [ { "condition": "<conditionId>", "notes": "Mealybugs are common" } ],
  "mlClasses": [
    { "label": "money_plant_healthy", "condition": null },
    { "label": "money_plant_pest_damage", "condition": "<conditionId>" }
  ]
}
```

Rules:

- If `isSellable` is true, `price` is required (otherwise 400).
- `mlClasses[].label` is normalized automatically (`"Money-Plant Healthy"` becomes `money_plant_healthy`). `condition: null` or omitted means **healthy**.
- A label can belong to only one plant (409 `Duplicate value for mlClasses.label`) and cannot repeat within one plant.
- Referenced condition ids must exist (otherwise 400 `One or more condition ids do not exist`).
- `care.water.intervalDays.min <= max` and `care.temperature.minC <= maxC`.

**201:** `{ "success": true, "data": { ... } }`

### `PATCH /plants/:id` (admin, staff)

Send only the fields to change. Validators also run on update. **200** / **404**.

### `DELETE /plants/:id` (admin only)

Soft delete (`isActive: false`) so existing bills and inventory remain intact.
**200:** `{ "success": true, "message": "Plant deactivated", "data": { ... } }`

---

## 5. Conditions

A condition (for example `yellowing`) can apply to many plants. Treatment is written once.

### `GET /conditions` (public)

Query: `type` (`pest`, `fungal`, `bacterial`, `viral`, `nutrient`, `watering`, `light`, `heat_stress`, `aging`, `other`), `q` (name or key), `page`, `limit`. Guests see active conditions only.

### `GET /conditions/:id` (public)

### `POST /conditions` (admin, staff)

```json
{
  "key": "leaf_curl",
  "name": "Leaf Curl",
  "urduName": "پتوں کا مڑنا",
  "type": "other",
  "severity": "medium",
  "description": "Leaves curl inward",
  "symptoms": ["Curled leaves"],
  "causes": ["Heat stress", "Underwatering"],
  "treatment": ["Move to partial shade", "Water deeply in the morning"],
  "prevention": ["Consistent watering"],
  "recoveryNote": "2-3 weeks",
  "needsExpert": false
}
```

`key` allows only `a-z`, `0-9` and `_` (lowercased) and must be unique. `severity`: `low`, `medium`, `high`.
**201** / **409** (duplicate key).

### `PATCH /conditions/:id`, `DELETE /conditions/:id`

Delete is admin-only. If the condition is referenced by a plant's `mlClasses` or `commonConditions`, the response is **409** `Condition is used by a plant; remove it from the plant first`.

---

## 6. Detections (ML label resolver)

### `POST /detections/resolve` (public)

The app sends the model output (class label and confidence). The endpoint resolves it to the database plant, condition, care routine and stock.

```json
{ "label": "money_plant_pest_damage", "confidence": 0.92 }
```

`confidence` is optional (0 to 1). The label is normalized.

**Always returns 200.** Clients must inspect `status`:

| `status` | When | Suggested client behavior |
|---|---|---|
| `identified` | A plant matching the label was found | Show the details below |
| `low_confidence` | `confidence` < `DETECTION_MIN_CONFIDENCE` (default 0.6) | Ask for a clearer photo |
| `not_plant` | Label is `not_plant` / `non_plant` / `background` / `other` | "No plant detected" |
| `unknown_label` | The model recognized it but no plant has this label | "Recognized, details not available yet" (a warning is logged on the server) |

`identified` response:

```json
{
  "success": true,
  "status": "identified",
  "detected": { "label": "money_plant_pest_damage", "confidence": 0.92, "isHealthy": false, "condition": { "key": "pest_damage", "name": "Pest Damage", "treatment": ["..."] } },
  "plant": { "name": "Money Plant", "care": { }, "stockStatus": "in_stock" },
  "careRoutine": [ { "task": "Water", "frequencyDays": 5 } ],
  "availability": { "canBuy": true, "stockStatus": "in_stock", "price": 350 },
  "alternatives": []
}
```

- If `detected.isHealthy` is true, `condition` is `null`.
- If `availability.canBuy` is false (out of stock or `isSellable: false`), `alternatives` lists available plants from the same category.
- `plant` never contains `mlClasses`.

---

## 7. Sections

A physical area of the nursery (for example "Rose Section"). The `watering` settings are intended for smart irrigation.

### `GET /sections`, `GET /sections/:id` (admin, staff)

The list returns a plain `data` array (no `meta`).

### `POST /sections` (admin, staff)

```json
{
  "name": "Herb Corner",
  "description": "Tulsi, mint",
  "watering": { "moistureThreshold": 40, "durationMinutes": 8, "skipIfRain": true },
  "isActive": true
}
```

`name` is unique. `moistureThreshold` is 0 to 100 (%). **201** / **409** (duplicate name).

### `PATCH /sections/:id`, `DELETE /sections/:id`

Delete is admin-only. If the section holds inventory: **409** `Section has inventory; move or remove it first`.

---

## 8. Inventory

One row is the stock of **one plant in one section**. Each (plant, section) pair can exist only once (409 on duplicates).

### `GET /inventory` (admin, staff)

Query: `plant`, `section` (ids), `lowStock=true` (rows where `quantity <= lowStockThreshold`), `page`, `limit`.
Each row has `plant` (name, price, ...) and `section` (name) populated, plus `isLowStock`.

### `POST /inventory` (admin, staff)

```json
{ "plant": "<plantId>", "section": "<sectionId>", "quantity": 50, "lowStockThreshold": 5 }
```

**201** | **400** if the plant or section does not exist | **409** if the pair already exists.

### `PATCH /inventory/:id`

Sets `quantity` and/or `lowStockThreshold` directly (integers, `>= 0`).

### `PATCH /inventory/:id/adjust`

Atomically increases or decreases stock:

```json
{ "delta": -3 }
```

`delta` is a non-zero integer. Stock cannot go negative.
**200:** the row with the new quantity | **400** `Insufficient stock for this adjustment`.

### `DELETE /inventory/:id` (admin only)

---

## 9. Customers

A customer is the person a bill is made out to. It is separate from a login account (`User`). **A customer is not required for a bill**: someone who gives no details gets a bill without a customer.

### Phone normalization

`+92 300-1234567`, `0300-1234567`, `3001234567` and `0092 300 1234567` all become `03001234567`, so one person cannot be created twice. Landline `051-1234567` becomes `0511234567`.

### `GET /customers` (admin, staff)

Query: `q` (name, company or any part of the phone, for example `1234567`), `type` (`walk_in`, `registered`, `corporate`), `includeInactive=true`, `page`, `limit`.

### `POST /customers` (admin, staff)

```json
{ "name": "Ali Khan", "phone": "+92 300-1234567", "email": "ali@example.com", "address": "House 5", "city": "Rawalpindi", "companyName": "", "type": "walk_in", "notes": "" }
```

Only `name` (2 to 100 characters) is required. An empty string (`""`) is treated as "not provided". A phone number starts with `0` and has 10 or 11 digits.
**201** | **409** if the phone already belongs to a customer:

```json
{ "success": false, "message": "A customer with this phone number already exists", "details": { "customerId": "...", "name": "Ali Khan" } }
```

(The UI can reuse the existing customer through `details.customerId`.)

### `GET /customers/:id`, `PATCH /customers/:id`

A phone conflict on update also returns 409.

### `DELETE /customers/:id` (admin only)

Soft delete (`isActive: false`).

---

## 10. Bills and Quotations

### Core concepts

| Concept | Description |
|---|---|
| **Bill number** | `PL-2026-0001` (bill), `QT-2026-0001` (quotation). Atomic counter per type and year (year in Pakistan time). It is the **unique identity** of a bill |
| **Customer** | Optional |
| **Totals** | Always computed on the server. Client-supplied `total`, `subtotal` and `number` are ignored |
| **Status** | `draft` -> `confirmed` -> `paid`, or `cancelled`. Quotation: `draft` -> `converted` or `cancelled` |
| **Deletion** | Bills are never deleted; they are cancelled and kept as a financial record |
| **Access** | Every `/bills` route is **admin/staff only**. Nothing is public |

### Three kinds of line items

| Kind | Request shape | Stock | Plant Passport |
|---|---|---|---|
| **Catalog plant** | `{ "plant": "<id>", "quantity": 2, "section"?, "unitPrice"?, "affectsStock"? }` | Deducted on confirm (if available) | Issued |
| **Plant not in the catalog** | `{ "kind": "other_plant", "name": "Bonsai Ficus", "unitPrice": 2500, "quantity": 1 }` | Never | Issued |
| **Custom** (pot, fertilizer, service) | `{ "name": "Clay pot", "unitPrice": 150, "quantity": 2 }` | No | No |

- On a catalog plant, `unitPrice` is the negotiated rate (the catalog price is stored separately as `listPrice`). If the catalog has no price (for example Song of India), `unitPrice` is **required**.
- `affectsStock: false` disables stock deduction for a catalog line.
- `quantity` is a whole number `>= 1`. Maximum 100 lines.
- `kind` is only for lines without a plant id; combining `kind` with a plant id returns 400.
- Lines without a plant id require both `name` and `unitPrice`.

### `POST /bills` (admin, staff)

```json
{
  "type": "bill",
  "customer": "<customerId>",
  "items": [
    { "plant": "<moneyPlantId>", "quantity": 2 },
    { "kind": "other_plant", "name": "Bonsai Ficus", "unitPrice": 2500, "quantity": 1 },
    { "name": "Clay pot", "unitPrice": 150, "quantity": 2 }
  ],
  "discount": { "type": "percent", "value": 10 },
  "deliveryCharge": 200,
  "notes": "Morning delivery",
  "validUntil": "2026-12-31"
}
```

| Field | Rule |
|---|---|
| `type` | `bill` (default) or `quotation` |
| `customer` | Optional id. Omit it for a bill without a customer |
| `discount` | `{ type: "amount" or "percent", value }`. Percent `<= 100`. Cannot exceed the subtotal |
| `deliveryCharge` | Optional, `>= 0` |
| `validUntil` | Quotations only |

**Totals:** `subtotal = sum(unitPrice * quantity)`, then `discountAmount` (amount or percent), then `total = subtotal - discountAmount + deliveryCharge`. Money is rounded to 2 decimals.

**201:**

```json
{ "success": true, "data": { "number": "PL-2026-0001", "status": "draft", "subtotal": 0, "discountAmount": 0, "total": 0, "items": [ ], "balance": 0, "paymentStatus": null }, "warnings": [] }
```

**`warnings`** report stock problems; the bill is still created:

```json
{ "item": 1, "name": "Kungi Palm", "code": "no_stock", "message": "\"Kungi Palm\" is not in stock: it will be billed without stock deduction" }
{ "item": 1, "name": "Money Plant", "code": "insufficient_stock", "available": 120, "requested": 500, "message": "..." }
```

If a line specifies a `section`, only that section's stock is considered; otherwise the total across sections is used.

**Common 400s:** unknown plant/section/customer, empty `items`, custom item without a price, fractional or zero `quantity`, percent above 100, catalog plant without a price and no `unitPrice`.

### `GET /bills` (admin, staff)

Query: `type`, `status`, `customer`, `q` (part of the bill number, for example `0007`), `from`, `to` (dates, applied to `createdAt`), `page`, `limit`.
The list omits `items` (lightweight) and populates the customer's name and phone.

### `GET /bills/:id` | `GET /bills/number/:number`

Full detail (with customer and `createdBy`). The number is case-insensitive in the format `PL-2026-0007` or `QT-2026-0007`.
`warnings` are returned for draft bills and are empty otherwise.

Virtual fields on a bill:

- `balance` = `total - paidAmount`
- `paymentStatus` = `unpaid` / `partial` / `paid` (`null` for draft, cancelled and converted)

### `PATCH /bills/:id` (drafts only)

Same body as `POST`, all fields optional (`type` cannot change). When `items` is sent the lines are rebuilt (with a fresh price snapshot); otherwise the existing lines are kept. Send `customer: null` to remove the customer.
**200:** `{ data, warnings }`.
**409** if the bill is not a draft, or someone confirmed it in the meantime (`Please reload`).

### `POST /bills/:id/confirm` (admin, staff)

Finalizes a draft, deducts stock and issues Plant Passports. Optional body:

```json
{ "payment": { "amount": 300, "method": "cash", "reference": "", "note": "" } }
```

**Sequence:**

1. The bill is atomically claimed (two users cannot confirm simultaneously).
2. Stock is deducted for each catalog-plant line (rules below).
3. If `payment` was supplied, the first payment is recorded.
4. Plant Passports are issued.

**Stock rules:**

- Every inventory row is updated with a conditional atomic operation, so stock never goes negative even when two bills sell the same plant concurrently.
- If `section` is given, stock is taken from it; otherwise from wherever stock exists (largest first), spanning sections when needed.
- **If the full quantity is not available, nothing is deducted for that line** (no partial deduction). The bill is still confirmed.
- The exact deductions are saved in `items[].stockDeductions`, so a cancel restores precisely what was taken.
- On a database error mid-way, deducted stock is restored and the bill returns to `draft`.

**200:**

```json
{
  "success": true,
  "data": { "status": "confirmed", "confirmedAt": "...", "paidAmount": 300, "balance": 400, "paymentStatus": "partial", "items": [ ] },
  "stock": [
    { "item": 1, "name": "Money Plant", "deducted": true, "deductions": [ { "section": "<id>", "quantity": 2 } ] },
    { "item": 2, "name": "Bonsai Ficus", "deducted": false, "reason": "not_tracked" },
    { "item": 3, "name": "Kungi Palm", "deducted": false, "reason": "no_stock", "available": 0 }
  ],
  "passports": [ { "code": "PP-7K4M-9QXE", "url": "http://localhost:5173/p/PP-7K4M-9QXE", "plantName": "Money Plant", "quantity": 1, "status": "active" } ]
}
```

`stock[].reason` is one of `not_tracked`, `no_stock`, `insufficient_stock` (or, very rarely, `stock_busy`). If the payment or passport step fails, the bill stays confirmed and the response includes `paymentError` / `passportError`.

**Errors:** **409** for a quotation (convert it first) or any non-draft bill; **400** if `payment.amount` exceeds the bill total (nothing is changed).

### `POST /bills/:id/payments` (admin, staff)

```json
{ "amount": 400, "method": "easypaisa", "reference": "TXN123", "note": "" }
```

`method`: `cash`, `bank_transfer`, `easypaisa`, `jazzcash`, `cheque`, `card`, `other`. `amount > 0`.

- Cannot exceed the remaining `balance` (400 `Amount is more than the remaining balance (...)`).
- When the balance reaches zero the status becomes `paid` and `paidAt` is set.
- Concurrent payments are safe (compare-and-swap) and decimals are handled correctly (0.1 + 0.2 = 0.3).
- Allowed on `confirmed` bills only. A `paid` bill returns 409 `already fully paid`; draft and cancelled bills return 409.

**201:** `{ "success": true, "data": <bill with payments> }`

### `POST /bills/:id/convert` (admin, staff)

Converts a quotation. The quotation becomes `converted` and a new `PL-` bill is created as a **draft**. Lines, quoted rates, discount and delivery charge are preserved; the bill is linked through `quotationNumber` / `fromQuotation`.
**201:** `{ "success": true, "data": <new bill>, "quotation": { "_id", "number", "status": "converted" }, "warnings": [] }`
**409:** not a quotation, or already converted/cancelled.

### `POST /bills/:id/cancel` (admin, staff)

```json
{ "reason": "Customer declined" }
```

- `draft` / quotation: cancelled directly.
- `confirmed` / `paid`: stock is **restored to the exact sections it came from**, `stockRestoredAt` is set, Plant Passports are voided, and if money was received `refundDue` records the amount to return (the payments remain on record).
- A second cancel returns 409 (stock is never restored twice). A converted quotation cannot be cancelled.

**200:** `{ "success": true, "message": "Bill cancelled", "data": { ... } }`

### `GET /bills/:id/passports` | `POST /bills/:id/passports` (admin, staff)

Lists the bill's Plant IDs. Add `?qr=true` to include a `qr` (PNG data URL) for each, ready to print on the bill.
`POST` issues passports that could not be created during confirm, without duplicating existing ones: **201** if something new was created, otherwise **200**. Both return a `created` count.
**409** if the bill is not confirmed/paid.

---

## 11. Plant Passports

A digital passport for every plant sold: a **Plant ID** (`PP-7K4M-9QXE`) and a QR code. Issued automatically when a bill is confirmed.

### About the Plant ID

- Random, 8 characters, excluding `0/O/1/I/L`. It cannot be guessed and is unrelated to the sequential bill number.
- Hand-typed forms are accepted: `pp 7k4m 9qxe`, `pp7k4m9qxe`.
- Malformed input returns 400; a well-formed but unknown code returns 404.

### How many passports are issued

- For catalog-plant and `other_plant` lines; not for custom items (pots, fertilizer).
- If the line quantity is at most `PASSPORT_INDIVIDUAL_MAX` (default **10**), **each plant gets its own passport** (`quantity: 1`). Above that (for example 200 marigolds) a single **batch passport** is issued for the line (`quantity: 200`).
- Stock deduction does not matter: if it was sold, it is tracked.
- The QR code links to `PUBLIC_PASSPORT_URL` + code (set in `.env`).

### `GET /passports/:code` (**public**, no login)

The page opened by scanning the QR code:

```json
{
  "success": true,
  "data": {
    "code": "PP-7K4M-9QXE",
    "status": "active",
    "plantName": "Money Plant",
    "quantity": 1,
    "billNumber": "PL-2026-0001",
    "soldAt": "...",
    "plant": { "name": "Money Plant", "care": { }, "careRoutine": [ ], "commonConditions": [ ] },
    "health": { "isHealthy": false, "condition": { "key": "pest_damage" }, "checkedAt": "..." },
    "history": [ { "type": "sale", "at": "...", "title": "Sold by Plantify" } ]
  }
}
```

- `plant` is read **live** from the catalog; it is `null` for `other_plant`.
- `health` comes from the latest `diagnosis` entry; it is `null` if there is none.
- A **void** passport returns only `{ code, status: "void", message }` with no plant details.

**Never exposed on this page:** customer name/phone/address, price, discount, payments, staff names or ids, notes marked `isPublic: false`, internal catalog fields (`mlClasses`, `isSellable`).

### `GET /passports/bill/:number` (**public**, strict rate limit: 15/minute)

A customer who gave no details is identified by the bill number alone; entering it returns the codes of their plants.

```json
{ "success": true, "data": { "billNumber": "PL-2026-0001", "passports": [ { "code": "PP-....", "plantName": "Money Plant", "quantity": 1, "soldAt": "..." } ] } }
```

Only `PL-` numbers are accepted (a quotation number returns 400). Draft, cancelled and nonexistent bills all return an identical **404** so nothing can be inferred. Care details are only available after opening a code.

### `GET /passports` (admin, staff)

Query: `q` (code, plant name or bill number), `status` (`active` / `void`), `plant`, `bill` (id), `page`, `limit`. The list omits `history`.

### `GET /passports/:code/details` (admin, staff)

Full internal view: `customer` (name, phone, city), private notes, staff names in the history, and `plant`.

### `GET /passports/:code/qr` (admin, staff)

Returns an `image/png` QR code for printing.

### `POST /passports/:code/history` (admin, staff)

```json
{ "type": "diagnosis", "title": "Pest check", "condition": "<conditionId>", "confidence": 0.91, "details": "", "photoUrl": "https://...", "isPublic": true }
```

| Field | Rule |
|---|---|
| `type` | `diagnosis`, `maintenance`, `note` (`sale` is created by the system only) |
| `title` / `details` / `condition` | At least one is required |
| `confidence` | 0 to 1 (for ML diagnoses) |
| `isPublic` | When `false`, visible to staff only |

The latest `diagnosis` becomes `health` on the public page (`isHealthy: true` when no `condition` is set).
**201:** the new entry | **404** unknown code | **409** void passport | **400** unknown condition or empty entry.

---

## 12. Testing guide (Postman)

### 12.1 Setup

1. Start the server: `npm run dev` (run `npm run seed:reset` first).
2. Create a Postman **Environment** with these variables:

| Variable | Initial value |
|---|---|
| `baseUrl` | `http://localhost:5000/api` |
| `token` | (empty, filled by login) |
| `plantId`, `kungiId`, `sectionId`, `inventoryId`, `customerId`, `billId`, `billNumber`, `quotationId`, `passportCode` | (empty) |

3. In the collection's **Authorization** tab choose `Bearer Token` and set the token to `{{token}}`. Every request then carries the header automatically. Set `No Auth` on public requests.
4. In the **Tests** tab of the login request, store the token automatically:

```js
const j = pm.response.json();
pm.environment.set("token", j.token);
```

5. In other requests, save ids the same way (example):

```js
pm.environment.set("billId", pm.response.json().data._id);
pm.environment.set("billNumber", pm.response.json().data.number);
```

Use URLs such as `{{baseUrl}}/bills/{{billId}}`.

Without Postman (curl):

```bash
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@plantify.pk","password":"Admin@12345"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s http://localhost:5000/api/plants | head -c 600
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:5000/api/inventory?lowStock=true"
```

### 12.2 Test flows (run in order)

Each "Expected" column is the correct behavior. If something differs, capture that request's response and investigate.

#### Flow 0: Server

| # | Request | Expected |
|---|---|---|
| 0.1 | `GET {{baseUrl}}/health` | 200, `status: "ok"` |
| 0.2 | `GET {{baseUrl}}/nope` | 404 `Route not found` |

#### Flow 1: Auth

| # | Request | Expected |
|---|---|---|
| 1.1 | `POST /auth/login` with admin credentials | 200, `token` (saved by the Tests script) |
| 1.2 | `POST /auth/login` with a wrong password | 401 `Invalid email or password` |
| 1.3 | `GET /auth/me` | 200, `role: "admin"` |
| 1.4 | `POST /auth/register` `{ "name": "Test Customer", "email": "cust@test.com", "password": "Secret@123" }` | 201, `role: "customer"` |
| 1.5 | Register again, also sending `"role": "admin"` (use a new email) | 201 but `role` is still `customer` |
| 1.6 | `GET /inventory` with the customer token | 403 |
| 1.7 | `GET /inventory` without a token | 401 |
| 1.8 | With the admin token: `POST /auth/staff` `{ "name": "Bilal", "email": "bilal@plantify.pk", "password": "Staff@12345" }` | 201, `role: "staff"` |
| 1.9 | `POST /auth/register` `{ "name": "A", "email": "bad", "password": "123" }` | 400, `details` lists three fields |

#### Flow 2: Plants

| # | Request | Expected |
|---|---|---|
| 2.1 | `GET /plants` (**No Auth**) | 200, 10 plants, each with `stockStatus`, no `mlClasses` |
| 2.2 | `GET /plants?q=money` | Money Plant |
| 2.3 | `GET /plants?category=palm` | Kungi Palm (`out_of_stock`) |
| 2.4 | `GET /plants?sellable=false` | Song of India |
| 2.5 | `GET /plants` (admin token) | Each plant also has `stockQuantity` and `mlClasses` |
| 2.6 | `GET /plants/{{plantId}}` | `commonConditions[].condition` contains full condition details |
| 2.7 | `POST /plants` `{ "name": "Test Plant", "price": 500, "category": "indoor" }` | 201 |
| 2.8 | `POST /plants` `{ "name": "No Price" }` (sellable by default) | 400 `price is required when the plant is sellable` |
| 2.9 | `POST /plants` `{ "name": "Dup Label", "price": 1, "mlClasses": [{ "label": "money_plant_healthy" }] }` | 409 (label belongs to another plant) |
| 2.10 | `PATCH /plants/<test plant id>` `{ "price": 550 }` | 200 |
| 2.11 | `DELETE /plants/<id>` with a staff token | 403 (admin only) |
| 2.12 | `DELETE /plants/<id>` as admin | 200 `Plant deactivated`; a guest now gets 404 from `GET /plants/<id>` |

#### Flow 3: Conditions

| # | Request | Expected |
|---|---|---|
| 3.1 | `GET /conditions` (No Auth) | 7 conditions |
| 3.2 | `GET /conditions?type=fungal` | `root_rot`, `fungal_leaf_spot`, `powdery_mildew` |
| 3.3 | `POST /conditions` `{ "key": "leaf_curl", "name": "Leaf Curl" }` | 201 |
| 3.4 | Repeat 3.3 | 409 |
| 3.5 | `DELETE /conditions/<pest_damage id>` as admin | 409 (used by plants) |
| 3.6 | `DELETE /conditions/<leaf_curl id>` as admin | 200 |

#### Flow 4: Detection resolver (No Auth)

`POST /detections/resolve`

| # | Body | Expected `status` |
|---|---|---|
| 4.1 | `{ "label": "money_plant_pest_damage", "confidence": 0.92 }` | `identified`, `isHealthy: false`, `condition.key: "pest_damage"`, `canBuy: true` |
| 4.2 | `{ "label": "money_plant_healthy" }` | `identified`, `isHealthy: true`, `confidence: null` |
| 4.3 | `{ "label": "Money-Plant Pest_Damage", "confidence": 0.8 }` | `identified` (label normalized) |
| 4.4 | `{ "label": "kungi_palm_pest_damage", "confidence": 0.8 }` | `identified`, `canBuy: false`, `stockStatus: "out_of_stock"`, `alternatives` with palm/indoor plants |
| 4.5 | `{ "label": "song_of_india_green_healthy" }` | `identified`, `canBuy: false`, `price: null` |
| 4.6 | `{ "label": "money_plant_healthy", "confidence": 0.3 }` | `low_confidence` |
| 4.7 | `{ "label": "not_plant" }` | `not_plant` |
| 4.8 | `{ "label": "mystery_plant" }` | `unknown_label` |
| 4.9 | `{ "label": "" }` | 400 |
| 4.10 | `{ "label": "x", "confidence": 7 }` | 400 |

#### Flow 5: Sections and Inventory (admin token)

| # | Request | Expected |
|---|---|---|
| 5.1 | `GET /sections` | 3 sections |
| 5.2 | `POST /sections` `{ "name": "Herb Corner", "watering": { "moistureThreshold": 40 } }` | 201 |
| 5.3 | Repeat 5.2 | 409 |
| 5.4 | `GET /inventory?lowStock=true` | Aloe Vera (4) with `isLowStock: true` |
| 5.5 | `GET /inventory?plant={{plantId}}` | Money Plant rows; save `inventoryId` |
| 5.6 | `PATCH /inventory/{{inventoryId}}/adjust` `{ "delta": 10 }` | 200, quantity increased by 10 |
| 5.7 | Same with `{ "delta": -10 }` (restore) | 200 |
| 5.8 | `{ "delta": -99999 }` | 400 `Insufficient stock for this adjustment` |
| 5.9 | `{ "delta": 0 }` | 400 |
| 5.10 | `POST /inventory` for an existing plant + section pair | 409 |
| 5.11 | `DELETE /sections/<Indoor Greenhouse id>` | 409 (holds inventory) |

#### Flow 6: Customers (admin or staff token)

| # | Request | Expected |
|---|---|---|
| 6.1 | `POST /customers` `{ "name": "Ali Khan", "phone": "+92 300-1234567", "city": "Rawalpindi" }` | 201, `phone: "03001234567"`; save `customerId` |
| 6.2 | `POST /customers` `{ "name": "Ali Again", "phone": "0300 1234567" }` | **409**, `details.customerId` is the existing customer |
| 6.3 | `POST /customers` `{ "name": "No Phone", "phone": "" }` | 201, no phone stored |
| 6.4 | `POST /customers` `{ "name": "Bad", "phone": "12" }` | 400 |
| 6.5 | `POST /customers` `{ "name": "A" }` | 400 |
| 6.6 | `GET /customers?q=1234567` | Ali Khan |
| 6.7 | `PATCH /customers/{{customerId}}` `{ "city": "Islamabad" }` | 200 |
| 6.8 | `DELETE /customers/{{customerId}}` with a staff token | 403 |

Do not delete this customer as admin after 6.8; later flows need it.

#### Flow 7: Creating bills (drafts)

First save `plantId` from `GET /plants?q=money` and `kungiId` from `GET /plants?category=palm`.

| # | Request | Expected |
|---|---|---|
| 7.1 | `POST /bills` `{ "items": [{ "plant": "{{plantId}}", "quantity": 2 }] }` | 201, **no customer**, `number: "PL-2026-000x"`, `total: 700`, `status: "draft"`, `warnings: []` |
| 7.2 | `POST /bills` `{ "customer": "{{customerId}}", "items": [{ "plant": "{{plantId}}", "quantity": 2, "unitPrice": 300 }], "discount": { "type": "percent", "value": 10 }, "deliveryCharge": 100 }` | `subtotal 600`, `discountAmount 60`, `total 640`, `items[0].listPrice 350` |
| 7.3 | `POST /bills` `{ "items": [{ "kind": "other_plant", "name": "Bonsai Ficus", "unitPrice": 2500, "quantity": 1 }, { "name": "Clay pot", "unitPrice": 150, "quantity": 2 }] }` | 201, `total 2800`, `warnings: []` |
| 7.4 | `POST /bills` `{ "items": [{ "plant": "{{kungiId}}", "quantity": 2 }] }` | **201** (not blocked) with `warnings[0].code: "no_stock"` |
| 7.5 | `POST /bills` `{ "items": [{ "plant": "{{plantId}}", "quantity": 500 }] }` | 201 with `warnings[0].code: "insufficient_stock"`, `available: 120` |
| 7.6 | `POST /bills` with Song of India and no `unitPrice` | 400 `has no catalog price` |
| 7.7 | Same with `unitPrice: 900` | 201 |
| 7.8 | `POST /bills` `{ "items": [] }` | 400 |
| 7.9 | `quantity: 1.5` / `0` | 400 |
| 7.10 | `"discount": { "type": "percent", "value": 150 }` | 400 |
| 7.11 | Also send `"total": 1, "number": "PL-1999-0001"` in the body | 201, but total and number are the server's |
| 7.12 | `POST /bills` `{ "type": "quotation", "items": [...], "validUntil": "2026-12-31" }` | `number: "QT-2026-000x"`; save `quotationId` |
| 7.13 | `GET /bills/number/{{billNumber}}` | The same bill |
| 7.14 | `GET /bills/number/pl-2026-7` | 400 (invalid format) |
| 7.15 | `GET /bills?status=draft&type=bill` | List without `items` |
| 7.16 | `GET /bills?q=0001` | Bills whose number contains `0001` |
| 7.17 | `PATCH /bills/{{billId}}` `{ "items": [{ "plant": "{{plantId}}", "quantity": 4 }], "deliveryCharge": 50 }` | `subtotal 1400`, `total 1450` |
| 7.18 | `PATCH /bills/{{billId}}` `{ "customer": null }` | Customer removed |

#### Flow 8: Confirm, payments, cancel (the full stock journey)

First note Money Plant's stock: `GET /inventory?plant={{plantId}}` (120 in the seed data).

| # | Request | Expected |
|---|---|---|
| 8.1 | `POST /bills` `{ "customer": "{{customerId}}", "items": [{ "plant": "{{plantId}}", "quantity": 2 }] }` | `total 700`; save `billId`, `billNumber` |
| 8.2 | `POST /bills/{{billId}}/confirm` `{ "payment": { "amount": 300, "method": "cash" } }` | 200, `status: "confirmed"`, `paymentStatus: "partial"`, `paidAmount: 300`, `balance: 400`, `stock[0].deducted: true`, 2 codes in `passports` |
| 8.3 | `GET /inventory?plant={{plantId}}` | Money Plant now **118** |
| 8.4 | Repeat the confirm | 409 |
| 8.5 | `PATCH /bills/{{billId}}` `{ "notes": "x" }` | 409 (confirmed bills cannot be edited) |
| 8.6 | `POST /bills/{{billId}}/payments` `{ "amount": 401, "method": "cash" }` | 400 `more than the remaining balance (400)` |
| 8.7 | `{ "amount": 400, "method": "easypaisa", "reference": "TXN123" }` | 201, `status: "paid"`, `paidAt` set, `balance: 0` |
| 8.8 | Any further payment | 409 `already fully paid` |
| 8.9 | `{ "amount": 0, "method": "cash" }` / `"method": "bitcoin"` | 400 |
| 8.10 | A payment on a draft bill | 409 `confirmed bill` |
| 8.11 | `POST /bills/{{billId}}/cancel` `{ "reason": "test" }` | 200, `status: "cancelled"`, `refundDue: 700`, `stockRestoredAt` set |
| 8.12 | `GET /inventory?plant={{plantId}}` | Money Plant back to **120** |
| 8.13 | Cancel again | 409 (stock is not restored twice) |
| 8.14 | Create and confirm a Kungi Palm bill (no stock) | 200, `stock[0].reason: "no_stock"`, bill still `confirmed`, no stock deducted |
| 8.15 | Confirm a Money Plant bill with `quantity: 500` | 200, `reason: "insufficient_stock"`, **no stock deducted** (no partial deduction) |

#### Flow 9: Quotation to bill

| # | Request | Expected |
|---|---|---|
| 9.1 | `POST /bills` `{ "type": "quotation", "items": [{ "plant": "{{plantId}}", "quantity": 3, "unitPrice": 300 }, { "name": "Pot", "unitPrice": 150, "quantity": 2 }], "discount": { "type": "percent", "value": 10 }, "deliveryCharge": 200 }` | `QT-` number, `total 1280` |
| 9.2 | `POST /bills/{{quotationId}}/confirm` | 409 (convert first) |
| 9.3 | `POST /bills/{{quotationId}}/convert` | 201, new `PL-` bill in **draft**, `total 1280` (rate 300 preserved), `quotationNumber`, `quotation.status: "converted"` |
| 9.4 | Repeat the convert | 409 |
| 9.5 | `POST /bills/{{quotationId}}/cancel` | 409 (already converted) |
| 9.6 | Confirm the new bill | 200 |
| 9.7 | `convert` on a normal bill | 409 |
| 9.8 | Cancel a different quotation | 200 |

#### Flow 10: Plant Passports

Create a bill with a customer and confirm it: `{ "customer": "{{customerId}}", "items": [{ "plant": "{{plantId}}", "quantity": 2 }, { "kind": "other_plant", "name": "Bonsai Ficus", "unitPrice": 2500, "quantity": 1 }] }`.

| # | Request | Expected |
|---|---|---|
| 10.1 | Response of `confirm` | **3** entries in `passports` (2 Money Plant + 1 Bonsai); `code` like `PP-XXXX-XXXX`, `url` like `.../p/<code>`. Save one `code` as `passportCode` |
| 10.2 | `GET /passports/{{passportCode}}` (**No Auth**) | 200, `plantName`, `plant.care`, `billNumber`, `history[0].type: "sale"`. **No customer name/phone, price or payments** |
| 10.3 | Open the Bonsai code | `plant: null` (not in the catalog) |
| 10.4 | A lowercase code without dashes, like `pp7k4m9qxe` | Still resolves |
| 10.5 | `GET /passports/PP-ZZZZ-ZZZZ` | 404 |
| 10.6 | `GET /passports/hello` | 400 |
| 10.7 | `GET /passports/bill/{{billNumber}}` (**No Auth**) | 200, the bill's 3 `passports` (code, name, quantity, soldAt only) |
| 10.8 | A draft bill's number, and `PL-2099-9999` | 404 (identical for both) |
| 10.9 | `QT-2026-0001` | 400 |
| 10.10 | `GET /bills/{{billId}}/passports?qr=true` | Each entry has `qr: "data:image/png;base64,..."` |
| 10.11 | `POST /bills/{{billId}}/passports` | 200, `created: 0` (nothing duplicated) |
| 10.12 | `POST /passports/{{passportCode}}/history` `{ "type": "diagnosis", "title": "Pest check", "condition": "<pest_damage id>", "confidence": 0.91 }` | 201 |
| 10.13 | `POST .../history` `{ "type": "note", "title": "Told customer by phone", "isPublic": false }` | 201 |
| 10.14 | `GET /passports/{{passportCode}}` again (No Auth) | `history` includes the diagnosis (with condition), `health.isHealthy: false`; **no private note, no staff id** |
| 10.15 | `POST .../history` `{ "type": "diagnosis", "title": "Recovered" }` | Public `health.isHealthy` becomes `true` |
| 10.16 | `{ "type": "sale", "title": "x" }` | 400 |
| 10.17 | `{ "type": "note" }` | 400 |
| 10.18 | `GET /passports/{{passportCode}}/details` (admin) | Includes `customer` name/phone, private note, staff names |
| 10.19 | The same without a token | 401 |
| 10.20 | `GET /passports/{{passportCode}}/qr` (admin) | PNG image (Postman renders it) |
| 10.21 | `GET /passports?bill=<billId>` | 3 passports |
| 10.22 | Cancel the bill | 200 |
| 10.23 | `GET /passports/{{passportCode}}` (No Auth) | Only `{ code, status: "void", message }` |
| 10.24 | `GET /passports/bill/{{billNumber}}` | 404 (cancelled) |
| 10.25 | `POST .../history` on the void passport | 409 |
| 10.26 | Call `GET /passports/bill/PL-2099-0001` 20 times quickly (Collection Runner) | **429** after about 15 |

To see a batch passport, confirm a bill containing Rose (Desi) with `quantity: 25`: `passports` contains a single entry with `quantity: 25`.

#### Flow 11: Permission matrix (customer token)

Use the customer token from Flow 1.4:

| Request | Expected |
|---|---|
| `GET /plants`, `GET /conditions`, `POST /detections/resolve`, `GET /passports/<code>` | 200 (public) |
| `POST /plants`, `GET /inventory`, `GET /customers`, `GET /bills`, `POST /bills/<id>/confirm`, `GET /passports`, `GET /passports/<code>/details` | **403** |
| The same staff routes without a token | **401** |

### 12.3 Cleaning up after testing

`npm run seed:reset` clears plants, conditions, sections and inventory (users are preserved), but **not bills, customers or passports**. To clear those, empty the `bills`, `customers`, `passports` and `counters` collections in MongoDB Compass, or use a separate test database.

---

## 13. Reference: enums and rules

| Item | Values |
|---|---|
| Plant `category` | `indoor`, `outdoor`, `flowering`, `succulent`, `palm`, `herb`, `fruit`, `seasonal`, `other` |
| `care.difficulty` | `easy`, `medium`, `hard` |
| `care.placement` | `indoor`, `outdoor`, `both` |
| `care.sunlight.level` | `low`, `indirect`, `partial`, `full` |
| `care.water.overwateringRisk`, `care.humidity` | `low`, `medium`, `high` |
| `care.bestSeason`, routine `season` | `spring`, `summer`, `monsoon`, `autumn`, `winter` (routine also allows `all`) |
| Condition `type` | `pest`, `fungal`, `bacterial`, `viral`, `nutrient`, `watering`, `light`, `heat_stress`, `aging`, `other` |
| Condition `severity` | `low`, `medium`, `high` |
| Customer `type` | `walk_in`, `registered`, `corporate` |
| Bill `type` | `bill`, `quotation` |
| Bill `status` | `draft`, `confirmed`, `paid`, `cancelled`, `converted` |
| Discount `type` | `amount`, `percent` |
| Payment `method` | `cash`, `bank_transfer`, `easypaisa`, `jazzcash`, `cheque`, `card`, `other` |
| Line `kind` | `plant`, `other_plant`, `custom` |
| Stock `reason` | `no_stock`, `insufficient_stock`, `stock_busy`, `not_tracked` |
| Stock warning `code` | `no_stock`, `insufficient_stock` |
| Passport `status` | `active`, `void` |
| History `type` | `sale` (system only), `diagnosis`, `maintenance`, `note` |
| Detection `status` | `identified`, `low_confidence`, `not_plant`, `unknown_label` |
| Roles | `admin`, `staff`, `customer` |

### Environment settings that affect API behavior

| Variable | Default | Effect |
|---|---|---|
| `PORT` | 5000 | Server port |
| `MONGODB_URI` | (required) | Database connection |
| `JWT_SECRET` | (required, 32+ characters) | Token signing secret |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `CLIENT_ORIGINS` | `http://localhost:5173` | CORS allow-list |
| `DETECTION_MIN_CONFIDENCE` | 0.6 | Below this a detection returns `low_confidence` |
| `PUBLIC_PASSPORT_URL` | `http://localhost:5173/p/` | Link encoded in QR codes (website route) |
| `PASSPORT_INDIVIDUAL_MAX` | 10 | Above this quantity a batch passport is issued |

### Key business rules

1. **A bill is never blocked by stock.** The nursery sells what is physically present. Stock is deducted only when the full quantity is available; otherwise that line is not deducted.
2. **Stock never goes negative**, even when two bills are sold simultaneously.
3. **Cancelling restores stock to the exact sections it was taken from.**
4. **Payments never exceed the balance**, and concurrent payments cannot corrupt the totals.
5. **A quotation's rate is a promise to the customer**: converting keeps the quoted rate.
6. **The public Plant Passport never exposes customer details, prices or payments.** The bill number is the identity of customers who give no details.
7. **Deactivate or cancel instead of deleting**: plants, customers and bills are kept as records.

---

## 14. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `Cannot find module 'qrcode'` | Run `npm install` (new dependency) |
| 401 `Login required` / `Invalid or expired token` | Log in again for a fresh token; use the header `Authorization: Bearer <token>` |
| 403 `You do not have permission` | The route requires admin/staff |
| 400 `Validation failed` + `details` | `details` lists the invalid fields |
| 409 `Duplicate value for ...` | The value (email, phone, label, key, name) already exists |
| 400 `Invalid id` | `_id` must be 24 hexadecimal characters |
| `GET /plants?q=...` returns nothing or errors | A text index is required: run `npm run seed:reset` once (it fixes indexes) |
| Plants show `careInfo` instead of `care` | Old seed data: run `npm run seed:reset` |
| `no_stock` in `warnings` | The bill was created; stock just will not be deducted for that line. Add inventory or remove the line |
| `passportError` on confirm | The bill is confirmed; re-issue with `POST /bills/:id/passports` |
| CORS error in the browser | Add the frontend origin to `CLIENT_ORIGINS` in `.env` (Postman is not subject to CORS) |
| 429 | Rate limit reached; retry shortly |

---

## 15. Testing status

- All endpoints were verified with automated tests (`npm test`) using **in-memory fake stores and stubs**, covering validation, totals, atomic stock deduction, rollback, payments, quotation conversion, stock restoration on cancel, passport privacy/no-leak checks and rate limiting. All suites passed at last run.
- **No test has yet run against a real MongoDB instance** (running MongoDB was not possible in the development environment). The Postman flows above are therefore the **first real-database verification**. If a step behaves differently, capture that request's response and the server terminal error.
- Known limitation: without transactions, a database error mid-operation is handled by compensation (restoring stock and the previous bill state). On MongoDB Atlas, real transactions can be added later.


---

## 16. Update 2: account security, bill QR, reviews, employees

### 16.1 Auth additions

| Endpoint | Body | Result |
|---|---|---|
| `POST /auth/verify-email` | `{ "token" }` (64 hex, from the mail) | 200 `emailVerified: true`; 400 if invalid/expired/used |
| `POST /auth/resend-verification` | `{ "email" }` | Always 200 (same text for unknown/verified accounts) |
| `POST /auth/forgot-password` | `{ "email" }` | Always 200 (no account enumeration). Token valid 30 min, single use |
| `POST /auth/reset-password` | `{ "token", "password" }` | 200; **every older JWT stops working**; clears any lockout |
| `POST /auth/change-password` | `{ "currentPassword", "newPassword" }` (login) | 200 + fresh `token`; older tokens stop working |

- Register sends a verification mail. With `REQUIRE_EMAIL_VERIFICATION=true` customers cannot log in until verified (register then returns no token). Staff/admin created by an admin count as verified.
- **No SMTP in development:** set `SMTP_HOST` to send real mail; when it is empty the mail (with the link/token) is **printed in the server console**. Copy the `token=` value into Postman.
- Reset/verification tokens are stored **hashed** (SHA-256); a database leak exposes no usable link.
- Login: after `MAX_LOGIN_ATTEMPTS` (5) wrong passwords the account is locked for `LOCKOUT_MINUTES` (15); a locked account answers the same generic 401.
- Mail routes: 5 requests/hour/IP.

### 16.2 Update endpoints

- `PATCH` **and** `PUT` `/conditions/:id`, `/sections/:id`, `/inventory/:id` (and `/employees/:id`): both update only the fields you send. An empty body returns 400.
- `POST /inventory/transfer` `{ plant, fromSection, toSection, quantity }`: atomic move; 400 if the source lacks stock; the stock is returned if the destination write fails.

### 16.3 ONE QR per bill

Individual Plant IDs still exist (use them for plant tags), but the QR printed on the **bill** is a single one: it encodes `PUBLIC_BILL_URL + shareCode` and opens every plant of that bill.

- `shareCode`: 10 random characters (e.g. `7K4M9QXE2P`), created with the bill. It is the secret key of the page: unlike the sequential bill number it cannot be guessed. Bills created before this update get a code the first time `/bills/:id/share` is called.
- `POST /bills/:id/confirm` now also returns `share: { code, url }`.
- `GET /bills/:id/share` (staff) returns `{ code, url, qr }`; `GET /bills/:id/qr` returns the PNG. Draft/cancelled bills: 409.
- **`GET /passports/share/:shareCode` (public)** returns `{ billNumber, soldAt, plantCount, plants: [ ...same data as a single passport page, each with its own "review" ], review }`. No customer, price or payment data. Unknown, draft and cancelled bills: identical 404. Rate limit 60/min.

### 16.4 Customer rating and review

`POST /passports/share/:shareCode/reviews` (public, 10/min/IP):

```json
{ "passportCode": "PP-7K4M-9QXE", "rating": 5, "comment": "Healthy plant", "name": "Ali" }
```

- `passportCode` omitted = overall review of the purchase. `rating` is a whole number 1-5; `comment` max 1000; `name` (display name) max 60 and is chosen by the customer, never taken from the customer record.
- One review per plant and one overall per bill; sending again **edits** it. A review hidden by staff stays hidden after an edit.
- Only a plant of that bill can be reviewed (404 otherwise).

Public reading: `GET /reviews?plant=<plantId>` (that plant) or `GET /reviews` (overall). Response: `summary { average, count, distribution }`, `data[] { rating, comment, displayName ("Verified buyer" by default), createdAt, reply }`, `meta`. Nothing identifies the bill or customer.

Staff: `GET /reviews/manage?status=&plant=&rating=` and `PATCH /reviews/:id` `{ "status": "hidden" | "published", "reply": "text" | null }`.

### 16.5 Employee management (admin only)

All routes in this section require the **admin** token (salary data).

**Employees** `/employees`: `POST` (EMP-0001 numbering, CNIC `37401-1234567-1`, monthly `salary`, `joiningDate`, `designation`, `workingDaysPerMonth` default 30), `GET ?q=&status=&department=`, `GET /:id` (adds `summary`: open advance balance, pending adjustments, this month's attendance), `PATCH|PUT /:id` (a salary change is appended to `salaryHistory`; `salaryEffectiveFrom`, `salaryNote` optional; `status: "active"` reactivates), `POST /:id/terminate` `{ leavingDate?, status?: terminated|resigned, note? }`, `DELETE /:id` (same as terminate: the record is kept), `GET /:id/statement`.

**Advances** `/advances`: `POST { employee, amount, installment?, date?, method?, reason? }` (warning `exceeds_salary` when outstanding advances exceed one salary), `GET ?employee=&status=`, `GET /:id`, `PATCH /:id` (installment/reason while open), `POST /:id/cancel` (only if nothing was recovered yet). `balance = amount - recovered`.

**Adjustments** `/adjustments` (one-off bonus or deduction for a month): `POST { employee, kind: bonus|deduction, category, amount, month: "YYYY-MM", reason }`, `GET ?employee=&month=&kind=&status=`, `PATCH /:id` and `DELETE /:id` (= cancel) only while `pending`. Categories: bonus, overtime, allowance, commission, fine, damage, late, tax, other.

**Attendance** `/attendance`: `PUT { employee, date, status, note? }` (marking again corrects it), `POST /bulk { date, entries: [{ employee, status }] }`, `GET ?employee=&month=&from=&to=`, `GET /summary?month=`. Statuses: present, absent, half_day, leave_paid, leave_unpaid, holiday. No future dates; not before joining or after leaving.

**Payroll** `/payroll`:

| Endpoint | Purpose |
|---|---|
| `POST /generate { month, employee? }` | Create/refresh DRAFT payslips (paid ones are skipped) |
| `GET /?month=&employee=&status=` | List + `totals` |
| `GET /:id` | Payslip with all lines |
| `POST /:id/pay { method, reference?, paidAt? }` | Recalculates, marks paid, recovers advances, applies adjustments |
| `POST /:id/void { reason? }` | Undo a paid payslip (advances restored, adjustments pending again) |
| `DELETE /:id` | Discard a draft |

Calculation: `base = salary x days employed / days in month` (prorated in the joining/leaving month); `absence = salary / workingDaysPerMonth x unpaid days` (absent 1, half_day 0.5, leave_unpaid 1); `net = base + bonuses - absence - deductions - advance installments`. Advance recovery takes `min(balance, installment, what is left of the salary)`, so it never makes net pay negative. A payslip whose manual deductions exceed the salary shows a negative net and **cannot be paid** (409). If paying fails midway everything is rolled back.

### 16.6 Security hardening in this update

- NoSQL injection: any key starting with `$` or containing `.` in body/query/params is rejected (400), on top of Zod validation.
- JWT: algorithm pinned to HS256 (`none`/other algorithms rejected); a password version inside the token invalidates old tokens on reset/change.
- Login: per-account lockout, constant-time answer for unknown e-mails, same error for locked accounts.
- Reset/verify tokens hashed at rest, single use, short expiry; uniform answers (no account enumeration).
- Global rate limit 300 req/min/IP plus stricter limits on auth, mail, passport and review routes; `TRUST_PROXY` for correct IPs behind a proxy.
- Body limit 200 KB; disallowed CORS origin gives 403; `x-powered-by` removed; malformed JSON gives 400.
- Production start-up refuses a placeholder `JWT_SECRET`, a missing `SMTP_HOST`, `localhost` CORS origins; the seed refuses the default admin password in production.
- `npm audit`: remaining advisory is dev-only (`nodemon`).

### 16.7 Test flows (Postman)

Run `npm test` first: it exercises all of the below against an in-memory database (160 checks, no MongoDB needed).

| # | Request | Expected |
|---|---|---|
| 12.1 | Register; read the token in the server console; `POST /auth/verify-email` | `emailVerified: true`; second use 400 |
| 12.2 | `POST /auth/forgot-password` with unknown and known e-mail | Identical 200 text |
| 12.3 | `POST /auth/reset-password` with the console token; then call `/auth/me` with the OLD token | 200, then 401 |
| 12.4 | 5 wrong logins, then the right password | 401 (locked); works after 15 min |
| 12.5 | `PATCH /conditions/:id` `{ "severity": "high" }`, same with `PUT`, then `{}` | 200, 200, 400 |
| 12.6 | `POST /inventory/transfer` 5 units between sections; then 100 units | 200 (from -5, to +5); 400 and nothing moved |
| 12.7 | Confirm a bill with 2 Money Plants + 1 Rose + 1 out-of-catalog plant; open `GET /passports/share/<share.code>` without login | `plants.length` 4; no customer/price/payment fields |
| 12.8 | `POST /passports/share/<code>/reviews` rating 5, again with rating 4 | One review, rating 4; rating 6 gives 400 |
| 12.9 | `GET /reviews?plant=<id>`; staff `PATCH /reviews/:id { "status": "hidden" }`; list again | Summary average; then the review disappears |
| 12.10 | Cancel the bill; open the share page | 404 |
| 12.11 | Admin: `POST /employees`, `POST /advances` (10000, installment 4000), `POST /adjustments` (bonus 1000, deduction 500), mark 1 absent + 1 half day, `POST /payroll/generate`, `POST /payroll/:id/pay` | net = 30000 + 1000 - 1500 - 500 - 4000 = 25000; advance balance 6000 |
| 12.12 | `POST /payroll/:id/void` | Advance balance back to 10000; adjustments pending |
| 12.13 | Staff token on `GET /employees` | 403 |

New `.env` variables: `CLIENT_URL`, `PUBLIC_BILL_URL`, `TRUST_PROXY`, `REQUIRE_EMAIL_VERIFICATION`, `MAX_LOGIN_ATTEMPTS`, `LOCKOUT_MINUTES`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `MAIL_FROM` (see `.env.example`).


## 17. Update 3: supplier ledger, orders and delivery, FAQs, branches + live map, carriage

Run `npm test` (160 + 86 checks, in-memory database). Money fields are PKR.

### 17.1 Supplier ledger (admin only)

Balance = `openingBalance` + purchases - payments (cancelled ones excluded). A positive balance means **we owe the supplier**.

| Endpoint | Notes |
|---|---|
| `POST /suppliers` | `{ name, openingBalance?, phone?, email?, city?, category?, ... }`; code `SUP-0001` |
| `GET /suppliers?q=&includeInactive=` / `GET /suppliers/:id` | Detail includes `account: { openingBalance, purchased, paid, balance }` |
| `PATCH` or `PUT /suppliers/:id`, `DELETE /suppliers/:id` | DELETE deactivates (history is kept) |
| `GET /suppliers/:id/statement?from=&to=` | Rows with running balance, `openingBalance` for the period, `closingBalance`, `currentBalance` |
| `POST /purchases` | `{ supplier, date?, invoiceNumber?, discount?, items: [{ plant? , name?, quantity, unitCost, section?, addToStock? }] }`; number `PUR-2026-0001` |
| `GET /purchases?supplier=&status=&from=&to=`, `GET /purchases/:id` | |
| `POST /purchases/:id/cancel` `{ reason? }` | Takes the added stock back out. **409** (nothing changes) if that stock has already been sold or moved |
| `POST /supplier-payments` | `{ supplier, amount, date?, method?, reference?, note? }`; response has the new `balance`, and an `overpaid` warning if it went below zero |
| `GET /supplier-payments`, `POST /supplier-payments/:id/cancel` | |

**Slip (invoice) entry.** `date` is the date printed on the slip and `invoiceNumber` its number (unique per supplier; entering it twice gives 409, a cancelled one can be re-entered). Two ways to record a slip:
- by total only: `{ supplier, invoiceNumber, date, total }`, no items;
- with items: the ledger uses the sum of the items. If you also send the slip's printed `total` and it differs, the response has a `total_mismatch` warning (a page may be missing).

**Deductions** take money off a slip (short supply, damaged lot, later discount). Each has amount, date and a description:
- `POST /purchases/:id/deductions` `{ amount, date?, description }`: 409 if more than what is left on the slip.
- `DELETE /purchases/:id/deductions/:deductionId`: puts the amount back.
- `GET /purchases/:id` returns `net` (total - deducted), `paid`, `remaining` and the linked payments.
- A payment can name its slip: `POST /supplier-payments` `{ supplier, purchase?, amount, date, method, note }` (the note is the description, e.g. who received it). The statement shows deductions as their own rows, and the supplier `account` has `deducted`.

Stock-in: a line with **both `plant` and `section`** adds its quantity to that inventory row. A line with a plant but no section, a free-text line (`name` only), or `addToStock: false` records the cost only.

### 17.2 Orders and delivery

Life cycle: `placed` -> `confirmed` -> `packed` -> `dispatched` -> `delivered`; side exits `cancelled` (placed, confirmed, packed) and `returned` (dispatched, delivered). Every change is atomic (compare-and-swap) and written to `history`.

- **Confirm** creates and confirms a **Bill** (stock deducted, Plant Passports issued, one bill QR). The customer sees the QR link in `GET /orders/mine/:id` -> `share.url`.
- **Cancel / return** cancels the bill and puts the stock back to the exact sections it came from.
- **Cash on delivery:** `deliver` records the remaining balance as a cash payment on the bill (`collectedAmount` can be lower). If recording fails the order is still delivered and the response has `paymentError`; record it with `POST /orders/:id/payments`.
- Pickup orders (`fulfilment: "pickup"`, branch required) go `packed` -> `delivered` without dispatch.

Customer (any logged-in account):

| Endpoint | Notes |
|---|---|
| `POST /orders` | `{ items: [{ plant, quantity }], phone, address: { line, city, landmark? }, fulfilment?, branch?, paymentMethod?, notes? }`. Only active, sellable, in-stock plants; prices are read on the server. 30/hour/IP |
| `GET /orders/mine?status=` / `GET /orders/mine/:id` | Someone else's order gives 404 |
| `POST /orders/mine/:id/cancel` `{ reason? }` | Only while `placed` or `confirmed` |

Staff (admin, staff):

| Endpoint | Body |
|---|---|
| `GET /orders?status=&branch=&fulfilment=&q=&from=&to=`, `GET /orders/:id` | `q` matches number, phone or name |
| `POST /orders/:id/confirm` | `{ deliveryCharge?, branch? }`; response `{ data, bill: { number, total, share }, warnings }` |
| `POST /orders/:id/pack` | |
| `POST /orders/:id/dispatch` | `{ method: "courier", courier, trackingNumber? }` or `{ method: "rider", riderName, riderPhone?, expectedAt? }` |
| `POST /orders/:id/deliver` | `{ receivedBy?, collectedAmount? }` |
| `POST /orders/:id/cancel`, `/return` | `{ reason? }` |
| `POST /orders/:id/payments` | `{ amount, method, reference? }` (online payment received, etc.) |

### 17.3 FAQs

| Endpoint | Access |
|---|---|
| `GET /faqs?category=&q=` | public, published only, sorted by `sortOrder` |
| `GET /faqs/manage` | staff, includes unpublished |
| `POST /faqs`, `PATCH` or `PUT /faqs/:id`, `DELETE /faqs/:id` | staff |

Body: `{ question, answer, urduQuestion?, urduAnswer?, category?, sortOrder?, isPublished? }`. Categories: `ordering`, `delivery`, `payment`, `plant_care`, `returns`, `account`, `other`.

### 17.4 Branches and the live map

| Endpoint | Access | Notes |
|---|---|---|
| `GET /branches?city=&province=&q=` | public | Active branches |
| `GET /branches/map` | public | **GeoJSON** FeatureCollection (`[lng, lat]`), each feature has `isOpenNow`; cached 15 s |
| `GET /branches/nearest?lat=&lng=&limit=` | public | With `distanceKm` |
| `GET /branches/:id` | public | |
| `POST /branches`, `PATCH` or `PUT /branches/:id`, `DELETE /branches/:id` | admin | DELETE deactivates. `code` is unique (upper-cased); `location` must be inside Pakistan; setting `isMain` demotes the previous main branch |

Fields: `name, code, address, city, province, phone, email, manager (Employee id), location { lat, lng }, openTime / closeTime (HH:MM), weeklyOff [0-6, 0 = Sunday], services, images, notes`. Employees and sections accept an optional `branch`.

**Live map page:** open `http://localhost:5000/map`. It uses Leaflet + OpenStreetMap, re-reads `/api/branches/map` every 30 s (green = open now, red = closed) and has a "Nearest to me" button. For the website or the Flutter app use the same GeoJSON endpoint (`flutter_map` / `google_maps_flutter` markers). Opening hours cannot cross midnight.

### 17.5 Carriage (plant transport)

Vehicles and carriages are staff-only. A carriage is one trip carrying several packed orders.

| Endpoint | Notes |
|---|---|
| `POST /vehicles` `{ name, plate, type?, ownership?, capacityPlants?, driverName?, driverPhone?, branch? }`, `GET /vehicles`, `PATCH` or `PUT /vehicles/:id`, `DELETE /vehicles/:id` | Plate is unique. DELETE deactivates; 409 while the vehicle has an open carriage |
| `POST /carriages` `{ vehicle, fromBranch?, destination?, plannedFor?, driverName?, freightCost?, fuelCost?, otherCost?, distanceKm?, notes? }` | Number `CAR-2026-0001`; driver defaults from the vehicle |
| `GET /carriages?status=&vehicle=&plannedFor=`, `GET /carriages/:id` | Detail has `manifest` (plants per name), `totalPlants`, `damagedPlants`, `totalCost` |
| `PATCH /carriages/:id` | Costs, driver, destination, notes |
| `POST /carriages/:id/orders` `{ orderId }`, `DELETE /carriages/:id/orders/:orderId` | Only **packed delivery** orders, one carriage per order; removal only before departure |
| `POST /carriages/:id/load`, `/depart`, `/complete`, `/cancel` | `planned` -> `loaded` -> `in_transit` -> `completed`. **depart** turns the attached orders into `dispatched` (method `own_vehicle`). **complete** is refused (409) while any order is still undelivered |
| `POST /carriages/:id/damage` `{ plantName, quantity, reason?, order? }` | After departure |

### 17.6 Test flows (Postman)

| # | Request | Expected |
|---|---|---|
| 17.1 | Admin: `POST /suppliers` (opening 1000), `POST /purchases` (10 x 200 for a plant + section), `POST /supplier-payments` 1500 | Stock +10; balance 1000 + 2000 - 1500 = 1500 |
| 17.2 | `GET /suppliers/:id/statement` | Rows with running balance |
| 17.3 | Sell part of that stock, then `POST /purchases/:id/cancel` | 409, stock unchanged |
| 17.4 | Customer: `POST /orders` (2 plants), then confirm as staff with `deliveryCharge: 200` | Bill + `share.url`; stock down |
| 17.5 | `pack` -> `dispatch` (courier) -> `deliver` | `delivered`; COD payment on the bill; passports visible through the QR |
| 17.6 | `POST /orders/:id/return` | Stock back, bill cancelled |
| 17.7 | `POST /vehicles`, `POST /carriages`, add 2 packed orders, `load`, `depart`, `deliver` both, `complete` | Orders `dispatched` on depart; complete only works after delivery |
| 17.8 | Admin: `POST /branches` (lat 33.6, lng 73.05); open `/map` | Marker on the map; `GET /branches/nearest?lat=33.7&lng=73.1` lists it first |
| 17.9 | Staff `POST /suppliers` | 403 |


## 18. Update 4: products and kits, "new in stock" e-mail subscriptions

Run `npm test` (160 + 127 checks).

### 18.1 Products and kits

For non-plant goods: `kit` (for example an Insect Repellent Kit), `fertilizer`, `pesticide`, `soil`, `pot`, `tool`, `seed`, `other`.

| Endpoint | Access | Notes |
|---|---|---|
| `GET /products?type=&q=&inStock=true` | public | Active only. Customers see `inStock` (true/false), **not** the stock number |
| `GET /products/:id` | public | Inactive ones are 404 for the public |
| `POST /products` | staff | `{ name (unique), type?, price, stock?, description?, includes? ["Neem oil 250ml", "Sprayer"], images?, lowStockThreshold?, notifySubscribers? }` |
| `PATCH` or `PUT /products/:id` | staff | |
| `POST /products/:id/stock` `{ delta }` | staff | `+10` new stock, `-2` sold or damaged. Atomic, never below zero (400) |
| `DELETE /products/:id` | staff | Hides it from the shop (kept in the database) |

Products are **not yet sellable through bills and orders**; this update covers the catalogue, stock and subscriber e-mails.

### 18.2 Subscriptions

| Endpoint | Access | Notes |
|---|---|---|
| `POST /subscriptions` `{ email, name? }` | public, 10/hour/IP | Sends a confirmation link. The answer is the same for new, known and confirmed addresses |
| `POST /subscriptions/confirm` `{ email, token }` | public | Token from the mail (64 hex). Starts the subscription |
| `POST /subscriptions/unsubscribe` `{ email, token }` | public | The link is in every mail |
| `GET /subscriptions` | staff | Confirmed, active subscribers |

The website pages that the mail links open are `CLIENT_URL/subscribe/confirm?email=&token=` and `CLIENT_URL/unsubscribe?email=&token=`; each page reads `email` and `token` from the URL and calls the matching POST. The tokens are an HMAC of the address with `JWT_SECRET`, so nothing is stored and nobody can confirm or unsubscribe an address they cannot read mail for.

### 18.3 When subscribers are mailed

Only **confirmed, active** subscribers get a mail (name, price, description, link, unsubscribe link). Each item announces itself **once** (`announcedAt` is set atomically, so a retry or a double click never mails twice):

- a **product** the first time it is active and has stock: when created with `stock > 0`, or when stock is first added with `POST /products/:id/stock`. `notifySubscribers: false` on create keeps it quiet for good;
- a **plant** the first time stock is added for it with `POST /inventory` while it has no stock anywhere (plants that already had stock before this update are not announced).

The response of the triggering call has `subscribersNotified` (how many mails were queued). Sending continues in the background, one mail at a time; a failed mail is logged and does not break the request. Without `SMTP_HOST` the mails print in the server console.

Not announced: stock added through supplier purchases, inventory adjust or transfer.
