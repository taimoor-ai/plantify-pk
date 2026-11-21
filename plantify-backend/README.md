# Plantify Backend (Starter)

Shared REST API for the **admin desktop app**, **website** and **mobile app**.
Stack: Node.js + Express + MongoDB (Mongoose), JavaScript (ES modules).

## Setup

```bash
npm install
cp .env.example .env      # phir .env mein MONGODB_URI aur JWT_SECRET set karo
npm run seed:reset        # admin user + sections, bimariyan, plants (labels ke saath), inventory
npm run dev               # http://localhost:5000/api/health
```

Seed ke baad login: `admin@plantify.pk` / `Admin@12345` (`.env` mein badal sakte ho). **Production mein password zaroor badlo.**

> **Purana seed chala chuke ho?** Plant model badal gaya hai (`careInfo` ki jagah `care`, naye fields). Isliye ek baar `npm run seed:reset` chalao. Ye sections/plants/conditions/inventory saaf karke naye sire se banata hai (users ko nahi chhoota). Normal `npm run seed` safe hai aur dobara chalane par duplicate nahi banata.

## Folder structure

```
src/
  config/        env validation, db connection
  models/        User, Plant, Condition, Section, Inventory
  services/      availability (stock status, alternatives)
  controllers/   request handlers
  routes/        route definitions + zod validation
  middleware/    auth (JWT + roles), validate, error handler
  utils/         ApiError, asyncHandler, pagination
  scripts/       seed.js
  app.js         express app
  server.js      entry point
```

## Roles

| Role     | Kya kar sakta hai                                      |
|----------|--------------------------------------------------------|
| admin    | sab kuch, staff accounts banana, delete                |
| staff    | plants, sections, inventory create/update              |
| customer | register/login, public plant catalog dekhna            |

Public `/auth/register` hamesha `customer` banata hai. Admin/staff sirf `POST /api/auth/staff` se (admin token chahiye).

## Endpoints

Auth header: `Authorization: Bearer <token>`

| Method | Path | Access |
|--------|------|--------|
| GET | `/api/health` | public |
| POST | `/api/auth/register` | public |
| POST | `/api/auth/login` | public |
| GET | `/api/auth/me` | login |
| POST | `/api/auth/staff` | admin |
| GET | `/api/plants?q=&category=&minPrice=&maxPrice=&page=&limit=` | public |
| GET | `/api/plants/:id` | public |
| POST / PATCH | `/api/plants`, `/api/plants/:id` | admin, staff |
| DELETE | `/api/plants/:id` (soft delete) | admin |
| GET | `/api/conditions?type=&q=` , `/api/conditions/:id` | public (active only) |
| POST / PATCH | `/api/conditions`, `/api/conditions/:id` | admin, staff |
| DELETE | `/api/conditions/:id` (agar kisi plant mein use ho raha ho to 409) | admin |
| **POST** | **`/api/detections/resolve`** body `{ "label": "...", "confidence": 0.92 }` | public |
| GET | `/api/customers?q=&type=&includeInactive=` (naam/phone/company search) | admin, staff |
| POST / PATCH | `/api/customers`, `/api/customers/:id` | admin, staff |
| DELETE | `/api/customers/:id` (soft delete) | admin |
| POST | `/api/bills` (bill ya quotation, draft banti hai) | admin, staff |
| GET | `/api/bills?type=&status=&customer=&q=&from=&to=` | admin, staff |
| GET | `/api/bills/:id`, `/api/bills/number/PL-2026-0007` | admin, staff |
| PATCH | `/api/bills/:id` (sirf draft) | admin, staff |
| POST | `/api/bills/:id/cancel` body `{ "reason": "..." }` (abhi sirf draft) | admin, staff |
| GET/POST/PATCH | `/api/sections` | admin, staff |
| DELETE | `/api/sections/:id` | admin |
| GET | `/api/inventory?plant=&section=&lowStock=true` | admin, staff |
| POST | `/api/inventory` | admin, staff |
| PATCH | `/api/inventory/:id` | admin, staff |
| PATCH | `/api/inventory/:id/adjust` body `{ "delta": -3 }` | admin, staff |
| DELETE | `/api/inventory/:id` | admin |

Responses: `{ success: true, data, meta? }` ya error par `{ success: false, message, details? }`.

## Plant, Condition, Inventory: teen alag layers

| Collection | Kya hai |
|---|---|
| **Plant** | Knowledge base: naam, care, routine, aam bimariyan, ML labels. Nursery ke paas ho ya na ho. `isSellable: false` ho to sirf information (price zaroori nahi) |
| **Condition** | Bimari/masla (pest_damage, yellowing, leaf_scorch ...): symptoms, causes, treatment steps, prevention. Ek condition kai plants par lagu hoti hai |
| **Inventory** | Stock: plant + section + quantity. Total stock hamesha yahin se calculate hota hai |

### ML labels kaise jurte hain

Har plant ke `mlClasses` mein model ke exact class names hote hain:

```json
"mlClasses": [
  { "label": "money_plant_healthy",     "condition": null },
  { "label": "money_plant_pest_damage", "condition": "<Condition _id>" }
]
```

- `condition: null` ka matlab **healthy**
- Labels automatically normalize hote hain (`"Money-Plant Healthy"` -> `money_plant_healthy`)
- Ek label sirf ek plant ka ho sakta hai (database level par unique)
- Model ki spelling jaisi hai wahi rakho (jaise `draecena_makai_patta_healthy`), warna match nahi hoga

**Labels check karna** (training ke baad Colab mein `json.dump(class_names, open('labels.json','w'))`):

```bash
npm run check-labels -- labels.json
```
Ye batata hai kaunse model labels database mein **MISSING** hain, aur kaunse database labels model mein nahi hain (spelling ka farq).

### Detection flow: `POST /api/detections/resolve`

App model ka label (aur confidence) bhejti hai. Response mein hamesha `status` hota hai:

| status | Matlab | App kya dikhaye |
|---|---|---|
| `identified` | Plant mil gayi | `plant` (care), `detected.condition` (null = healthy), `careRoutine`, `availability`, `alternatives` |
| `low_confidence` | Confidence `DETECTION_MIN_CONFIDENCE` (default 0.6) se kam | "Dobara saaf photo lein" |
| `not_plant` | Photo mein plant nahi | "Plant nazar nahi aaya" |
| `unknown_label` | Model ne pehchana magar database mein nahi | "Pehchan hui, magar details abhi available nahi" (server log mein warning aati hai) |

`identified` mein `availability.canBuy` false ho (stock khatam ya `isSellable: false`) to `alternatives` mein same category ke available plants aate hain.

Plants list/detail mein `stockStatus` (`in_stock` / `low_stock` / `out_of_stock`) aata hai; exact quantity sirf staff ko. Customers ko `mlClasses` nahi dikhti.

## Billing (Step 2)

- **Bill number**: `PL-2026-0001` (bill) aur `QT-2026-0001` (quotation). Har type + saal ka alag atomic counter. Saal Pakistan ke waqt se.
- **Customer optional**: bina detail wale customer ki bill bina `customer` ke banti hai. Bill number hi uski pehchan hai.
- **Items (3 tarah ki lines)**:
  1. Catalog ki plant: `{ plant, quantity, section?, unitPrice?, affectsStock? }`. Naam aur rate snapshot hota hai; `unitPrice` se bargaining wala rate. Catalog mein price na ho to `unitPrice` dena zaroori.
  2. Catalog mein nahi wali plant: `{ "kind": "other_plant", name, unitPrice, quantity }`. Bill aur records mein track hoti hai, stock nahi ghatta.
  3. Custom (pot, khaad, service): `{ name, unitPrice, quantity }`. Na stock, na passport.
- **Bill kabhi stock ki wajah se block nahi hoti.** Catalog plant ka stock na ho (inventory row nahi, 0, ya kam) to bill phir bhi banti hai aur response mein `warnings` aati hain (`no_stock` / `insufficient_stock`). Confirm par (Step 3) stock sirf tab ghatega jab poori quantity maujood ho; warna us line par stock nahi ghatega. `affectsStock: false` bhej kar kisi line ka stock manually band kar sakte ho.
- **Hisaab server par**: `subtotal`, `discountAmount` (amount ya percent, subtotal se zyada nahi), `deliveryCharge`, `total`. Client ka bheja hua total/number ignore hota hai.
- **Edit/cancel**: sirf `draft`. Bill delete nahi hoti, cancel hoti hai (hisaab ka record). Confirm, payments aur stock minus Step 3 mein.
- **Public nahi**: saare `/api/bills` routes staff-only hain. Public URL (Plant Passport) par customer ya paise ki koi cheez nahi aayegi.

## Naya module kaise add karein

1. `models/X.js`
2. `controllers/x.controller.js`
3. `routes/x.routes.js` (zod schema + `protect`/`authorize`)
4. `routes/index.js` mein `router.use('/x', xRoutes)`

## Next modules (roadmap)

- Image upload + ML service (FastAPI) se `/detections/resolve` ko jorna
- Customer, Order, Bill/Quotation (QR print ke saath)
- PlantPassport (Plant ID + lifecycle)
- Supplier + LedgerEntry (seed ledger)
- Campaign (map tracking)
- Irrigation endpoints (ESP32 ke liye device token)
- Image upload (Cloudinary)
