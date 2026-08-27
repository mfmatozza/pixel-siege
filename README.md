# Pixel Siege

A live, pay-to-claim pixel territory game. 100,000 blocks on a 400×250 grid.
An untouched square costs 1 Gold Coin. Every time a square changes hands it
costs a coin more — and the owner who loses it gets nothing back. Coins are
also spendable on two mini-games.

## Gold Coins are a closed loop

Gold Coins can be bought with real money but **can never be redeemed, cashed
out, or transferred between users**. They are spendable only on blocks and
mini-games inside the app. This is a deliberate legal boundary — do not add a
withdrawal, payout, or coin-transfer feature.

## Stack

| Concern    | Choice                                            |
| ---------- | ------------------------------------------------- |
| Framework  | Next.js (App Router), TypeScript, Tailwind        |
| Hosting    | Vercel                                            |
| Database   | Vercel Postgres (Neon) via Drizzle ORM            |
| Realtime   | Pusher Channels, sharded by grid chunk            |
| Auth       | Auth.js (NextAuth v5), email + password           |
| Payments   | Polar (merchant of record)                        |
| Animation  | Framer Motion (UI), GSAP (coin-flip arc)          |

No Supabase, no Firebase, no other BaaS.

## Getting started

```bash
npm install
cp .env.example .env.local     # then fill it in
npm run db:migrate
npm run dev
```

You need a Postgres URL in `DATABASE_URL`. For local work:

```bash
docker run -d --name pixel-siege-db \
  -e POSTGRES_PASSWORD=devpass -e POSTGRES_USER=dev -e POSTGRES_DB=pixelsiege \
  -p 55433:5432 postgres:16-alpine
# DATABASE_URL=postgres://dev:devpass@localhost:55433/pixelsiege
```

Pusher and Polar credentials are optional in development — the app degrades
gracefully. Without Pusher you simply don't see other players' claims live;
without Polar the buy-coins links won't resolve. Use `npm run db:grant` to
give yourself coins instead.

No mail service is needed: sign-in is email + password, so you can register
an account on `/signin` and start playing immediately.

## Scripts

| Script                 | What it does                                          |
| ---------------------- | ----------------------------------------------------- |
| `npm run db:generate`  | Generate a migration from the schema                   |
| `npm run db:migrate`   | Apply migrations                                       |
| `npm run db:seed [n]`  | Scatter ~n claimed blocks so the grid looks alive      |
| `npm run db:grant <email> <n>` | Credit coins **through the ledger**            |
| `npm run db:reconcile` | Assert every balance equals the sum of its ledger rows |
| `npm run check:webhook`| Assert purchase credits survive a Polar retry          |
| `npm run check:pricing` | Price-ladder and bundle checks                        |
| `npm run check:blackjack` | Rule and payout checks for the blackjack engine     |
| `npm run check:password` | Hashing, enumeration, and lockout checks for sign-in |
| `npm run typecheck`    | `tsc --noEmit`                                         |
| `npm run check`        | All of the above — typecheck, lint, both engines, reconcile |

`npm run check` includes `db:reconcile`, so it audits whatever database
`DATABASE_URL` points at. If you've been poking at balances with raw SQL it
will (correctly) report drift — that's the point of it.

## How the pieces fit

### Routes

`/` is the landing page; the playable grid lives at `/grid`.

### components/ui is the shadcn convention

This isn't a shadcn-CLI project — running `shadcn init` would rewrite
`globals.css` and the Tailwind config, which is where the light/gold theme
lives. The useful parts are here manually: `components/ui/` for
drop-in primitives and `cn()` in `lib/utils.ts`. If you later run the CLI,
it will find both where it expects them.

Two primitives came in as third-party drop-ins and were reworked rather than
pasted, for reasons worth knowing before you edit them:

- **`animated-hero-section.tsx`** — the original used `window` sizing and
  `position: fixed`, which pins it over the whole scrolling page. It now sizes
  to its container, scales for devicePixelRatio, cancels its animation frame
  on unmount, pauses when scrolled out of view, and draws a single static
  frame under `prefers-reduced-motion`.
- **`pixel-button.tsx`** — the original hardcoded 180×60, built pixels with
  `innerHTML` + `createElement`, and called `Math.random()` during render
  (impure, reshuffles mid-hover, mismatches on hydration). It now sizes to its
  box, renders pixels as React nodes, and derives delays from a per-button
  seeded hash. Each variant pins its own pixel colour: gold pixels on the gold
  button are invisible, and a fill that matches the label erases it, so
  `primary` and `ink` invert their label once the fill lands.

### The grid is a canvas, not 100,000 DOM nodes

`components/grid/GridCanvas.tsx` draws only the blocks inside the viewport
plus a one-block ring, on every camera move. The camera is a world-space
offset; panning is drag + wheel, and the render loop only repaints when
something marks the canvas dirty.

The `blocks` table is **sparse** — a row exists only once a block has been
claimed, so an absent `(x, y)` is an empty block. A fresh region therefore
costs almost nothing to fetch, and `GET /api/blocks` returns only the claimed
blocks inside a bounding box (span capped at 200 per axis).

### Finding your way around a 100,000-square board

The minimap (`components/grid/Minimap.tsx`) can't be fed raw blocks — that's
megabytes once the board fills. `GET /api/blocks/overview` buckets them
server-side into 8×8 cells (50 × 32 of them), each carrying a count, the most
common owner colour, and how many are yours. Cell opacity tracks density, so
the map shows where the board is actually contested. Click or drag it to jump.

"Go to my squares" cycles through your own, most recent first, via an
imperative `jumpTo` on the canvas.

Your squares render in **your** colour, not a fixed gold — otherwise picking a
colour would be pointless, since you'd never see it. What marks them as yours
is the heavy dark border and the corner notch, which survive any colour choice
and colour-blindness. The picker is palette-only: a free-form colour field
would let someone choose the white of an empty square and vanish.

### Drawing is a draft; nothing is charged until you place it

Painting builds a local draft (`components/grid/useDraft.ts`) and costs
nothing. `POST /api/blocks/commit` is the confirmation, and it is
all-or-nothing on purpose: a drawing that half-applied because the balance ran
out partway, or because someone took one square mid-commit, would be worse
than one that cleanly failed. Every row in the set is locked in one ordered
pass — consistent ordering is what stops two overlapping commits deadlocking.

The client sends `expectedTotal`; if prices moved while you were drawing the
commit is refused rather than quietly charging more.

The draft lives in state, not a ref — the cost summary, the buttons and the
canvas all render from it, and a ref read during render is exactly the thing
that silently fails to update. Undo steps back by *stroke*, because undoing a
40-square drag one cell at a time would be unusable.

Squares carry their own colour, so one player can paint many colours.
Repainting a square you already own is free and does **not** bump `claims` —
charging for it would make drawing prohibitive, and letting it raise the price
would let owners inflate their own defences for nothing.

Leaving with an unplaced draft is guarded twice: `beforeunload` for tab close
and reload, and a click interceptor for in-app links, which bypass
`beforeunload` entirely.

### Squares get more expensive every time they change hands

`blocks.claims` counts how many times a square has been taken; the price to
take it next is `claims + 1` (`priceFor` in `lib/game/constants.ts`). Untouched
is 1, then 2, 3, 4, with no reset — a square's price is its history. It's
capped at `MAX_BLOCK_PRICE` so a long feud can't produce a number that breaks
the UI or exceeds any plausible balance.

Store the count, never the price: two sources for the same fact will drift.

Because the ladder makes the on-screen price go stale, the claim route accepts
an optional `expectedPrice`. When present, the server refuses to charge
anything else and returns `PRICE_CHANGED` — a square that got dearer between
render and click fails loudly rather than quietly charging more than the
player agreed to.

### Claiming is the part that has to be airtight

`POST /api/blocks/claim` runs in one transaction:

1. `SELECT … FOR UPDATE` on the target block, so two simultaneous outbids
   serialize instead of racing.
2. Re-reads the current owner **inside** the transaction — never trusting the
   client's idea of who owns it.
3. Prices it from the `claims` on the row it just locked — never from the
   client, and never from a read taken outside the transaction. Debits, writes
   the ledger row, reassigns, increments `claims`.
4. Commits, *then* publishes to Pusher — a rolled-back claim is never
   broadcast.

An empty block has no row to lock, so the insert relies on the
`unique(x, y)` index instead: a concurrent insert loses and gets a
`BEATEN_TO_IT` error rather than silently doing nothing.

The balance check lives in the UPDATE's `WHERE` clause
(`gold_balance >= amount`), so two concurrent spends can't both pass a
"do they have enough?" test and overdraw.

The lock is what makes the ladder correct under load: ten simultaneous claims
on one square pay 1, 2, 3 … 10, each price exactly once, rather than all
paying the price they saw when they clicked.

### Every coin movement writes a ledger row

`users.gold_balance` is a cached total. `ledger` is the truth: purchases,
claims, outbids, and every game win or loss. `npm run db:reconcile` asserts
the two agree, and it should always pass — if it drifts, some code path moved
coins without recording why.

Never bump `gold_balance` with a bare `UPDATE`; use `db:grant` or the helpers
in `lib/game/economy.ts`.

### Games resolve server-side

The coin flip outcome is generated by the server with `crypto.randomInt` and
returned with the round; the client only animates toward a result that has
already been decided and settled. Blackjack keeps the deck and the dealer's
hole card server-side — `publicView()` in `lib/game/blackjack.ts` is the only
thing the client ever sees, and it withholds both until the round resolves.
Player actions take a row lock, so a double-tapped Hit can't deal the same
card twice.

### Sign-in is email + password

Auth.js with a single Credentials provider. Hashing is scrypt from
`node:crypto` (`lib/auth/password.ts`) rather than bcrypt — no native module
to fail a serverless build, and it's memory-hard, which is what makes GPU
cracking expensive. Verification is `timingSafeEqual`, and a malformed stored
hash returns false instead of throwing.

Two behaviours worth knowing:

- **No email enumeration on sign-in.** An unknown address and a wrong password
  return the same result, and the unknown-address path still runs a hash so
  the timing matches.
- **Accounts lock after 8 consecutive failures**, for 15 minutes, tracked on
  the user row. The UI *is* told when an account is locked, which does reveal
  that the address exists — but only to someone who already burned 8 attempts
  and locked it. The alternative leaves a locked-out player staring at "wrong
  password" with no explanation.

Policy numbers live in `lib/auth/policy.ts`, which deliberately has no Node
imports: the sign-in form is a client component, and importing them from
`password.ts` would pull `node:crypto` into the browser bundle and kill the
page at module evaluation.

**There is no password reset yet** — that needs a mail service. Until then a
forgotten password means a lost account.

### Realtime is sharded

One global channel would push every claim on the board to every client.
Instead the grid is cut into 50×50-block chunks (8×5 = 40 channels); clients
subscribe only to the chunks their viewport covers and unsubscribe as they
pan away.

## Deploying

1. Push to GitHub, then import the repo as a new Vercel project.
2. Set every var from `.env.example` in the Vercel project settings — they
   must exist in the deployed environment, not just `.env.local`.

   **Set `DATABASE_URL` before the first deploy.** `next build` imports every
   route module to collect page data, so a missing `DATABASE_URL` fails the
   build outright (with that message) rather than deploying something that
   500s on first request.

3. Create the four bundle products in the Polar dashboard and put their ids
   in `POLAR_PRODUCT_*`.
4. Point a Polar webhook at `https://<your-domain>/api/webhook/polar` and put
   its secret in `POLAR_WEBHOOK_SECRET`.
5. Run `npm run db:migrate` against the production database before the first
   deploy.

### A note on the purchase webhook

Polar retries webhooks, so `order.paid` must be idempotent. The guard is a
**partial** unique index on `ledger(ref_id) WHERE reason = 'purchase'`, and
the `ON CONFLICT` clause has to repeat that predicate or Postgres can't infer
the index and the insert throws `42P10` — meaning every purchase 500s and
customers pay for nothing.

Drizzle's `onConflictDoNothing` reads `where` for this, **not** `targetWhere`
(which only `onConflictDoUpdate` honours). `npm run check:webhook` exists to
catch this if it ever regresses; run it after upgrading `drizzle-orm`.
