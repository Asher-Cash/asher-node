import assert from "node:assert/strict";
import { test } from "node:test";

import Asher, {
  APIError,
  AuthenticationError,
  ConnectionError,
  InvalidRequestError,
  NotFoundError,
  PermissionError,
  RateLimitError,
} from "../dist/index.mjs";
import { mockApi } from "./helpers.mjs";

const CUSTOMER = { body: { status: true, message: "ok", customer: { id: 7, email: "ada@example.com" } } };
const LINK = { body: { status: true, message: "ok", payment_link: { id: 9, title: "Hoodie" } } };

test("an API key is required", () => {
  assert.throws(() => new Asher({ apiKey: "" }), /apiKey/);
});

test("customers.update sends a PUT with only the given fields", async (t) => {
  const api = await mockApi(t, CUSTOMER);

  const customer = await api.client().customers.update(7, { email: "ada@example.com", phone: "+2348012345678" });

  assert.equal(customer.id, 7);
  const [request] = api.requests;
  assert.equal(request.method, "PUT");
  assert.equal(request.url, "/v1/customers/7");
  assert.equal(request.headers.authorization, "Bearer sk_test_x");
  assert.equal(request.headers["idempotency-key"], undefined);
  assert.deepEqual(request.body, { email: "ada@example.com", phone: "+2348012345678" });
});

test("paymentLinks.update sends a PUT with only the given fields", async (t) => {
  const api = await mockApi(t, LINK);

  const link = await api.client().paymentLinks.update(9, { title: "Hoodie", product_id: 0 });

  assert.equal(link.id, 9);
  const [request] = api.requests;
  assert.equal(request.method, "PUT");
  assert.equal(request.url, "/v1/payment-links/9");
  assert.equal(request.headers["idempotency-key"], undefined);
  assert.deepEqual(request.body, { title: "Hoodie", product_id: 0 });
});

test("creates carry an idempotency key, yours if you pass one", async (t) => {
  const api = await mockApi(t, CUSTOMER);
  const client = api.client();

  await client.customers.create({ email: "ada@example.com" });
  await client.customers.create({ email: "ada@example.com" }, { idempotencyKey: "order-1" });

  assert.match(api.requests[0].headers["idempotency-key"], /^[0-9a-f-]{36}$/);
  assert.equal(api.requests[1].headers["idempotency-key"], "order-1");
});

test("a retried create reuses its idempotency key", async (t) => {
  const busy = { status: 503, headers: { "Retry-After": "0" }, body: { message: "busy" } };
  const api = await mockApi(t, busy, CUSTOMER);

  const customer = await api.client({ maxRetries: 1 }).customers.create({ email: "ada@example.com" });

  assert.equal(customer.id, 7);
  assert.equal(api.requests.length, 2);
  assert.ok(api.requests[0].headers["idempotency-key"]);
  assert.equal(api.requests[0].headers["idempotency-key"], api.requests[1].headers["idempotency-key"]);
});

test("a bad request is not retried", async (t) => {
  const api = await mockApi(t, { status: 400, body: { message: "Bad request." } });

  await assert.rejects(api.client({ maxRetries: 2 }).customers.list(), InvalidRequestError);
  assert.equal(api.requests.length, 1);
});

for (const [status, ErrorClass] of [
  [400, InvalidRequestError],
  [401, AuthenticationError],
  [403, PermissionError],
  [404, NotFoundError],
  [409, APIError],
  [422, InvalidRequestError],
  [500, APIError],
]) {
  test(`HTTP ${status} raises ${ErrorClass.name}`, async (t) => {
    const api = await mockApi(t, { status, body: { message: "Nope." } });

    await assert.rejects(api.client().customers.update(7, { email: "ada@example.com" }), (error) => {
      assert.ok(error instanceof ErrorClass);
      assert.equal(error.statusCode, status);
      assert.equal(error.message, "Nope.");
      return true;
    });
  });
}

test("a rate limit error says how long to wait", async (t) => {
  const api = await mockApi(t, { status: 429, body: { message: "Slow down.", retry_after: 12 } });

  await assert.rejects(api.client().customers.list(), (error) => {
    assert.ok(error instanceof RateLimitError);
    assert.equal(error.retryAfter, 12);
    return true;
  });
});

test("an unreachable server raises ConnectionError", async () => {
  const client = new Asher({ apiKey: "sk_test_x", baseURL: "http://127.0.0.1:1", maxRetries: 0 });
  await assert.rejects(client.customers.list(), ConnectionError);
});

test("auto-paging walks every page, then stops", async (t) => {
  const page = (...ids) => ({ body: { total: 3, customers: ids.map((id) => ({ id })) } });
  const api = await mockApi(t, page(1, 2), page(3));

  const ids = [];
  for await (const customer of api.client().customers.listAutoPaging({ limit: 2 })) ids.push(customer.id);

  assert.deepEqual(ids, [1, 2, 3]);
  assert.deepEqual(
    api.requests.map((request) => request.url),
    ["/v1/customers?page=1&limit=2", "/v1/customers?page=2&limit=2"]
  );
});

for (const [resource, key] of [
  ["customers", "customers"],
  ["invoices", "invoices"],
  ["paymentLinks", "payment_links"],
  ["transactions", "transactions"],
]) {
  test(`${resource}.list turns a null list into an empty one`, async (t) => {
    const api = await mockApi(t, { body: { status: true, total: 0, [key]: null } });

    const page = await api.client()[resource].list();

    assert.deepEqual(page.data, []);
    assert.equal(page.hasMore, false);
  });
}
