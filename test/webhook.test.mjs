import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";

import { SignatureVerificationError, Webhook } from "../dist/index.mjs";

const SECRET = "whsec_test";
const PAYLOAD = JSON.stringify({ id: "evt_1", type: "payment.completed", data: { amount: 10 } });

function sign(payload, { secret = SECRET, at = Math.floor(Date.now() / 1000) } = {}) {
  const digest = createHmac("sha256", secret).update(`${at}.${payload}`).digest("hex");
  return `t=${at},v1=${digest}`;
}

test("a signed payload is returned as an event", () => {
  assert.deepEqual(Webhook.constructEvent(PAYLOAD, sign(PAYLOAD), SECRET), JSON.parse(PAYLOAD));
  assert.deepEqual(Webhook.constructEvent(Buffer.from(PAYLOAD), sign(PAYLOAD), SECRET), JSON.parse(PAYLOAD));
});

for (const [name, payload, header] of [
  ["a changed payload", PAYLOAD.replace("10", "1000"), sign(PAYLOAD)],
  ["the wrong secret", PAYLOAD, sign(PAYLOAD, { secret: "whsec_other" })],
  ["an old timestamp", PAYLOAD, sign(PAYLOAD, { at: Math.floor(Date.now() / 1000) - 301 })],
  ["a malformed header", PAYLOAD, "nonsense"],
  ["an empty header", PAYLOAD, ""],
]) {
  test(`${name} is refused`, () => {
    assert.throws(() => Webhook.constructEvent(payload, header, SECRET), SignatureVerificationError);
  });
}

test("the tolerance can be widened", () => {
  const header = sign(PAYLOAD, { at: Math.floor(Date.now() / 1000) - 400 });
  assert.equal(Webhook.constructEvent(PAYLOAD, header, SECRET, 600).type, "payment.completed");
});
