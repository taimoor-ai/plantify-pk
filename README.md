# 🌱 Plantify.pk

**Plant. Predict. Prosper.**

An AI-driven plant e-commerce, smart nursery management and plant lifecycle platform, built as a Final Year Project (BSCS) at KICSIT and designed to run a real nursery business in Pakistan.

> Status: 🚧 In active development

---

## Why Plantify?

Traditional nurseries in Pakistan still run on handwritten quotations and bills, paper seed registers, manual watering and word-of-mouth sales. Plantify digitizes the whole nursery, from the first seed purchase to the plant sitting in a customer's home.

## Four Pillars

| Pillar | What it does |
|--------|--------------|
| 🌐 **Website** | Online storefront, AI chatbot that recommends plants from the nursery's own inventory, lawn estimate and application flow |
| 📱 **Mobile App** (Android + iOS) | Plant identification, disease detection with Grad-CAM explainability, chatbot, purchases, My Plants |
| 🖥️ **Admin Desktop App** | Inventory, digital quotation and billing with QR, seed supplier ledger, sales and demand prediction, marketing campaigns map |
| 💧 **Smart Irrigation** | ESP32 based, section-wise watering driven by soil moisture, with rain-forecast delay |

## Flagship Features

- **Plant Passport**: every plant sold gets a Plant ID and a QR code printed on the smart bill, linking to a digital lifecycle record (care profile, diagnosis history, maintenance history, ownership transfer).
- **Corporate Plant Rental**: contracts, plant-to-site assignment, QR-scan maintenance visits and recurring billing for offices, banks and hotels.
- **Plant disease detection**: MobileNetV2 classifier trained on a self-collected nursery dataset, with Grad-CAM to show *where* the problem is.
- **Seed supplier ledger**: running account with seed companies (invoices add, payments subtract) with monthly sync.
- **Campaigns map**: live tracking of marketing campaigns (e.g. plants per six in a cricket tournament) on a Pakistan map.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Backend | Node.js, Express, MongoDB (Mongoose), JWT, Zod |
| Website / Admin UI | React |
| Admin Desktop | Electron + React |
| Mobile | Flutter |
| ML | Python, TensorFlow/Keras (MobileNetV2), Grad-CAM |
| Hardware | ESP32, soil moisture sensors, relays, solenoid valves |

## Repository Structure

```
plantify/
├── backend/             # REST API (Express + MongoDB)
├── website/             # Customer web storefront
├── admin-desktop/       # Electron admin app
├── mobile-app/          # Flutter app
├── ml/                  # Dataset tools, training notebooks, model serving
├── irrigation-firmware/ # ESP32 code
└── docs/                # Proposal, diagrams, API docs
```

## Getting Started (Backend)

```bash
cd backend
npm install
cp .env.example .env     # set MONGODB_URI and JWT_SECRET
npm run seed
npm run dev              # http://localhost:5000/api/health
```

See [`backend/README.md`](backend/README.md) for the endpoint list.

## Roadmap

- [x] Project proposal and defence
- [x] Backend starter (auth, roles, plants, sections, inventory)
- [ ] Billing and quotation with QR, Plant Passport
- [ ] Supplier ledger
- [ ] Admin desktop app
- [ ] Website and chatbot
- [ ] ML model v2 and mobile app
- [ ] Smart irrigation prototype
- [ ] Campaigns map and corporate rental

## Author

**Taimoor Arshad**, BSCS, Dr. A.Q. Khan Institute of Computer Sciences & Information Technology (KICSIT), Kahuta.

## License

Copyright (c) 2026 Taimoor Arshad. All rights reserved. This is a private academic and commercial project; code may not be copied or reused without permission.
