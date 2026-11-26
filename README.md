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
| `admin` | 9999 | `/admin`: sales, menu on/off, seat QR codes (can also open kitchen and delivery) |

Other commands: `npm test` (15 unit tests) · `npm run lint` · `npm run typecheck` · `npm run build && npm start`.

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
  - max 3 open orders per mobile number per show
  - ordering is open only from 30 min before the show until 15 min before it ends
  - 5 wrong PINs lock that login for 5 minutes
- **Staff sessions:** an HttpOnly, SameSite=Lax JWT cookie that lasts 12 hours. In production, `AUTH_SECRET` is required.

---

## Deploying

1. `cp .env.example .env` and set `AUTH_SECRET` (`openssl rand -hex 32`).
2. `npm ci && npm run build && npm start` on any Node 20+ server (VPS, Railway, Render, Fly.io). Put it behind HTTPS, which the camera QR flow needs.
3. Log in as admin → **Seat QR stickers** → set the site URL → Generate → Print. Stick one QR on each seat.

**Scaling notes**
- SQLite is fine for one theater on one server. For many theaters, switch Drizzle to **Postgres** (`drizzle-orm/node-postgres`); the schema is portable.
- `lib/events.ts` uses an in-process event bus. When you run more than one server instance, replace it with **Redis pub/sub** or Postgres `LISTEN/NOTIFY`. The `publish` and `subscribe` API stays the same.
- Serverless hosts (e.g. Vercel) don't keep SSE connections or a local SQLite file. Use a Node server, or move to Postgres plus a hosted realtime service.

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
