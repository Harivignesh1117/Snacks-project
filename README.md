# 🍿 Seat Snacks — order snacks to your theater seat

A Swiggy-style **mobile website** for movie theaters. The customer scans the QR code on their seat, orders from their phone without logging in, and staff bring the order **straight to the seat**. The staff member confirms the delivery with a 4-digit OTP.

**Stack:** Next.js 16 (App Router, React 19) · TypeScript · Tailwind CSS 4 · Drizzle ORM + SQLite · Server-Sent Events for live updates · Zod · JWT (jose) staff sessions · PWA manifest · Vitest.

---

## Quick start

```bash
npm install
npm run db:seed      # creates ./data/seat-snacks.db with demo theater, live shows, menu, staff
npm run dev          # http://localhost:3000
```

The seed script prints customer test links. The home page also shows "try a seat" demo links.
To test on your phone, open `http://<your-laptop-ip>:3000` with the phone on the same Wi-Fi.

| Staff login | PIN | Page |
|---|---|---|
| `kitchen` | 1111 | `/kitchen`: live order board |
| `arun` / `priya` | 2222 / 3333 | `/delivery`: delivery staff phone screen |
| `admin` | 9999 | `/admin`: sales, show schedule (opens/closes snack ordering), menu on/off, seat QR codes (can also open kitchen and delivery) |

Other commands: `npm run db:demo-shows` (re-open ordering in a demo without wiping data) · `npm test` (27 unit tests) · `npm run lint` · `npm run typecheck` · `npm run build && npm start`.

---

## How it works

```
CUSTOMER (phone, no login)          KITCHEN (tablet/laptop)          DELIVERY STAFF (phone)
Scan QR on seat H12
 → /order?s=<screenId>&seat=H12
Menu for the show running now
Cart → mobile no. → ASAP / Interval
UPI or cash at seat → Place order ──► 🔔 New order · Seat H12
Live tracking page + 4-digit OTP       Accept → Preparing → Ready ──►  "Ready at counter"
                                                                        Pick up (locked to me)
Shows OTP at the seat  ◄─────────────────────────────────────────────── Enter OTP + payment ✓
"Delivered 🍿"                                                          Confirm delivery
```

**Order status flow** (enforced on the server; a step can't be skipped):
`PLACED → ACCEPTED → PREPARING → READY → OUT_FOR_DELIVERY → DELIVERED`
An order can be cancelled any time up to READY. The customer can cancel only while it is PLACED. A delivery agent can send an order back from OUT_FOR_DELIVERY to READY ("return to counter").

**Live updates:** every status change publishes an event. The kitchen board, delivery desk and customer tracking page are subscribed via Server-Sent Events, so they update instantly. If the connection drops, a polling fallback keeps the screens fresh.

---

## Project structure

```
src/
├── app/
│   ├── page.tsx                  landing page
│   ├── order/                    customer menu + cart + checkout
│   ├── track/[id]/               live order tracking (OTP)
│   ├── staff/login/              PIN login
│   ├── kitchen/  delivery/  admin/
│   ├── manifest.ts               PWA (add to home screen)
│   └── api/
│       ├── menu                  GET  ?s=&seat=
│       ├── orders                POST place order
│       ├── orders/[id]           GET  ?k=accessKey   (+ /cancel, /stream SSE)
│       ├── staff/login|logout|me|stream
│       ├── staff/orders          GET  ?view=kitchen|delivery
│       ├── staff/orders/[id]/    status | pickup | return | deliver
│       └── admin/overview, admin/menu/[id]
├── components/customer/          OrderApp, TrackApp
├── components/staff/             KitchenBoard, DeliveryDesk, AdminPanel, StaffShell, LoginForm
├── db/schema.ts                  Drizzle schema (theaters, screens, shows, menu_items, staff, orders, order_items)
├── lib/orders.ts                 ALL business rules (pricing, state machine, OTP, limits)
├── lib/orders.test.ts            unit tests
├── lib/events.ts                 pub/sub + SSE helper
├── lib/auth.ts                   PIN login, JWT cookie, role checks
└── lib/validation.ts             Zod schemas + limits
drizzle/                          SQL migrations (applied automatically on start)
scripts/seed.ts                   demo data
```

---

## Security decisions

- **The server sets the prices.** The browser sends only item IDs and quantities, and prices are read from the database. Money is stored in paise (integers).
- **Order tracking needs a secret.** Tracking requires a random 192-bit `accessKey`, compared in constant time, so nobody can open another person's order by guessing an ID.
- **Staff can't see the OTP.** Staff APIs never return the OTP or the access key. An agent can only mark an order delivered by typing the code shown on the customer's phone.
- **Roles and theaters are checked on every API call.** KITCHEN, DELIVERY and ADMIN are enforced per request, and staff only see their own theater.
- **Two staff can't change the same order at once.** Status changes check the current status as part of the update, so if two agents tap "Pick up" together, only one succeeds.
- **Limits against abuse:**
  - max 10 of one item and 25 items per order
  - max 3 open orders per mobile number per show (1 for a hand-picked seat, see below)
  - ordering is open only from 30 min before the show until 15 min before it ends
  - 5 wrong PINs lock that login for 5 minutes
- **Staff sessions:** an HttpOnly, SameSite=Lax JWT cookie that lasts 12 hours. In production, `AUTH_SECRET` is required.

### Stopping orders to someone else's seat

What can't happen, by design:
- **Nobody gets someone else's food, and nobody pays for someone else's order.** Food is handed over only when the customer shows the 4-digit OTP from the phone that ordered, and payment is taken at the seat on handover.

What the extra layers stop (fake or prank orders, and flooding a seat):

| Layer | How it works |
|---|---|
| **Signed seat QR codes** | Each sticker's link carries `t`, an HMAC of screen + seat made with a server-only secret (`src/lib/seatToken.ts`). Changing the seat in the URL breaks it. Admins generate stickers through `/api/admin/seat-links`, so the secret never reaches the browser. |
| **Hand-picked seats are limited** | A seat chosen in the 3D hall or seat map (not scanned) is allowed but marked unverified: **1 open order per phone, max ₹1,500**. The customer sees this in checkout. |
| **One phone, one seat per show** | A phone with an open order for seat H12 can't order for another seat until it's delivered. |
| **Per-seat cap** | One seat can have at most 3 open orders from all phones together. |
| **Staff see the risk** | Kitchen and delivery cards show **✓ QR seat** or **⚠ Seat typed in**. |
| **Report & strikes** | At the seat, delivery staff can tap **"The person at this seat didn't order this"**. That cancels the order and gives the phone a strike. 1 strike in 30 days: it must scan its seat QR to order. 2 strikes: blocked for 30 days. Managers can undo mistakes in **Admin → Reports**. |

The limits live in `LIMITS` in `src/lib/validation.ts`. Set `SEAT_LINK_SECRET` (or `AUTH_SECRET`) in production; reprint stickers if you change it.

Not built yet (needs a provider): SMS verification of the phone number, and taking UPI payment before preparing hand-picked orders.

---

## Deploying

### Vercel + Turso (recommended)

Vercel runs the app as serverless functions, which can't keep a local database file, so production data lives in **Turso** (hosted libSQL, SQLite-compatible). Locally, the same code uses `./data/seat-snacks.db`.

1. **Create the database.** Sign up at [turso.tech](https://turso.tech) and create a database. Copy its URL (`libsql://….turso.io`) and create a database token.
2. **Set environment variables** in Vercel → Project → Settings → Environment Variables:

   | Name | Value |
   |---|---|
   | `TURSO_DATABASE_URL` | `libsql://<your-db>.turso.io` |
   | `TURSO_AUTH_TOKEN` | the database token |
   | `AUTH_SECRET` | 32+ random characters (`openssl rand -hex 32`) |
   | `SEAT_LINK_SECRET` | optional, 32+ random characters (falls back to `AUTH_SECRET`) |
   | `DEMO_MODE` | `1` only if you want the demo links on the home page |

3. **Deploy.** Vercel runs `vercel-build`, which applies database migrations (`scripts/migrate.ts`) and then `next build`. Node is pinned to 22.x in `package.json`.
4. **Add the starting data once**, from your computer, pointed at Turso:

   ```bash
   TURSO_DATABASE_URL=libsql://… TURSO_AUTH_TOKEN=… npm run db:seed
   ```

   This creates the theater, screens, menu and staff logins. **Change the staff PINs before real use.**
5. Log in as admin → **Shows** to add today's shows, and → **QR stickers** (site URL = your Vercel domain) to print the seat codes.

**Live updates on Vercel:** functions can't hold open connections, so the kitchen, delivery and tracking screens re-check every 4 seconds instead of using Server-Sent Events. This switches on automatically on Vercel (`NEXT_PUBLIC_VERCEL_ENV`); set `NEXT_PUBLIC_LIVE_MODE=poll` to force it elsewhere.

### Any Node server (VPS, Railway, Render, Fly.io)

1. `cp .env.example .env` and set `AUTH_SECRET`.
2. `npm ci && npm run build && npm start`. With no `TURSO_DATABASE_URL`, the app uses the SQLite file in `./data` (keep that folder on a persistent disk). Migrations run on start, and live updates use Server-Sent Events.
3. Put it behind HTTPS (the camera QR flow needs it).

**Scaling notes**
- One Turso database can serve many theaters. For very high traffic, Drizzle can also move to Postgres; the schema is portable.
- `lib/events.ts` is an in-process event bus used for instant updates on a single server. With several servers, replace it with Redis pub/sub (the `publish`/`subscribe` API stays the same) or use polling mode.

---

## Phase 2 ideas

| Feature | How |
|---|---|
| Online payment | Razorpay / PhonePe: create the payment before PLACED, and a webhook marks it PAID |
| WhatsApp / SMS updates | Send "On the way to H12" when the order goes OUT_FOR_DELIVERY (Meta Cloud API) |
| Ticket integration | Check seat + show against the booking system and pre-fill the customer's phone |
| Stock control | `stock` column on menu items; auto-switch an item off at 0 |
| Delivery zones | Assign agents to screens/rows; route READY orders to the right agent |
| Analytics | Average prep time (`ready_at − accepted_at`), interval peak sales, top items per movie |
| Native app | Reuse the same REST API from React Native / Flutter |
