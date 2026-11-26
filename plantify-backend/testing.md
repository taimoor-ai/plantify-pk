# Plantify Backend: API Reference aur Testing Guide

Ye file ab tak ke **saare endpoints**, unki request/response ki detail, business rules aur Postman se **testing ka poora tareeqa** ek jagah deti hai.

**Modules ab tak:** Auth, Plants (catalog), Conditions (bimariyan), Detections (ML label resolver), Sections, Inventory, Customers, Bills/Quotations (confirm, payments, convert, cancel), Plant Passports (Plant ID + QR).

---

## Fehrist

1. [Bunyadi baatein](#1-bunyadi-baatein)
2. [Saare endpoints ek nazar mein](#2-saare-endpoints-ek-nazar-mein)
3. [Auth](#3-auth)
4. [Plants](#4-plants-catalog)
5. [Conditions](#5-conditions-bimariyan)
6. [Detections](#6-detections-ml-label-resolver)
7. [Sections](#7-sections)
8. [Inventory](#8-inventory)
9. [Customers](#9-customers)
10. [Bills aur Quotations](#10-bills-aur-quotations)
11. [Plant Passports](#11-plant-passports)
12. [Testing guide (Postman)](#12-testing-guide-postman)
13. [Reference: enums aur rules](#13-reference-enums-aur-rules)
14. [Aam errors aur hal](#14-aam-errors-aur-hal)
15. [Testing ki sachchi halat](#15-testing-ki-sachchi-halat)

---

## 1. Bunyadi baatein

### Base URL
```
http://localhost:5000/api
```
Is file mein har path isi base URL ke baad likha hai (jaise `/plants` ka matlab `http://localhost:5000/api/plants`).

### Authentication
Login ke baad milne wala token har protected request ke header mein bhejo:
```
Authorization: Bearer <token>
```
Token ki umar `JWT_EXPIRES_IN` (default 7 din) hai.

### Roles

| Role | Kya kar sakta hai |
|---|---|
| `admin` | Sab kuch: staff accounts banana, delete/deactivate, sab modules |
| `staff` | Plants/sections/inventory/conditions/customers/bills/passports ka kaam (delete ke ilawa) |
| `customer` | Register/login, public catalog aur public routes. Staff wale routes par 403 |
| Bina login (guest) | Sirf **public** routes (access column mein "public") |

### Response ka format

Kamyabi:
```json
{ "success": true, "data": { }, "meta": { "page": 1, "limit": 20, "total": 57, "pages": 3 } }
```
(`meta` sirf list wale endpoints mein; kuch endpoints `data` ke saath `warnings`, `stock`, `passports` jaisi extra cheezein bhi dete hain. Wo har endpoint ke saath likhi hain.)

Ghalti:
```json
{ "success": false, "message": "Validation failed", "details": [ { "field": "email", "message": "Invalid email address" } ] }
```

### Status codes

| Code | Matlab |
|---|---|
| 200 / 201 | Theek / ban gaya |
| 400 | Galat input (validation), ya business rule (jaise overpay, unknown plant) |
| 401 | Token nahi / galat / expire |
| 403 | Role ko ijazat nahi |
| 404 | Nahi mila |
| 409 | Takrao (duplicate, ya is halat mein ye kaam nahi ho sakta, jaise confirmed bill edit) |
| 429 | Rate limit |
| 500 | Server ki ghalti (development mein `stack` bhi aata hai) |

### Pagination
List endpoints par `?page=1&limit=20`. Default `page=1`, `limit=20`, `limit` ki hadd 100.

### Rate limits

| Jagah | Hadd |
|---|---|
| `POST /auth/register`, `POST /auth/login` | 30 per 15 minute |
| `POST /detections/resolve` | 60 per minute |
| `GET /passports/:code` | 120 per minute |
| `GET /passports/bill/:number` | 15 per minute (jaan-boojh kar sakht) |

### IDs
Saari `_id` 24 hex characters ki MongoDB ObjectId hain. Galat shakal par 400 (`Invalid id`) aata hai.

### Seed ka data (testing ke liye)
`npm run seed:reset` ke baad:

| Cheez | Qeemat |
|---|---|
| Admin login | `admin@plantify.pk` / `Admin@12345` |
| Sections | Rose Section, Sunflower Section, Indoor Greenhouse |
| Plants (price, stock) | Money Plant (350, 120), Snake Plant (600, 60), Aloe Vera (300, **4** = low stock), Marigold (80, 300), Kungi Palm (1800, **stock nahi**), Gull-e-Daudi (150, **stock nahi**), Song of India (**sirf information, bikta nahi**), Dracaena Makai Patta (900, 25), Rose (Desi) (250, 200), Sunflower (120, 150) |
| Bimariyan | `pest_damage`, `yellowing`, `leaf_scorch`, `lower_leaf_drying`, `root_rot`, `fungal_leaf_spot`, `powdery_mildew` |
| ML labels mapped | `money_plant_healthy`, `money_plant_pest_damage`, `money_plant_yellowing`, `marigold_healthy`, `marigold_leaf_scorch`, `kungi_palm_pest_damage`, `kungi_palm_lower_leaf_drying`, `gull_e_daudi_yellowing`, `song_of_india_green_healthy`, `draecena_makai_patta_healthy` |

---

## 2. Saare endpoints ek nazar mein

| Method | Path | Access | Kaam |
|---|---|---|---|
| GET | `/health` | public | Server zinda hai? |
| **Auth** | | | |
| POST | `/auth/register` | public | Customer account banana |
| POST | `/auth/login` | public | Login, token milta hai |
| GET | `/auth/me` | login | Apni profile |
| POST | `/auth/staff` | admin | Staff/admin account banana |
| **Plants** | | | |
| GET | `/plants` | public | Catalog list (search, filter, stock status) |
| GET | `/plants/:id` | public | Ek plant ki poori detail |
| POST | `/plants` | admin, staff | Plant banana |
| PATCH | `/plants/:id` | admin, staff | Plant update |
| DELETE | `/plants/:id` | admin | Soft delete (deactivate) |
| **Conditions** | | | |
| GET | `/conditions` | public | Bimariyon ki list |
| GET | `/conditions/:id` | public | Ek bimari ki detail |
| POST | `/conditions` | admin, staff | Bimari banana |
| PATCH | `/conditions/:id` | admin, staff | Bimari update |
| DELETE | `/conditions/:id` | admin | Delete (agar kisi plant mein use ho to 409) |
| **Detections** | | | |
| POST | `/detections/resolve` | public | Model ke label ko plant + bimari + stock se jorna |
| **Sections** | | | |
| GET | `/sections` | admin, staff | List |
| GET | `/sections/:id` | admin, staff | Detail |
| POST | `/sections` | admin, staff | Banana |
| PATCH | `/sections/:id` | admin, staff | Update |
| DELETE | `/sections/:id` | admin | Delete (stock ho to 409) |
| **Inventory** | | | |
| GET | `/inventory` | admin, staff | List (`lowStock` filter) |
| GET | `/inventory/:id` | admin, staff | Detail |
| POST | `/inventory` | admin, staff | Plant + section ka stock row |
| PATCH | `/inventory/:id` | admin, staff | Quantity/threshold set karna |
| PATCH | `/inventory/:id/adjust` | admin, staff | Stock +/- (atomic) |
| DELETE | `/inventory/:id` | admin | Delete |
| **Customers** | | | |
| GET | `/customers` | admin, staff | List / search (naam, phone, company) |
| GET | `/customers/:id` | admin, staff | Detail |
| POST | `/customers` | admin, staff | Banana |
| PATCH | `/customers/:id` | admin, staff | Update |
| DELETE | `/customers/:id` | admin | Soft delete |
| **Bills / Quotations** | | | |
| POST | `/bills` | admin, staff | Draft bill ya quotation banana |
| GET | `/bills` | admin, staff | List / filter |
| GET | `/bills/:id` | admin, staff | Detail |
| GET | `/bills/number/:number` | admin, staff | Bill number se dhoondna |
| PATCH | `/bills/:id` | admin, staff | Draft edit |
| POST | `/bills/:id/confirm` | admin, staff | Confirm + stock minus (+ pehli payment) |
| POST | `/bills/:id/payments` | admin, staff | Payment lena |
| POST | `/bills/:id/convert` | admin, staff | Quotation se bill |
| POST | `/bills/:id/cancel` | admin, staff | Cancel (stock wapas) |
| GET | `/bills/:id/passports` | admin, staff | Bill ke Plant IDs (+ QR) |
| POST | `/bills/:id/passports` | admin, staff | Na bane hue Plant IDs dobara banana |
| **Passports** | | | |
| GET | `/passports/:code` | **public** | QR scan page (kuch private nahi) |
| GET | `/passports/bill/:number` | **public** | Bill number se plants ke codes |
| GET | `/passports` | admin, staff | List / search |
| GET | `/passports/:code/details` | admin, staff | Andar ka poora view |
| GET | `/passports/:code/qr` | admin, staff | QR ki PNG image |
| POST | `/passports/:code/history` | admin, staff | Diagnosis / maintenance / note |

---

## 3. Auth

### `GET /health`  (public)
```json
{ "success": true, "status": "ok", "uptime": 123.45 }
```

### `POST /auth/register`  (public)
Hamesha **customer** banata hai (role body se nahi liya jata).

```json
{ "name": "Ali Khan", "email": "ali@example.com", "password": "Secret@123", "phone": "0300-1234567" }
```
| Field | Rule |
|---|---|
| `name` | 2 se 80 characters |
| `email` | sahi email (lowercase ho jata hai) |
| `password` | 8 se 72 characters |
| `phone` | optional, max 20 |

**201:** `{ "success": true, "token": "...", "user": { "_id", "name", "email", "role": "customer", "isActive": true, ... } }` (password kabhi nahi aata)
**409:** `Email already registered`

### `POST /auth/login`  (public)
```json
{ "email": "admin@plantify.pk", "password": "Admin@12345" }
```
**200:** `{ "success": true, "token": "...", "user": { ... } }`
**401:** `Invalid email or password` (email galat ho ya password, dono par ek hi message)
**403:** `Account is disabled`

### `GET /auth/me`  (login)
**200:** `{ "success": true, "user": { ... } }`

### `POST /auth/staff`  (sirf admin)
```json
{ "name": "Bilal", "email": "bilal@plantify.pk", "password": "Staff@12345", "phone": "0310-0000000", "role": "staff" }
```
`role`: `staff` (default) ya `admin`.
**201:** `{ "success": true, "user": { ... } }` | **403** agar admin nahi.

---

## 4. Plants (catalog)

Plant ek **knowledge base** entry hai: nursery ke paas ho ya na ho. Stock alag (Inventory) hai.

### `GET /plants`  (public)

| Query | Matlab |
|---|---|
| `q` | Text search (naam, Urdu naam, scientific naam, local names, tags) |
| `category` | `indoor`, `outdoor`, `flowering`, `succulent`, `palm`, `herb`, `fruit`, `seasonal`, `other` |
| `minPrice`, `maxPrice` | Qeemat ki hadd |
| `sellable` | `true` / `false` |
| `page`, `limit` | Pagination |

**200:** `data` mein plants, har ek par `stockStatus`: `in_stock`, `low_stock`, `out_of_stock`.
- **Guest/customer** ko sirf active plants, aur `mlClasses` (model ka internal mapping) nahi dikhti.
- **Staff** ko inactive bhi, `mlClasses` bhi, aur exact `stockQuantity` bhi.

Misal: `GET /plants?category=indoor&q=money`

### `GET /plants/:id`  (public)
Poori detail: care, careRoutine, `commonConditions` (bimari ki poori detail ke saath), `stockStatus`. Staff ko `mlClasses.condition` bhi populated.
**404** agar plant na mile (ya guest ke liye inactive ho).

### `POST /plants`  (admin, staff)
Minimum:
```json
{ "name": "Test Plant", "price": 500, "category": "indoor" }
```
Poori shakal:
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
    "water": { "intervalDays": { "min": 3, "max": 7 }, "overwateringRisk": "high", "note": "Top 2-3 cm dry hone par" },
    "soil": "Light, well-draining mix",
    "temperature": { "minC": 15, "maxC": 35 },
    "humidity": "medium",
    "fertilizer": { "intervalDays": 30, "note": "Half-strength" },
    "toxicToPets": true,
    "bestSeason": ["spring", "summer", "monsoon"],
    "notes": ""
  },
  "careRoutine": [ { "task": "Paani do", "frequencyDays": 5, "season": "all", "note": "" } ],
  "commonConditions": [ { "condition": "<conditionId>", "notes": "Mealybugs aam hain" } ],
  "mlClasses": [
    { "label": "money_plant_healthy", "condition": null },
    { "label": "money_plant_pest_damage", "condition": "<conditionId>" }
  ]
}
```
Rules:
- `isSellable: true` ho to `price` zaroori (warna 400).
- `mlClasses[].label` automatically normalize hota hai (`"Money-Plant Healthy"` -> `money_plant_healthy`). `condition: null` ya na dena = **healthy**.
- Ek label sirf ek plant ka ho sakta hai (409 `Duplicate value for mlClasses.label`), aur ek plant mein dohra nahi.
- `condition` ids maujood hon (warna 400 `One or more condition ids do not exist`).
- `care.water.intervalDays.min <= max`, `care.temperature.minC <= maxC`.

**201:** `{ "success": true, "data": { ... } }`

### `PATCH /plants/:id`  (admin, staff)
Body mein sirf badalne wali fields. Validators update par bhi chalte hain. **200** / **404**.

### `DELETE /plants/:id`  (sirf admin)
Soft delete (`isActive: false`), taake purani bills/inventory na tooten.
**200:** `{ "success": true, "message": "Plant deactivated", "data": { ... } }`

---

## 5. Conditions (bimariyan)

Ek condition (jaise `yellowing`) kai plants par lagu hoti hai. Treatment ek hi jagah likhi hoti hai.

### `GET /conditions`  (public)
Query: `type` (`pest`, `fungal`, `bacterial`, `viral`, `nutrient`, `watering`, `light`, `heat_stress`, `aging`, `other`), `q` (naam ya key mein), `page`, `limit`. Guest ko sirf active.

### `GET /conditions/:id`  (public)

### `POST /conditions`  (admin, staff)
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
  "recoveryNote": "2-3 hafte",
  "needsExpert": false
}
```
`key` sirf `a-z`, `0-9`, `_` (lowercase ho jata hai) aur unique. `severity`: `low`, `medium`, `high`.
**201** / **409** (key duplicate).

### `PATCH /conditions/:id`, `DELETE /conditions/:id`
Delete sirf admin. Agar kisi plant ke `mlClasses` ya `commonConditions` mein use ho raha ho to **409** `Condition is used by a plant; remove it from the plant first`.

---

## 6. Detections (ML label resolver)

### `POST /detections/resolve`  (public)
App model ka output (class label aur confidence) bhejti hai. Ye endpoint label ko database ki plant, bimari, care routine aur stock se jorta hai.

```json
{ "label": "money_plant_pest_damage", "confidence": 0.92 }
```
`confidence` optional (0 se 1). Label normalize hota hai.

**Hamesha 200.** App ko `status` dekhna hai:

| `status` | Kab | App kya dikhaye |
|---|---|---|
| `identified` | Label ki plant mil gayi | Neeche ki detail |
| `low_confidence` | `confidence` < `DETECTION_MIN_CONFIDENCE` (default 0.6) | "Dobara saaf photo lein" |
| `not_plant` | Label `not_plant` / `non_plant` / `background` / `other` | "Plant nazar nahi aaya" |
| `unknown_label` | Model ne pehchana magar database mein is label ki plant nahi | "Pehchan hui, details abhi nahi". Server log mein warning |

`identified` ka response:
```json
{
  "success": true,
  "status": "identified",
  "detected": { "label": "money_plant_pest_damage", "confidence": 0.92, "isHealthy": false, "condition": { "key": "pest_damage", "name": "Pest Damage", "treatment": ["..."] } },
  "plant": { "name": "Money Plant", "care": { }, "stockStatus": "in_stock" },
  "careRoutine": [ { "task": "Paani do", "frequencyDays": 5 } ],
  "availability": { "canBuy": true, "stockStatus": "in_stock", "price": 350 },
  "alternatives": []
}
```
- `detected.isHealthy` true ho to `condition` `null` hoti hai.
- `availability.canBuy` false ho (stock khatam, ya plant `isSellable: false`) to `alternatives` mein same category ke available plants aate hain.
- `plant` mein `mlClasses` kabhi nahi hoti.

---

## 7. Sections

Nursery ka ek physical hissa (jaise "Rose Section"). `watering` ki settings smart irrigation ke liye hain.

### `GET /sections`, `GET /sections/:id`  (admin, staff)
List mein `meta` nahi, sirf `data` array.

### `POST /sections`  (admin, staff)
```json
{
  "name": "Herb Corner",
  "description": "Tulsi, pudina",
  "watering": { "moistureThreshold": 40, "durationMinutes": 8, "skipIfRain": true },
  "isActive": true
}
```
`name` unique. `moistureThreshold` 0 se 100 (%). **201** / **409** (naam duplicate).

### `PATCH /sections/:id`, `DELETE /sections/:id`
Delete sirf admin. Section mein inventory ho to **409** `Section has inventory; move or remove it first`.

---

## 8. Inventory

Ek row = **ek plant + ek section** ka stock. Ek jora (plant, section) sirf ek baar (duplicate par 409).

### `GET /inventory`  (admin, staff)
Query: `plant`, `section` (ids), `lowStock=true` (jahan `quantity <= lowStockThreshold`), `page`, `limit`.
Har row mein `plant` (naam, qeemat...) aur `section` (naam) populated, aur `isLowStock`.

### `POST /inventory`  (admin, staff)
```json
{ "plant": "<plantId>", "section": "<sectionId>", "quantity": 50, "lowStockThreshold": 5 }
```
**201** | **400** agar plant/section maujood na ho | **409** agar ye jora pehle se hai.

### `PATCH /inventory/:id`
`quantity` aur/ya `lowStockThreshold` seedha set karna (dono integer, `>= 0`).

### `PATCH /inventory/:id/adjust`
Stock ko **atomically** badhana ya ghatana:
```json
{ "delta": -3 }
```
`delta` integer, `0` nahi. Stock negative nahi ho sakta.
**200:** nayi quantity ke saath row | **400** `Insufficient stock for this adjustment`.

### `DELETE /inventory/:id`  (sirf admin)

---

## 9. Customers

Customer wo hai jis ke naam bill banti hai. Ye login account (`User`) se alag hai. **Bill ke liye customer zaroori nahi**: jo customer kuch detail na de, uski bill bina customer ke banti hai.

### Phone ka normalize hona
`+92 300-1234567`, `0300-1234567`, `3001234567`, `0092 300 1234567` **sab** `03001234567` ban jate hain, taake ek customer do baar na bane. Landline `051-1234567` -> `0511234567`.

### `GET /customers`  (admin, staff)
Query: `q` (naam, company, ya phone ka koi bhi hissa, jaise `1234567`), `type` (`walk_in`, `registered`, `corporate`), `includeInactive=true`, `page`, `limit`.

### `POST /customers`  (admin, staff)
```json
{ "name": "Ali Khan", "phone": "+92 300-1234567", "email": "ali@example.com", "address": "House 5", "city": "Rawalpindi", "companyName": "", "type": "walk_in", "notes": "" }
```
Sirf `name` (2 se 100 characters) zaroori. Khali string (`""`) ko "diya hi nahi" samjha jata hai. Phone `0` se shuru, 10 ya 11 digits.
**201** | **409** agar phone pehle se kisi customer ka ho:
```json
{ "success": false, "message": "A customer with this phone number already exists", "details": { "customerId": "...", "name": "Ali Khan" } }
```
(UI is `customerId` se purane customer ko dobara use kar sakti hai.)

### `GET /customers/:id`, `PATCH /customers/:id`
Update par phone ka takrao bhi 409 dega.

### `DELETE /customers/:id`  (sirf admin)
Soft delete (`isActive: false`).

---

## 10. Bills aur Quotations

### Bunyadi tasawwur

| Cheez | Baat |
|---|---|
| **Bill number** | `PL-2026-0001` (bill), `QT-2026-0001` (quotation). Har type aur saal ka alag atomic counter (saal Pakistan ke waqt se). Ye har bill ki **unique pehchan** hai |
| **Customer** | Optional |
| **Hisaab** | Hamesha server par. Client ka bheja hua `total`, `subtotal`, `number` ignore hota hai |
| **Status** | `draft` -> `confirmed` -> `paid`; ya `cancelled`. Quotation: `draft` -> `converted` ya `cancelled` |
| **Delete** | Bill delete nahi hoti, cancel hoti hai (hisaab ka record) |
| **Access** | Saare `/bills` routes **sirf admin/staff**. Kuch public nahi |

### Line items ki 3 qismein

| Qism | Kaise bhejo | Stock | Plant Passport |
|---|---|---|---|
| **Catalog ki plant** | `{ "plant": "<id>", "quantity": 2, "section"?, "unitPrice"?, "affectsStock"? }` | Confirm par ghatega (agar maujood ho) | Banta hai |
| **Catalog mein nahi wali plant** | `{ "kind": "other_plant", "name": "Bonsai Ficus", "unitPrice": 2500, "quantity": 1 }` | Kabhi nahi | Banta hai |
| **Custom** (pot, khaad, service) | `{ "name": "Clay pot", "unitPrice": 150, "quantity": 2 }` | Nahi | Nahi |

- `unitPrice` catalog plant par de to wo bargaining wala rate hai (catalog price `listPrice` mein alag save rehta hai). Catalog mein price na ho (jaise Song of India) to `unitPrice` dena **zaroori**.
- `affectsStock: false` bhej kar kisi catalog line ka stock manually band kar sakte ho.
- `quantity` poora number (`>= 1`). Max 100 lines.
- `kind` sirf bina-plant-id wali lines ke liye; plant id ke saath `kind` dena 400.
- Bina plant-id wali line mein `name` aur `unitPrice` dono zaroori.

### `POST /bills`  (admin, staff)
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
  "notes": "Subah delivery",
  "validUntil": "2026-12-31"
}
```
| Field | Rule |
|---|---|
| `type` | `bill` (default) ya `quotation` |
| `customer` | optional (id), na do to bina customer ki bill |
| `discount` | `{ type: "amount" or "percent", value }`. Percent `<= 100`. Discount subtotal se zyada nahi ho sakta |
| `deliveryCharge` | optional, `>= 0` |
| `validUntil` | sirf quotation |

**Hisaab:** `subtotal = sum(unitPrice * quantity)`, `discountAmount` (amount ya percent), `total = subtotal - discountAmount + deliveryCharge`. Paison ko 2 decimal tak round kiya jata hai.

**201:**
```json
{ "success": true, "data": { "number": "PL-2026-0001", "status": "draft", "subtotal": 0, "discountAmount": 0, "total": 0, "items": [ ], "balance": 0, "paymentStatus": null }, "warnings": [] }
```

**`warnings`** (stock ke baare mein, bill phir bhi ban jati hai):
```json
{ "item": 1, "name": "Kungi Palm", "code": "no_stock", "message": "\"Kungi Palm\" is not in stock: it will be billed without stock deduction" }
{ "item": 1, "name": "Money Plant", "code": "insufficient_stock", "available": 120, "requested": 500, "message": "..." }
```
Agar line mein `section` di ho to sirf us section ka stock dekha jata hai, warna sab sections ka total.

**Aam 400:** unknown plant/section/customer, khali `items`, custom item bina price, fractional/zero `quantity`, percent > 100, catalog price na ho aur `unitPrice` na diya ho.

### `GET /bills`  (admin, staff)
Query: `type`, `status`, `customer`, `q` (bill number ka hissa, jaise `0007`), `from`, `to` (tareekh, `createdAt` par), `page`, `limit`.
List mein `items` nahi aate (halki list); `customer` ke naam/phone populated.

### `GET /bills/:id`   |   `GET /bills/number/:number`
Poori detail (customer, createdBy ke saath). Number case-insensitive, format `PL-2026-0007` ya `QT-2026-0007`.
`draft` bill par `warnings` bhi aati hain, baqi par khali.

Bill ke virtual fields (JSON mein):
- `balance` = `total - paidAmount`
- `paymentStatus` = `unpaid` / `partial` / `paid` (draft, cancelled, converted par `null`)

### `PATCH /bills/:id`  (sirf draft)
Body `POST` jaisi, magar sab optional (aur `type` nahi badalta). `items` do to lines naye sire se banti hain (us waqt ke catalog price ke snapshot ke saath); na do to purani lines rehti hain. `customer: null` bhejo to customer hat jata hai.
**200:** `{ data, warnings }`.
**409** agar bill draft nahi, ya isi dauran kisi ne confirm kar di (`Please reload`).

### `POST /bills/:id/confirm`  (admin, staff)
Draft bill ko pakka karta hai, stock minus karta hai aur Plant Passports banata hai. Body optional:
```json
{ "payment": { "amount": 300, "method": "cash", "reference": "", "note": "" } }
```
**Kya hota hai:**
1. Bill atomically "claim" hoti hai (do log ek saath confirm nahi kar sakte).
2. Har catalog-plant line ka stock ghata (neeche rules).
3. (Agar `payment` di) pehli payment lagti hai.
4. Plant Passports bante hain.

**Stock ke rules:**
- Har row par conditional atomic update, isliye stock kabhi negative nahi hota, chahe do bills ek saath bechein.
- `section` di ho to us section se, warna jahan stock ho (sabse zyada wale se shuru), zaroorat par kai sections se.
- **Poori quantity maujood na ho to us line par stock bilkul nahi ghatta** (partial nahi). Bill phir bhi confirm hoti hai.
- Kahan se kitna ghata, wo `items[].stockDeductions` mein save hota hai, taake cancel par bilkul wahi wapas jaye.
- Beech mein DB error aaye to ghata hua stock wapas aur bill dobara `draft`.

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
`stock[].reason`: `not_tracked`, `no_stock`, `insufficient_stock` (ya `stock_busy`, bohat nadir). Agar payment ya pasport fail ho to bill phir bhi confirm rehti hai aur response mein `paymentError` / `passportError` aata hai.

**Errors:** **409** quotation confirm nahi hoti (pehle convert), draft ke ilawa confirm nahi hoti; **400** `payment.amount` bill total se zyada ho (is par kuch bhi nahi hota).

### `POST /bills/:id/payments`  (admin, staff)
```json
{ "amount": 400, "method": "easypaisa", "reference": "TXN123", "note": "" }
```
`method`: `cash`, `bank_transfer`, `easypaisa`, `jazzcash`, `cheque`, `card`, `other`. `amount > 0`.
- Baqi raqam (`balance`) se zyada nahi ho sakti (400 `Amount is more than the remaining balance (...)`).
- Poori raqam ada hote hi status `paid` aur `paidAt`.
- Do payments ek saath aayen to bhi hisaab ghalat nahi hota (compare-and-swap). Decimals safe (0.1 + 0.2 = 0.3).
- Sirf `confirmed` bill par. `paid` bill par 409 `already fully paid`, draft/cancelled par 409.

**201:** `{ "success": true, "data": { bill, payments[] } }`

### `POST /bills/:id/convert`  (admin, staff)
Quotation se bill. Quotation `converted` ho jati hai, nayi `PL-` bill **draft** mein banti hai. Lines, quoted rate, discount aur delivery wahi rehte hain; `quotationNumber` / `fromQuotation` se link hota hai.
**201:** `{ "success": true, "data": <nayi bill>, "quotation": { "_id", "number", "status": "converted" }, "warnings": [] }`
**409:** quotation nahi hai, ya pehle hi converted/cancelled hai.

### `POST /bills/:id/cancel`  (admin, staff)
```json
{ "reason": "Customer ne mana kar diya" }
```
- `draft` / quotation: seedhi cancel.
- `confirmed` / `paid`: stock **wahin wapas** jata hai jahan se ghata tha, `stockRestoredAt` set hota hai, Plant Passports `void` ho jate hain, aur agar paise aa chuke the to `refundDue` mein wapas karne wali raqam likhi jati hai (payments ka record rehta hai).
- Dobara cancel 409 (stock double wapas nahi hota). Converted quotation cancel nahi hoti.

**200:** `{ "success": true, "message": "Bill cancelled", "data": { ... } }`

### `GET /bills/:id/passports`  |  `POST /bills/:id/passports`  (admin, staff)
Bill ke Plant IDs. `?qr=true` lagao to har ek ke saath `qr` (PNG ka data-URL) aata hai, bill par print karne ke liye.
`POST` un pasports ko dobara banata hai jo confirm ke waqt na ban paye hon (jo pehle se hain nahi dohrata): **201** agar kuch naya bana, warna **200**. Dono mein `created` ginti aati hai.
**409** agar bill confirmed/paid nahi.

---

## 11. Plant Passports

Har bechi gayi plant ka digital pasport: **Plant ID** (`PP-7K4M-9QXE`) aur QR. Bill confirm hote hi khud banta hai.

### Plant ID ke baare mein
- Random, 8 characters, `0/O/1/I/L` ke baghair, isliye guess nahi hota aur bill number (sequential) se alag hai.
- Hath se likha/lowercase/spaces ke saath bhi chalta hai: `pp 7k4m 9qxe`, `pp7k4m9qxe`.
- Galat shakal par 400; sahi shakal magar na-maujood par 404.

### Kitne pasport banenge
- Catalog plant aur `other_plant` lines ke; custom (pot, khaad) ke nahi.
- Line ki quantity `PASSPORT_INDIVIDUAL_MAX` (default **10**) tak ho to **har plant ka apna pasport** (`quantity: 1`). Us se zyada (jaise 200 marigold) to poori line ka **ek batch pasport** (`quantity: 200`).
- Stock ghata ya nahi, farq nahi: sale hui hai to track hoti hai.
- QR ka link: `PUBLIC_PASSPORT_URL` + code (`.env` mein set karo).

### `GET /passports/:code`  (**public**, bina login)
QR scan karne par jo page khulta hai:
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
- `plant` catalog se **live** aata hai. `other_plant` ke liye `plant: null`.
- `health` sabse aakhri `diagnosis` se; koi diagnosis na ho to `null`.
- **Void** pasport par sirf `{ code, status: "void", message }` aata hai, plant ki koi detail nahi.

**Is page par kabhi nahi aata:** customer ka naam/phone/address, price, discount, payments, staff ke naam/ids, `isPublic: false` notes, catalog ki internal fields (`mlClasses`, `isSellable`).

### `GET /passports/bill/:number`  (**public**, sakht rate limit: 15/minute)
Jo customer koi detail nahi deta, uski bill ka number hi uski pehchan hai: wo number daal kar apni plants ke codes dekh sakta hai.
```json
{ "success": true, "data": { "billNumber": "PL-2026-0001", "passports": [ { "code": "PP-....", "plantName": "Money Plant", "quantity": 1, "soldAt": "..." } ] } }
```
Sirf `PL-` bill number (quotation par 400). Draft, cancelled aur na-maujood bill sab par ek jaisa **404** (kisi ko andaza na ho). Care ki detail code kholne par milti hai.

### `GET /passports`  (admin, staff)
Query: `q` (code, plant ka naam ya bill number), `status` (`active`/`void`), `plant`, `bill` (id), `page`, `limit`. List mein `history` nahi aati.

### `GET /passports/:code/details`  (admin, staff)
Andar ka poora view: `customer` (naam, phone, city), private notes, history mein staff ke naam, `plant`.

### `GET /passports/:code/qr`  (admin, staff)
`image/png` (QR). Print ke liye.

### `POST /passports/:code/history`  (admin, staff)
```json
{ "type": "diagnosis", "title": "Pest check", "condition": "<conditionId>", "confidence": 0.91, "details": "", "photoUrl": "https://...", "isPublic": true }
```
| Field | Rule |
|---|---|
| `type` | `diagnosis`, `maintenance`, `note` (`sale` sirf system banata hai) |
| `title` / `details` / `condition` | kam az kam ek zaroori |
| `confidence` | 0 se 1 (ML diagnosis ke liye) |
| `isPublic` | `false` ho to sirf staff ko dikhe |

Sabse aakhri `diagnosis` public page par `health` banti hai (`condition` na ho to `isHealthy: true`).
**201:** nayi entry | **404** unknown code | **409** void pasport | **400** unknown condition ya khali entry.

---

## 12. Testing guide (Postman)

### 12.1 Setup

1. Server chalao: `npm run dev` (pehle `npm run seed:reset`).
2. Postman mein **Environment** banao, ye variables rakho:

| Variable | Shuru ki qeemat |
|---|---|
| `baseUrl` | `http://localhost:5000/api` |
| `token` | (khali, login se bharega) |
| `plantId`, `kungiId`, `sectionId`, `inventoryId`, `customerId`, `billId`, `billNumber`, `quotationId`, `passportCode` | (khali) |

3. Collection ke **Authorization** tab mein: Type = `Bearer Token`, Token = `{{token}}`. Isse har request mein header khud lag jata hai. Public requests mein Auth = `No Auth` karo.
4. **Login request ke Tests tab** mein ye likho, taake token khud save ho:
```js
const j = pm.response.json();
pm.environment.set("token", j.token);
```
5. Baqi requests ke Tests tab mein id save karne ke liye (misal):
```js
pm.environment.set("billId", pm.response.json().data._id);
pm.environment.set("billNumber", pm.response.json().data.number);
```
Request URL mein `{{baseUrl}}/bills/{{billId}}` jaisa likho.

Bina Postman ke (curl):
```bash
TOKEN=$(curl -s -X POST http://localhost:5000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@plantify.pk","password":"Admin@12345"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).token')
curl -s http://localhost:5000/api/plants | head -c 600
curl -s -H "Authorization: Bearer $TOKEN" http://localhost:5000/api/inventory?lowStock=true
```

### 12.2 Test flows (is tarteeb se chalao)

Har flow mein "Expected" wahi hai jo aana chahiye. Agar kuch alag aaye to us request ka response paste karke batao.

#### Flow 0: Server
| # | Request | Expected |
|---|---|---|
| 0.1 | `GET {{baseUrl}}/health` | 200, `status: "ok"` |
| 0.2 | `GET {{baseUrl}}/nope` | 404 `Route not found` |

#### Flow 1: Auth
| # | Request | Expected |
|---|---|---|
| 1.1 | `POST /auth/login` admin credentials | 200, `token` (Tests se save) |
| 1.2 | `POST /auth/login` galat password | 401 `Invalid email or password` |
| 1.3 | `GET /auth/me` | 200, `role: "admin"` |
| 1.4 | `POST /auth/register` `{ "name": "Test Customer", "email": "cust@test.com", "password": "Secret@123" }` | 201, `role: "customer"` |
| 1.5 | Register mein `"role": "admin"` bhi bhejo | 201 magar `role` phir bhi `customer` |
| 1.6 | Customer ke token se `GET /inventory` | 403 |
| 1.7 | Bina token `GET /inventory` | 401 |
| 1.8 | Admin token se `POST /auth/staff` `{ "name": "Bilal", "email": "bilal@plantify.pk", "password": "Staff@12345" }` | 201, `role: "staff"` |
| 1.9 | `POST /auth/register` `{ "name": "A", "email": "bad", "password": "123" }` | 400, `details` mein teen fields |

#### Flow 2: Plants (catalog)
| # | Request | Expected |
|---|---|---|
| 2.1 | `GET /plants` (**No Auth**) | 200, 10 plants, har ek par `stockStatus`, `mlClasses` nahi |
| 2.2 | `GET /plants?q=money` | Money Plant mile |
| 2.3 | `GET /plants?category=palm` | Kungi Palm (`out_of_stock`) |
| 2.4 | `GET /plants?sellable=false` | Song of India |
| 2.5 | `GET /plants` (admin token) | har plant par `stockQuantity` aur `mlClasses` bhi |
| 2.6 | `GET /plants/{{plantId}}` | `commonConditions[].condition` mein bimari ki detail |
| 2.7 | `POST /plants` `{ "name": "Test Plant", "price": 500, "category": "indoor" }` | 201 |
| 2.8 | `POST /plants` `{ "name": "No Price" }` (sellable by default) | 400 `price is required when the plant is sellable` |
| 2.9 | `POST /plants` `{ "name": "Dup Label", "price": 1, "mlClasses": [{ "label": "money_plant_healthy" }] }` | 409 (label pehle se kisi aur plant ka) |
| 2.10 | `PATCH /plants/<test plant id>` `{ "price": 550 }` | 200 |
| 2.11 | Staff token se `DELETE /plants/<id>` | 403 (sirf admin) |
| 2.12 | Admin se `DELETE /plants/<id>` | 200 `Plant deactivated`; ab guest ko `GET /plants/<id>` 404 |

#### Flow 3: Conditions
| # | Request | Expected |
|---|---|---|
| 3.1 | `GET /conditions` (No Auth) | 7 bimariyan |
| 3.2 | `GET /conditions?type=fungal` | `root_rot`, `fungal_leaf_spot`, `powdery_mildew` |
| 3.3 | `POST /conditions` `{ "key": "leaf_curl", "name": "Leaf Curl" }` | 201 |
| 3.4 | Wahi dobara | 409 |
| 3.5 | Admin se `DELETE /conditions/<pest_damage id>` | 409 (plants mein use ho raha hai) |
| 3.6 | Admin se `DELETE /conditions/<leaf_curl id>` | 200 |

#### Flow 4: Detection resolver (No Auth)
`POST /detections/resolve`

| # | Body | Expected `status` |
|---|---|---|
| 4.1 | `{ "label": "money_plant_pest_damage", "confidence": 0.92 }` | `identified`, `isHealthy: false`, `condition.key: "pest_damage"`, `canBuy: true` |
| 4.2 | `{ "label": "money_plant_healthy" }` | `identified`, `isHealthy: true`, `confidence: null` |
| 4.3 | `{ "label": "Money-Plant Pest_Damage", "confidence": 0.8 }` | `identified` (label normalize hua) |
| 4.4 | `{ "label": "kungi_palm_pest_damage", "confidence": 0.8 }` | `identified`, `canBuy: false`, `stockStatus: "out_of_stock"`, `alternatives` mein palm/indoor plants |
| 4.5 | `{ "label": "song_of_india_green_healthy" }` | `identified`, `canBuy: false`, `price: null` |
| 4.6 | `{ "label": "money_plant_healthy", "confidence": 0.3 }` | `low_confidence` |
| 4.7 | `{ "label": "not_plant" }` | `not_plant` |
| 4.8 | `{ "label": "mystery_plant" }` | `unknown_label` |
| 4.9 | `{ "label": "" }` | 400 |
| 4.10 | `{ "label": "x", "confidence": 7 }` | 400 |

#### Flow 5: Sections aur Inventory (admin token)
| # | Request | Expected |
|---|---|---|
| 5.1 | `GET /sections` | 3 sections |
| 5.2 | `POST /sections` `{ "name": "Herb Corner", "watering": { "moistureThreshold": 40 } }` | 201 |
| 5.3 | Wahi dobara | 409 |
| 5.4 | `GET /inventory?lowStock=true` | Aloe Vera (4) `isLowStock: true` |
| 5.5 | `GET /inventory?plant={{plantId}}` | Money Plant ki rows; `inventoryId` save karo |
| 5.6 | `PATCH /inventory/{{inventoryId}}/adjust` `{ "delta": 10 }` | 200, quantity 10 barhi |
| 5.7 | Wahi `{ "delta": -10 }` (wapas theek karo) | 200 |
| 5.8 | `{ "delta": -99999 }` | 400 `Insufficient stock for this adjustment` |
| 5.9 | `{ "delta": 0 }` | 400 |
| 5.10 | `POST /inventory` usi plant+section ka dobara | 409 |
| 5.11 | `DELETE /sections/<Indoor Greenhouse id>` | 409 (inventory hai) |

#### Flow 6: Customers (admin ya staff token)
| # | Request | Expected |
|---|---|---|
| 6.1 | `POST /customers` `{ "name": "Ali Khan", "phone": "+92 300-1234567", "city": "Rawalpindi" }` | 201, `phone: "03001234567"`; `customerId` save karo |
| 6.2 | `POST /customers` `{ "name": "Ali Again", "phone": "0300 1234567" }` | **409**, `details.customerId` purana customer |
| 6.3 | `POST /customers` `{ "name": "No Phone", "phone": "" }` | 201, phone nahi |
| 6.4 | `POST /customers` `{ "name": "Bad", "phone": "12" }` | 400 |
| 6.5 | `POST /customers` `{ "name": "A" }` | 400 |
| 6.6 | `GET /customers?q=1234567` | Ali Khan |
| 6.7 | `PATCH /customers/{{customerId}}` `{ "city": "Islamabad" }` | 200 |
| 6.8 | Staff se `DELETE /customers/{{customerId}}` | 403 |

(6.8 ke baad `DELETE` admin se mat karo, aage ke flows mein ye customer chahiye.)

#### Flow 7: Bill banana (draft)
Pehle `GET /plants?q=money` se `plantId` aur `GET /plants?category=palm` se `kungiId` save karo.

| # | Request | Expected |
|---|---|---|
| 7.1 | `POST /bills` `{ "items": [{ "plant": "{{plantId}}", "quantity": 2 }] }` | 201, **bina customer**, `number: "PL-2026-000x"`, `total: 700`, `status: "draft"`, `warnings: []` |
| 7.2 | `POST /bills` `{ "customer": "{{customerId}}", "items": [{ "plant": "{{plantId}}", "quantity": 2, "unitPrice": 300 }], "discount": { "type": "percent", "value": 10 }, "deliveryCharge": 100 }` | `subtotal 600`, `discountAmount 60`, `total 640`, `items[0].listPrice 350` |
| 7.3 | `POST /bills` `{ "items": [{ "kind": "other_plant", "name": "Bonsai Ficus", "unitPrice": 2500, "quantity": 1 }, { "name": "Clay pot", "unitPrice": 150, "quantity": 2 }] }` | 201, `total 2800`, `warnings: []` |
| 7.4 | `POST /bills` `{ "items": [{ "plant": "{{kungiId}}", "quantity": 2 }] }` | **201** (block nahi) + `warnings[0].code: "no_stock"` |
| 7.5 | `POST /bills` `{ "items": [{ "plant": "{{plantId}}", "quantity": 500 }] }` | 201 + `warnings[0].code: "insufficient_stock"`, `available: 120` |
| 7.6 | `POST /bills` Song of India (price nahi) bina `unitPrice` | 400 `has no catalog price` |
| 7.7 | Wahi `unitPrice: 900` ke saath | 201 |
| 7.8 | `POST /bills` `{ "items": [] }` | 400 |
| 7.9 | `quantity: 1.5` / `0` | 400 |
| 7.10 | `"discount": { "type": "percent", "value": 150 }` | 400 |
| 7.11 | Body mein `"total": 1, "number": "PL-1999-0001"` bhi bhejo | 201, magar total/number server ke hi |
| 7.12 | `POST /bills` `{ "type": "quotation", "items": [...], "validUntil": "2026-12-31" }` | `number: "QT-2026-000x"`; `quotationId` save karo |
| 7.13 | `GET /bills/number/{{billNumber}}` | wahi bill |
| 7.14 | `GET /bills/number/pl-2026-7` | 400 (galat format) |
| 7.15 | `GET /bills?status=draft&type=bill` | list, `items` nahi |
| 7.16 | `GET /bills?q=0001` | bill number mein `0001` wali |
| 7.17 | `PATCH /bills/{{billId}}` `{ "items": [{ "plant": "{{plantId}}", "quantity": 4 }], "deliveryCharge": 50 }` | `subtotal 1400`, `total 1450` |
| 7.18 | `PATCH /bills/{{billId}}` `{ "customer": null }` | customer hat gaya |

#### Flow 8: Confirm, payments, cancel (stock ka poora safar)
Pehle Money Plant ka stock note karo: `GET /inventory?plant={{plantId}}` (seed mein 120).

| # | Request | Expected |
|---|---|---|
| 8.1 | `POST /bills` `{ "customer": "{{customerId}}", "items": [{ "plant": "{{plantId}}", "quantity": 2 }] }` | `total 700`; `billId`, `billNumber` save karo |
| 8.2 | `POST /bills/{{billId}}/confirm` `{ "payment": { "amount": 300, "method": "cash" } }` | 200, `status: "confirmed"`, `paymentStatus: "partial"`, `paidAmount: 300`, `balance: 400`, `stock[0].deducted: true`, `passports` mein 2 code |
| 8.3 | `GET /inventory?plant={{plantId}}` | Money Plant **118** |
| 8.4 | Wahi `confirm` dobara | 409 |
| 8.5 | `PATCH /bills/{{billId}}` `{ "notes": "x" }` | 409 (confirmed edit nahi hoti) |
| 8.6 | `POST /bills/{{billId}}/payments` `{ "amount": 401, "method": "cash" }` | 400 `more than the remaining balance (400)` |
| 8.7 | `{ "amount": 400, "method": "easypaisa", "reference": "TXN123" }` | 201, `status: "paid"`, `paidAt` set, `balance: 0` |
| 8.8 | Phir koi bhi payment | 409 `already fully paid` |
| 8.9 | `{ "amount": 0, "method": "cash" }` / `"method": "bitcoin"` | 400 |
| 8.10 | Draft bill par payment | 409 `confirmed bill` |
| 8.11 | `POST /bills/{{billId}}/cancel` `{ "reason": "test" }` | 200, `status: "cancelled"`, `refundDue: 700`, `stockRestoredAt` |
| 8.12 | `GET /inventory?plant={{plantId}}` | Money Plant wapas **120** |
| 8.13 | Cancel dobara | 409 (stock double wapas nahi hota) |
| 8.14 | Kungi Palm (stock nahi) ki bill banao aur `confirm` karo | 200, `stock[0].reason: "no_stock"`, bill phir bhi `confirmed`, stock nahi ghata |
| 8.15 | Money Plant `quantity: 500` ki bill confirm karo | 200, `reason: "insufficient_stock"`, **stock bilkul nahi ghata** (partial nahi) |

#### Flow 9: Quotation se bill
| # | Request | Expected |
|---|---|---|
| 9.1 | `POST /bills` `{ "type": "quotation", "items": [{ "plant": "{{plantId}}", "quantity": 3, "unitPrice": 300 }, { "name": "Pot", "unitPrice": 150, "quantity": 2 }], "discount": { "type": "percent", "value": 10 }, "deliveryCharge": 200 }` | `QT-` number, `total 1280` |
| 9.2 | `POST /bills/{{quotationId}}/confirm` | 409 (pehle convert) |
| 9.3 | `POST /bills/{{quotationId}}/convert` | 201, nayi `PL-` bill **draft**, `total 1280` (rate 300 wahi), `quotationNumber`, `quotation.status: "converted"` |
| 9.4 | Wahi `convert` dobara | 409 |
| 9.5 | `POST /bills/{{quotationId}}/cancel` | 409 (converted) |
| 9.6 | Nayi bill ko `confirm` karo | 200 |
| 9.7 | Normal bill par `convert` | 409 |
| 9.8 | Ek aur quotation `cancel` karo | 200 |

#### Flow 10: Plant Passports
Ek customer wali bill banao: `{ "customer": "{{customerId}}", "items": [{ "plant": "{{plantId}}", "quantity": 2 }, { "kind": "other_plant", "name": "Bonsai Ficus", "unitPrice": 2500, "quantity": 1 }] }` aur `confirm` karo.

| # | Request | Expected |
|---|---|---|
| 10.1 | `confirm` ka response | `passports` mein **3** (2 Money Plant + 1 Bonsai); `code` `PP-XXXX-XXXX`, `url` `.../p/<code>`. Ek `code` `passportCode` mein save karo |
| 10.2 | `GET /passports/{{passportCode}}` (**No Auth**) | 200, `plantName`, `plant.care`, `billNumber`, `history[0].type: "sale"`. **Customer ka naam/phone, price, payments kuch nahi** |
| 10.3 | Bonsai ka code kholo | `plant: null` (catalog se bahar) |
| 10.4 | Code `pp7k4m9qxe` jaisa lowercase bina dash | Phir bhi chalta hai |
| 10.5 | `GET /passports/PP-ZZZZ-ZZZZ` | 404 |
| 10.6 | `GET /passports/hello` | 400 |
| 10.7 | `GET /passports/bill/{{billNumber}}` (**No Auth**) | 200, us bill ke 3 `passports` (sirf code, naam, quantity, soldAt) |
| 10.8 | Draft bill ka number / `PL-2099-9999` | 404 (dono par ek jaisa) |
| 10.9 | `QT-2026-0001` | 400 |
| 10.10 | `GET /bills/{{billId}}/passports?qr=true` | har ek ke saath `qr: "data:image/png;base64,..."` |
| 10.11 | `POST /bills/{{billId}}/passports` | 200, `created: 0` (kuch dobara nahi bana) |
| 10.12 | `POST /passports/{{passportCode}}/history` `{ "type": "diagnosis", "title": "Pest check", "condition": "<pest_damage id>", "confidence": 0.91 }` | 201 |
| 10.13 | `POST ... /history` `{ "type": "note", "title": "Phone par bataya", "isPublic": false }` | 201 |
| 10.14 | Phir `GET /passports/{{passportCode}}` (No Auth) | `history` mein diagnosis (condition ke saath), `health.isHealthy: false`; **private note nahi**, staff ka id nahi |
| 10.15 | `POST ... /history` `{ "type": "diagnosis", "title": "Recovered" }` | phir public: `health.isHealthy: true` |
| 10.16 | `{ "type": "sale", "title": "x" }` | 400 |
| 10.17 | `{ "type": "note" }` | 400 |
| 10.18 | `GET /passports/{{passportCode}}/details` (admin) | `customer` ka naam/phone, private note, staff ke naam |
| 10.19 | Wahi bina token | 401 |
| 10.20 | `GET /passports/{{passportCode}}/qr` (admin) | PNG image (Postman mein image dikhegi) |
| 10.21 | `GET /passports?bill=<billId>` | 3 passports |
| 10.22 | Bill `cancel` karo | 200 |
| 10.23 | `GET /passports/{{passportCode}}` (No Auth) | sirf `{ code, status: "void", message }` |
| 10.24 | `GET /passports/bill/{{billNumber}}` | 404 (cancelled) |
| 10.25 | `POST ... /history` void pasport par | 409 |
| 10.26 | `GET /passports/bill/PL-2099-0001` ko 20 baar jaldi chalao (Runner se) | ~15 ke baad **429** |

Quantity > 10 ka batch pasport dekhne ke liye Rose (Desi) ki `quantity: 25` ki bill confirm karo: `passports` mein sirf **1** (`quantity: 25`).

#### Flow 11: Permissions ka matrix (customer token se)
Customer ka token (Flow 1.4) lagao:

| Request | Expected |
|---|---|
| `GET /plants`, `GET /conditions`, `POST /detections/resolve`, `GET /passports/<code>` | 200 (public) |
| `POST /plants`, `GET /inventory`, `GET /customers`, `GET /bills`, `POST /bills/<id>/confirm`, `GET /passports`, `GET /passports/<code>/details` | **403** |
| Bina token wahi staff routes | **401** |

### 12.3 Test ke baad ki safai
Test data hatane ke liye `npm run seed:reset` (users nahi chhoota). Is se plants/conditions/sections/inventory saaf hote hain, magar **bills, customers, passports nahi**. Wo saaf karne ke liye MongoDB Compass mein collections `bills`, `customers`, `passports`, `counters` khali kar do (ya test database alag rakho).

---

## 13. Reference: enums aur rules

| Cheez | Qeematein |
|---|---|
| Plant `category` | `indoor`, `outdoor`, `flowering`, `succulent`, `palm`, `herb`, `fruit`, `seasonal`, `other` |
| `care.difficulty` | `easy`, `medium`, `hard` |
| `care.placement` | `indoor`, `outdoor`, `both` |
| `care.sunlight.level` | `low`, `indirect`, `partial`, `full` |
| `care.water.overwateringRisk`, `care.humidity` | `low`, `medium`, `high` |
| `care.bestSeason`, routine `season` | `spring`, `summer`, `monsoon`, `autumn`, `winter` (routine mein `all` bhi) |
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
| History `type` | `sale` (sirf system), `diagnosis`, `maintenance`, `note` |
| Detection `status` | `identified`, `low_confidence`, `not_plant`, `unknown_label` |
| Roles | `admin`, `staff`, `customer` |

### `.env` ki settings jo API ke behaviour ko badalti hain

| Variable | Default | Asar |
|---|---|---|
| `PORT` | 5000 | Server ka port |
| `MONGODB_URI` | (zaroori) | Database |
| `JWT_SECRET` | (zaroori, 32+ characters) | Token ka secret |
| `JWT_EXPIRES_IN` | `7d` | Token ki umar |
| `CLIENT_ORIGINS` | `http://localhost:5173` | CORS: jin websites ko ijazat |
| `DETECTION_MIN_CONFIDENCE` | 0.6 | Isse kam confidence par `low_confidence` |
| `PUBLIC_PASSPORT_URL` | `http://localhost:5173/p/` | QR ka link (website ka route) |
| `PASSPORT_INDIVIDUAL_MAX` | 10 | Is se zyada quantity par batch pasport |

### Mukhtasar business rules
1. **Bill kabhi stock ki wajah se block nahi hoti.** Nursery wohi bechti hai jo physically maujood ho. Stock sirf tab ghatta hai jab poori quantity maujood ho, warna us line par nahi.
2. **Stock kabhi negative nahi hota**, chahe do bills ek saath bechein.
3. **Cancel par stock wahin wapas** jata hai jahan se ghata tha.
4. **Payment kabhi overpay nahi hoti**, aur do payments ek saath aane par bhi hisaab ghalat nahi hota.
5. **Quotation ka rate customer se wada hai**: convert par wahi rate rehta hai.
6. **Public Plant Passport par kabhi customer ki detail, price ya payments nahi.** Bill number hi un customers ki pehchan hai jo koi detail nahi dete.
7. **Delete ki jagah deactivate/cancel**: plants, customers, bills record ke taur par rehte hain.

---

## 14. Aam errors aur hal

| Alamat | Wajah / hal |
|---|---|
| `Cannot find module 'qrcode'` | `npm install` chalao (naya package) |
| 401 `Login required` / `Invalid or expired token` | Dobara login karke naya token lo; header `Authorization: Bearer <token>` |
| 403 `You do not have permission` | Is route ke liye admin/staff chahiye |
| 400 `Validation failed` + `details` | `details` mein dekho kaunsi field galat hai |
| 409 `Duplicate value for ...` | Wo qeemat (email, phone, label, key, naam) pehle se maujood hai |
| 400 `Invalid id` | `_id` 24 hex characters ki ho |
| `GET /plants?q=...` kuch na de ya error | Text index chahiye: `npm run seed:reset` ek baar chalao (indexes theek karta hai) |
| Plants mein `careInfo` dikhe, `care` nahi | Purana seed hai: `npm run seed:reset` |
| `warnings` mein `no_stock` | Bill ban gayi hai, bas us line par stock nahi ghatega. Inventory mein stock jodo ya line chhor do |
| Confirm par `passportError` | Bill confirm hai; `POST /bills/:id/passports` se pasport dobara banao |
| CORS error browser mein | `.env` ke `CLIENT_ORIGINS` mein frontend ka origin jodo (Postman par CORS nahi lagta) |
| 429 | Rate limit: thori der baad try karo |

---

## 15. Testing ki sachchi halat

- Ye sab endpoints **in-memory fake store aur stubs** ke saath automated tests se parkhe gaye hain (validation, hisaab, stock ka atomic ghatna, rollback, payments, quotation convert, cancel par stock wapas, pasport privacy/leaks, rate limit). Pichle sab test suites pass hain.
- **Real MongoDB par abhi tak koi test nahi hua** (development environment mein MongoDB chalana mumkin nahi tha). Isliye upar ke Postman flows tumhari machine par **pehli asli test** hain. Agar kisi step par kuch alag aaye to us request ka response aur terminal ka error batao.
- Ek maloom limitation: transactions ke baghair beech mein DB error par stock/bill ko wapas pichli halat mein laya jata hai (compensation). MongoDB Atlas par chaho to baad mein asli transactions laga sakte hain.