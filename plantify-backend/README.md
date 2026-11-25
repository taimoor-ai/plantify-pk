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
| POST | `/api/bills/:id/confirm` body `{ "payment": { "amount": 500, "method": "cash" } }` (payment optional) | admin, staff |
| POST | `/api/bills/:id/payments` body `{ "amount", "method", "reference?", "note?" }` | admin, staff |
| POST | `/api/bills/:id/convert` (quotation -> naya draft bill) | admin, staff |
| POST | `/api/bills/:id/cancel` body `{ "reason": "..." }` | admin, staff |
| GET | **`/api/passports/:code`** (QR scan; Plant ID jaise `PP-7K4M-9QXE`) | **public** |
| GET | **`/api/passports/bill/:number`** (bill number se us bill ki plants ke codes) | **public**, sakht rate limit |
| GET | `/api/passports?q=&status=&bill=` | admin, staff |
| GET | `/api/passports/:code/details` (customer, private notes, staff naam) | admin, staff |
| GET | `/api/passports/:code/qr` (QR ki PNG image) | admin, staff |
| POST | `/api/passports/:code/history` (diagnosis / maintenance / note) | admin, staff |
| GET | `/api/bills/:id/passports?qr=true` (bill par print ke liye QR data-URL) | admin, staff |
| POST | `/api/bills/:id/passports` (jo na bane hon dobara banao) | admin, staff |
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
- **Status flow**: `draft` -> `confirmed` -> `paid` (ya `cancelled`). Quotation: `draft` -> `converted` (ya `cancelled`). Bill delete nahi hoti, cancel hoti hai (hisaab ka record).
- **Edit**: sirf `draft`. Update conditional hai: agar isi dauran koi bill confirm kar de to edit 409 deti hai.

### Confirm (Step 3)

`POST /api/bills/:id/confirm`: bill ko atomically claim karta hai (do log ek saath confirm nahi kar sakte), phir har catalog-plant line ka stock ghatata hai.

- Har row par conditional atomic update (`quantity >= take`), isliye stock kabhi negative nahi hota, chahe do bills ek saath bechein.
- `section` di ho to us section se, warna jahan stock ho (sabse zyada wale se shuru), zaroorat par kai sections se.
- **Poori quantity maujood na ho to us line par stock bilkul nahi ghatta** (partial nahi). Bill phir bhi confirm hoti hai; response ke `stock` mein har line ka natija hai (`deducted`, ya `reason`: `no_stock` / `insufficient_stock` / `not_tracked`) aur line par `stockNote` save hota hai.
- Kahan se kitna ghata, wo `items[].stockDeductions` mein save hota hai, taake cancel par bilkul wahi wapas jaye.
- Beech mein DB error aaye to ghata hua stock wapas aur bill dobara `draft`. (Ye compensation tareeqa hai; Atlas par transactions baad mein laga sakte hain.)

### Payments

- `amount > 0`, aur baqi raqam (`balance`) se zyada nahi ho sakti. Poori raqam ada hote hi status `paid` aur `paidAt`.
- Compare-and-swap update: do payments ek saath aayen to bhi hisaab ghalat nahi hota. Decimal (0.1 + 0.2) safe hai.
- Bill par virtuals: `balance`, `paymentStatus` (`unpaid` / `partial` / `paid`).
- Methods: `cash`, `bank_transfer`, `easypaisa`, `jazzcash`, `cheque`, `card`, `other`.
- `confirm` ke saath `payment` bhej do to counter par ek hi call mein confirm + pehli payment.

### Quotation -> Bill

`POST /api/bills/:id/convert`: quotation `converted` ho jati hai aur nayi `PL-` bill `draft` mein banti hai. Lines, rate (quoted price), discount aur delivery wahi rehte hain; `quotationNumber`/`fromQuotation` se link hota hai.

### Cancel

- `draft` / quotation: seedhi cancel.
- `confirmed` / `paid`: stock wahi wapas jata hai jahan se ghata tha, `stockRestoredAt` set hota hai, aur agar paise aa chuke the to `refundDue` mein wapas karne wali raqam likhi jati hai (payments ka record rehta hai).
- Dobara cancel 409 deti hai (stock double wapas nahi hota).
- **Public nahi**: saare `/api/bills` routes staff-only hain. Public URL (Plant Passport) par customer ya paise ki koi cheez nahi aayegi.

## Plant Passport (Step 4)

Har bechi gayi plant ka digital pasport. **Bill confirm hote hi khud ban jata hai**; confirm ke response mein `passports` (code + url) aate hain jo bill par QR ke saath chhapte hain.

- **Plant ID**: `PP-7K4M-9QXE`. Random hai (8 characters, 0/O/1/I/L ke baghair), isliye guess nahi hota. Sequential bill number se alag cheez hai. Hath se likha ya lowercase/spaces ke saath bhi chalta hai (`pp 7k4m 9qxe`).
- **QR** isi link ko encode karta hai: `PUBLIC_PASSPORT_URL` + code (`.env` mein website ka route set karo).
- **Kin lines ka**: catalog plant aur catalog-se-bahar plant (`other_plant`). Custom (pot, khaad) ka nahi. Stock ghata ya nahi, farq nahi: sale hui hai to track hoti hai.
- **Kitne**: line ki quantity `PASSPORT_INDIVIDUAL_MAX` (default 10) tak ho to har plant ka apna pasport/QR. Us se zyada (jaise 200 marigold) to poori line ka ek **batch** pasport (`quantity` ke saath).
- **Dobara banana safe**: `POST /api/bills/:id/passports` sirf wahi banata hai jo pehle se na hon. Confirm ke waqt pasport fail ho to confirm khatam nahi hoti (`passportError` aata hai), baad mein isse recover karo.
- **Cancel par void**: bill cancel ho to uske pasport `void` ho jate hain; public page par sirf "no longer valid" dikhta hai.

### Public page par kya dikhta hai (aur kya kabhi nahi)

- **Dikhta hai**: plant ka naam, care profile aur routine (catalog se live), aam bimariyan, history (sale, diagnosis, maintenance, public notes), sehat ka khulasa, aur bill number (sirf hawala).
- **Kabhi nahi**: customer ka naam/phone/address, price, discount, payments, staff ke naam/ids, `isPublic: false` notes, catalog ki internal fields (`mlClasses`, `isSellable`).
- Jo customer koi detail nahi deta, uski bill ka number hi uski pehchan hai: website par bill number daal kar apni plants ke codes mil jate hain (`GET /api/passports/bill/PL-2026-0007`). Sequential numbers ko ek ek karke try karna mehnga banane ke liye us route par 15 requests/minute ki limit hai, aur draft/cancelled/na-maujood bill sab par ek jaisa 404 aata hai. Agar baad mein chaho to bill par chhota secret code bhi laga sakte hain.

### History (zindagi ka record)

Staff `POST /api/passports/:code/history` se `diagnosis` (condition aur ML `confidence` ke saath), `maintenance` ya `note` jodta hai. `isPublic: false` ho to sirf staff ko dikhta hai. `sale` entry sirf system banata hai.

## Naya module kaise add karein

1. `models/X.js`
2. `controllers/x.controller.js`
3. `routes/x.routes.js` (zod schema + `protect`/`authorize`)
4. `routes/index.js` mein `router.use('/x', xRoutes)`

## Next modules (roadmap)

- Image upload + ML service (FastAPI) se `/detections/resolve` ko jorna
- Passport: owner claim / "My Plants" (login ke baad), ownership transfer, customer-side diagnosis upload
- Supplier + LedgerEntry (seed ledger)
- Campaign (map tracking)
- Irrigation endpoints (ESP32 ke liye device token)
- Image upload (Cloudinary)
