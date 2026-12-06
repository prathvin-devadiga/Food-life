# ShelfLife — Dynamic Food Rescue Pricing Engine

**Good food. Bad timing. Better endings.**

ShelfLife is a MERN-stack platform that eliminates retail food waste by combining **time-based dynamic markdowns** with **automated NGO donation routing**. Neighborhood grocery stores list near-expiry food items whose prices decay linearly toward a floor price as expiry approaches. Shoppers lock deals with atomic stock reservations and 4-digit pickup codes, while unsold food automatically transfers to local food banks once it passes its donation cutoff.

---

## UN Sustainable Development Goals (SDG) Alignment

- **SDG 12 — Responsible Consumption & Production:** Cuts retail food waste through automated per-minute price decay and transparent surplus inventory.
- **SDG 2 — Zero Hunger:** Routes unsold, still-edible grocery batches past their donation cutoff straight to local NGOs and food banks at zero cost.
- **SDG 1 — No Poverty:** Makes fresh bakery, dairy, produce, and ready meals affordable for nearby households at up to 80% off.

---

## Architecture Diagram

```
+-------------------------------------------------------------------+
|                     React 18 + Vite Frontend                      |
|  Landing | Marketplace (SSE) | Item Curve (Recharts) | Dashboards |
+---------------------------------+---------------------------------+
                                  |  HTTP /api/* & SSE /api/stream
                                  v  (Vite proxy -> localhost:5000)
+-------------------------------------------------------------------+
|                  Node.js + Express API (ESM)                      |
|  Auth (JWT + bcryptjs) | Atomic Reserve | Geo Query | Aggregation |
|  node-cron (1-min tick: price decay + donation cutoff + expiry)   |
+----------------+--------------------------------+-----------------+
                 |                                |
                 v                                v
+--------------------------------+   +------------------------------+
|  MongoDB (Mongoose ODM)        |   | Realtime Layer               |
|  - users (2dsphere)            |   | - MongoDB Change Streams     |
|  - items (2dsphere, status/exp)|   | - EventEmitter fallback      |
|  - reservations (TTL index)    |   |   (for standalone Mongo)     |
|  - donations                   |   +------------------------------+
+--------------------------------+
```

---

## MongoDB Features Used

1. **TTL Index (`reservations.expiresAt`):**
   Unclaimed reservations carry `{ expiresAt: 1 }` with `expireAfterSeconds: 0` and `partialFilterExpression: { status: "reserved" }`. MongoDB automatically purges abandoned reservations after 2 hours, and ShelfLife reconciles deleted reservations to release stock back to the item.
2. **Change Streams with EventEmitter Fallback (`GET /api/stream`):**
   On startup, ShelfLife attempts `Item.watch()`, `Donation.watch()`, and `Reservation.watch()` to stream DB changes over Server-Sent Events (SSE). When running against standalone MongoDB (such as `mongodb-memory-server`), it gracefully falls back to an in-process `EventEmitter` so live price ticks still stream to every connected browser.
3. **Atomic Stock Decrement (`findOneAndUpdate`):**
   `POST /api/items/:id/reserve` uses `Item.findOneAndUpdate({ _id, status: "active", quantity: { $gte: qty } }, { $inc: { quantity: -qty } })` so concurrent buyers can never oversell the same unit. NGO claims use the same atomic pattern (`status: "offered"` → `"claimed"`, returning `409 Conflict` to concurrent second claimers).
4. **Aggregation Pipelines (`GET /api/impact`):**
   Multi-stage `$match`, `$lookup`, `$unwind`, and `$group` pipelines calculate total `kgRescued` (sales + donations), `mealsEnabled` (`kg ÷ 0.4`), `revenueRecovered`, `activeStock`, and `donationBundles`.
5. **Geospatial Queries (`2dsphere` + `$near`):**
   `GET /api/items?lat=...&lng=...` queries the `2dsphere` index on `items.location` using `$near` to sort active surplus listings nearest to the shopper first.

---

## Dynamic Pricing Formula

```js
const elapsed = clamp((now - listedAt) / (expiryAt - listedAt), 0, 1);
const discount = Math.min(floorDiscountPct, elapsed * 100);
const currentPrice = Math.max(minPrice, originalPrice * (1 - discount / 100));
```

A `node-cron` job executes every minute (`* * * * *`):
- Recalculates `currentPrice` for all `active` items, appends `{ at, price }` to `priceHistory`, and broadcasts SSE updates.
- Moves `active` items past `donationCutoffAt` (with `quantity > 0`) to `status: "donation"` and creates an `offered` `Donation` bundle.
- Marks items past `expiryAt` as `expired` and zero-stock items as `sold-out`.

---

## Quick Start (Zero-Setup Demo Mode)

### Prerequisites
- Node.js 18+ (tested on Node 24) and npm.
- Optional: MongoDB URI in `server/.env` (if omitted, `mongodb-memory-server` starts automatically with seeded demo data).

### Installation & Run

```bash
# 1. Install root, server, and client dependencies
npm install
npm --prefix server install
npm --prefix client install

# 2. (Optional) Configure environment variables
cp server/.env.example server/.env

# 3. Start both backend (http://localhost:5000) and frontend (http://localhost:5173)
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Demo Credentials

All demo accounts share password **`Demo123!`** and have one-click pre-fill buttons on `/auth`:

| Role | Email | Password |
| :--- | :--- | :--- |
| **Store** | `store@shelflife.test` | `Demo123!` |
| **Buyer** | `buyer@shelflife.test` | `Demo123!` |
| **NGO** | `ngo@shelflife.test` | `Demo123!` |

Demo mode seeds 6 active items with staggered expiries (`4h`, `5h`, `8h`, `10h`, `14h`, `28h` from startup) so prices are visibly mid-decay, plus 1 offered donation bundle.

---

## End-to-End Demo Walkthrough

1. **Landing & Impact (`/`):** Review the live rescue counters, 3-step lifecycle, and SDG 12 / SDG 2 / SDG 1 badges.
2. **Live Marketplace (`/market`):** Filter by category (`Bakery`, `Dairy`, etc.), search by name, or click **Sort by Nearest** (geospatial `$near`). Leave the tab open to watch prices flash and tick down live via SSE as the 1-minute cron fires.
3. **Price Decay Curve & Reserve (`/items/:id`):** Click any item to inspect its Recharts curve (recorded `priceHistory` + projected decay to `minPrice`). Sign in as **Buyer** (`buyer@shelflife.test`), choose a quantity, and click **Reserve Now** to receive a **4-digit pickup code**.
4. **Store Verification (`/store`):** Sign in as **Store** (`store@shelflife.test`). Under *Incoming Buyer Reservations*, enter the buyer's 4-digit code and click **Confirm**. Create a new item using the **Quick-fill 2 min cutoff** helper to watch it transition automatically after 2 minutes.
5. **NGO Food Rescue Board (`/ngo`):** Sign in as **NGO** (`ngo@shelflife.test`) and click **Claim Donation Bundle** on the offered bundle — verify the button disables and prevents duplicate claims.
6. **Impact Dashboard (`/impact`):** Check updated `kgRescued`, `mealsEnabled`, `revenueRecovered`, and the metrics bar chart.

---

## Testing & Production Build

```bash
# Run unit & API integration tests (pricing engine + mongodb-memory-server + supertest)
npm test

# Build production frontend bundle
npm run build
```

---

## Live Deployment (MongoDB Atlas + Render)

Because ShelfLife runs a persistent `node-cron` pricing ticker and Server-Sent Events (`GET /api/stream`), deploy it as a persistent Node web service (rather than stateless serverless functions). A [render.yaml](render.yaml) blueprint is included so Express serves both `/api/*` and the built React SPA (`client/dist`) from a single URL.

1. **Create a free MongoDB Atlas cluster** (https://www.mongodb.com/atlas):
   - Create an M0 free cluster and a database user, allow network access (`0.0.0.0/0` for Render), and copy the `mongodb+srv://...` connection string (this also enables real **MongoDB Change Streams**).
2. **Deploy on Render** (https://render.com):
   - Create a **New + → Blueprint** (or **Web Service**) connected to your GitHub repo `prathvin-devadiga/Food-life`.
   - Build Command: `npm run build:prod`
   - Start Command: `npm start`
   - Environment Variables:
     - `NODE_ENV=production`
     - `MONGODB_URI=<your-atlas-connection-string>` (or leave blank to run in zero-setup in-memory demo mode)
     - `JWT_SECRET=<random-long-secret>`
     - `SEED_DEMO=true` (seeds the 3 demo accounts and 6 items once on an empty database)
   - Health Check Path: `/api/health`

---

## API Reference

| Method | Route | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register account (`name`, `email`, `password` min 8, `role`, `organization`) |
| `POST` | `/api/auth/login` | Public | Authenticate and return JWT + user |
| `GET` | `/api/auth/me` | Auth | Fetch current authenticated user |
| `GET` | `/api/items` | Public | List `active`/`donation` items (`category`, `search`, `lat`/`lng` geo-sort) |
| `GET` | `/api/items/:id` | Public | Fetch item detail including `priceHistory` |
| `POST` | `/api/items` | Store | Create listing (`expiryAt` future, `donationCutoffAt < expiryAt`, `minPrice <= originalPrice`) |
| `GET` | `/api/stores/mine/items` | Store | List store's own items |
| `POST` | `/api/items/:id/reserve` | Buyer | Atomically decrement stock, lock server price, return 4-digit `pickupCode` (2h TTL) |
| `GET` | `/api/reservations/mine` | Buyer | List buyer's reservations and pickup codes |
| `GET` | `/api/reservations/store` | Store | List incoming reservations for store |
| `POST` | `/api/reservations/:id/confirm` | Store | Verify 4-digit `pickupCode` and mark `collected` |
| `GET` | `/api/donations/available` | NGO | List all `offered` donation bundles |
| `GET` | `/api/donations/mine` | NGO | List bundles claimed by current NGO |
| `GET` | `/api/donations/store` | Store | List store's donation history |
| `POST` | `/api/donations/:id/claim` | NGO | Atomically claim an offered bundle (`409` if already claimed) |
| `GET` | `/api/impact` | Public | Aggregated platform impact stats |
| `GET` | `/api/stream` | Public | Server-Sent Events stream of live price, stock, and donation updates |
| `GET` | `/api/health` | Public | Service, database, and realtime health status |
