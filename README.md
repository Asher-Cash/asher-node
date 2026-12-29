# asher-node

Official Node.js / TypeScript SDK for the [Asher](https://asher.cash) API — accept
stablecoin payments and settle to local currency, with an API that feels like
Stripe.

- Full TypeScript types for every resource and request shape
- Built-in retries with exponential backoff + jitter
- Automatic idempotency keys on every mutating request
- Async-iterator auto-pagination (`for await ... listAutoPaging()`)
- Webhook signature verification
- Zero runtime dependencies — uses Node's built-in `fetch` and `crypto`
- Ships as both CommonJS and ESM, with `.d.ts` types

## Requirements

Node.js >= 18 (for native `fetch` and `crypto.randomUUID`).

## Install

```sh
npm install github:Asher-Cash/asher-node
```

## Quickstart

```ts
import { Asher } from "asher-node";

const asher = new Asher({
  apiKey: process.env.ASHER_SECRET_KEY!, // sk_test_... or sk_live_...
});

const link = await asher.paymentLinks.create({
  title: "Invoice #1042",
  amount: 25000, // in your account's currency, e.g. NGN
});

console.log(link.slug, link.total_collected);
```

The `apiKey` you pass determines the environment — `sk_test_...` keys hit
Asher's sandbox, `sk_live_...` keys hit production. There's no separate
environment flag to set.

## Client options

```ts
new Asher({
  apiKey: "sk_test_...",     // required
  baseURL: "https://api.asher.cash", // optional override, e.g. for testing against a proxy
  maxRetries: 2,              // optional, default 2 (3 attempts total)
  timeout: 30_000,            // optional, per-request timeout in ms, default 30000
});
```

## Resources

Every resource hangs off the client instance: `asher.paymentLinks`,
`asher.invoices`, `asher.transactions`, `asher.customers`.

### Method reference

| Resource        | Method                                             | HTTP                                    | Scope required        |
|------------------|-----------------------------------------------------|------------------------------------------|------------------------|
| `paymentLinks`   | `list(params?)`                                     | `GET /v1/payment-links`                  | `payment_links:read`   |
| `paymentLinks`   | `listAutoPaging(params?)`                           | (paginates `list`)                       | `payment_links:read`   |
| `paymentLinks`   | `create(params, options?)`                          | `POST /v1/payment-links`                 | `payment_links:write`  |
| `paymentLinks`   | `update(id, params)`                                | `PUT /v1/payment-links/{id}`             | `payment_links:write`  |
| `paymentLinks`   | `deactivate(id)`                                    | `PUT /v1/payment-links/{id}/deactivate`  | `payment_links:write`  |
| `invoices`       | `list(params?)`                                     | `GET /v1/invoices`                       | `invoices:read`        |
| `invoices`       | `listAutoPaging(params?)`                           | (paginates `list`)                       | `invoices:read`        |
| `invoices`       | `create(params, options?)`                          | `POST /v1/invoices`                      | `invoices:write`       |
| `invoices`       | `update(id, params)`                                | `PUT /v1/invoices/{id}`                  | `invoices:write`       |
| `invoices`       | `send(id, options?)`                                | `POST /v1/invoices/{id}/send`            | `invoices:write`       |
| `transactions`   | `list(params?)`                                     | `GET /v1/transactions`                   | `transactions:read`    |
| `transactions`   | `listAutoPaging(params?)`                           | (paginates `list`)                       | `transactions:read`    |
| `transactions`   | `export(params?)` → `Buffer` (CSV)                  | `GET /v1/transactions/export`            | `transactions:read`    |
| `customers`      | `list(params?)`                                     | `GET /v1/customers`                      | `customers:read`       |
| `customers`      | `listAutoPaging(params?)`                           | (paginates `list`)                       | `customers:read`       |
| `customers`      | `create(params, options?)`                          | `POST /v1/customers`                     | `customers:write`      |
| `customers`      | `update(id, params)`                                | `PUT /v1/customers/{id}`                 | `customers:write`      |
| `Webhook`        | `Webhook.constructEvent(payload, sig, secret, tol?)`| (local, no HTTP call)                    | n/a                     |

`list()` always resolves to `{ data: T[], total: number, hasMore: boolean }`.
`total` is the grand total matching the query across all pages; `hasMore`
tells you whether requesting the next page is likely to return more items.

`paymentLinks.update()` and `customers.update()` replace the record: any field
you leave out is cleared, so pass the current value of everything you want to
keep. The one exception is a payment link's `product_id`, which stays as it is
when you leave it out (`0` goes back to your default product). A link's amount,
asset and currency can't be changed after it is created.

```ts
await asher.customers.update(customer.id, {
  email: customer.email,
  name: customer.name,
  phone: "+2348012345678",
  notes: customer.notes,
});
```

Invoices in non-`DRAFT` status can't be edited — `update()` will surface the
server's 400 as an `InvalidRequestError` (e.g. `"Only draft invoices can be
edited."`); the SDK doesn't pre-check this client-side.

### Pagination

```ts
const page1 = await asher.transactions.list({ page: 1, limit: 50 });

// or walk every page automatically:
for await (const txn of asher.transactions.listAutoPaging({ limit: 100 })) {
  console.log(txn.id, txn.status, txn.amount);
}
```

### CSV export

`transactions.export()` has no JSON envelope — it returns the raw CSV bytes
as a `Buffer` so you can decide what to do with them:

```ts
import { writeFile } from "node:fs/promises";

const csv = await asher.transactions.export({ date_from: "2026-01-01" });
await writeFile("transactions.csv", csv);
```

## Idempotency

Every mutating (`POST`) method automatically generates a UUID v4 (via
`crypto.randomUUID()`) and sends it as the `Idempotency-Key` header, so
retried POSTs (whether retried by the SDK or by your own code) are safe —
Asher replays the cached first response for a given key for 24h.

You can override the auto-generated key by passing `idempotencyKey` as the
last argument:

```ts
await asher.customers.create(
  { email: "buyer@example.com" },
  { idempotencyKey: "signup-42" }
);
```

## Retries

The SDK automatically retries:

- Network/connection failures
- HTTP `429` (rate limited)
- HTTP `500`, `502`, `503`, `504`

It does **not** retry other 4xx responses (they won't succeed on retry).

Backoff is exponential with jitter: ~0.5s, ~1s, ~2s, ..., capped at ~8s. On a
`429`, the SDK prefers the server's `retry_after` value (from the response
body or `Retry-After` header) over the computed backoff, when present.

`maxRetries` (default `2`, i.e. 3 attempts total) is configurable on the
client:

```ts
const asher = new Asher({ apiKey: "sk_test_...", maxRetries: 5 });
```

## Errors

All errors extend `AsherError`, which carries `statusCode`, `message`, and
`rawBody` (the parsed JSON error body, when available):

| Error class            | Cause                                             |
|-------------------------|----------------------------------------------------|
| `AuthenticationError`   | HTTP 401 — missing/invalid API key                 |
| `PermissionError`       | HTTP 403 — API key lacks the required scope        |
| `NotFoundError`         | HTTP 404                                           |
| `InvalidRequestError`   | HTTP 400 / 422 — validation failure                |
| `RateLimitError`        | HTTP 429 — also exposes `retryAfter` (seconds)     |
| `APIError`              | Any other non-2xx response                         |
| `ConnectionError`       | Network failure, after retries are exhausted       |
| `SignatureVerificationError` | Thrown only by `Webhook.constructEvent`       |

```ts
import { Asher, AuthenticationError, RateLimitError } from "asher-node";

try {
  await asher.paymentLinks.create({ title: "Test" });
} catch (err) {
  if (err instanceof AuthenticationError) {
    console.error("Bad API key:", err.message);
  } else if (err instanceof RateLimitError) {
    console.error(`Rate limited, retry after ${err.retryAfter}s`);
  } else {
    throw err;
  }
}
```

## Webhook verification

Asher signs webhook deliveries with an `Asher-Signature` header:

```
Asher-Signature: t=1699999999,v1=<hex-hmac-sha256>
```

`Webhook.constructEvent` verifies this signature (constant-time comparison,
via `crypto.timingSafeEqual`) and checks the timestamp is within tolerance
(default 300s) before returning the parsed event. It needs the **raw**
request body bytes — signature verification breaks if the body has already
been JSON-parsed and re-serialized, since re-serialization can reorder or
reformat the payload.

### Express example

Express's default `express.json()` body parser replaces `req.body` with a
parsed object, discarding the raw bytes you need for verification. Mount a
raw-body parser scoped to just the webhook route, *before* any JSON parser
that would otherwise apply to it:

```ts
import express from "express";
import { Webhook, SignatureVerificationError } from "asher-node";

const app = express();

app.post(
  "/webhooks/asher",
  express.raw({ type: "application/json" }), // raw Buffer, not parsed JSON
  (req, res) => {
    const sig = req.header("Asher-Signature");
    if (!sig) return res.status(400).send("Missing signature header");

    let event;
    try {
      event = Webhook.constructEvent(
        req.body, // Buffer, thanks to express.raw()
        sig,
        process.env.ASHER_WEBHOOK_SECRET!
      );
    } catch (err) {
      if (err instanceof SignatureVerificationError) {
        return res.status(400).send(`Webhook signature verification failed: ${err.message}`);
      }
      throw err;
    }

    switch (event.type) {
      case "payment.succeeded":
        // event.data.transaction_id, event.data.amount, ...
        break;
      case "invoice.paid":
        break;
      case "ping":
        console.log("Asher webhook ping:", event.data.message);
        break;
    }

    res.status(200).send("ok");
  }
);

// Any other routes can safely use express.json() as usual.
app.use(express.json());
```

If your app applies `express.json()` globally (`app.use(express.json())`
before your routes are registered), move the webhook route registration
above that line, or exclude the webhook path from the global parser.

## TypeScript

All resource and parameter types are exported from the package root:

```ts
import type {
  PaymentLink,
  Invoice,
  Transaction,
  Customer,
  AsherEvent,
} from "asher-node";
```

Nullable fields are typed as `T | null` to match exactly what the API
returns (e.g. `PaymentLink.amount: number | null` for merchant-sets-amount
links). `Invoice.status` is typed as an open `string`, not a closed union —
the server may introduce new statuses.

## License

MIT
