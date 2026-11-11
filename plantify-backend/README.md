# Plantify Backend (Starter)

Shared REST API for the **admin desktop app**, **website** and **mobile app**.
Stack: Node.js + Express + MongoDB (Mongoose), JavaScript (ES modules).

## Setup

```bash
npm install
cp .env.example .env      # phir .env mein MONGODB_URI aur JWT_SECRET set karo
npm run seed              # admin user + sample sections/plants/inventory
npm run dev               # http://localhost:5000/api/health
```

Seed ke baad login: `admin@plantify.pk` / `Admin@12345` (`.env` mein badal sakte ho). **Production mein password zaroor badlo.**

## Folder structure

```
src/
  config/        env validation, db connection
  models/        User, Plant, Section, Inventory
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
| GET/POST/PATCH | `/api/sections` | admin, staff |
| DELETE | `/api/sections/:id` | admin |
| GET | `/api/inventory?plant=&section=&lowStock=true` | admin, staff |
| POST | `/api/inventory` | admin, staff |
| PATCH | `/api/inventory/:id` | admin, staff |
| PATCH | `/api/inventory/:id/adjust` body `{ "delta": -3 }` | admin, staff |
| DELETE | `/api/inventory/:id` | admin |

Responses: `{ success: true, data, meta? }` ya error par `{ success: false, message, details? }`.

## Naya module kaise add karein

1. `models/X.js`
2. `controllers/x.controller.js`
3. `routes/x.routes.js` (zod schema + `protect`/`authorize`)
4. `routes/index.js` mein `router.use('/x', xRoutes)`

## Next modules (roadmap)

- Customer, Order, Bill/Quotation (QR print ke saath)
- PlantPassport (Plant ID + lifecycle)
- Supplier + LedgerEntry (seed ledger)
- Campaign (map tracking)
- Irrigation endpoints (ESP32 ke liye device token)
- Image upload (Cloudinary)
