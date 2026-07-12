import { createHmac, timingSafeEqual } from "node:crypto";
import { SignatureVerificationError } from "./errors";
import { AsherEvent } from "./types";

const DEFAULT_TOLERANCE_SECONDS = 300;

/**
 * Local helper for verifying inbound Asher webhook deliveries. This does
 * not make any network calls — it validates the `Asher-Signature` header
 * against the raw request body using the shared webhook secret.
 */
export class Webhook {
  /**
   * Verifies and parses a webhook payload.
   *
   * @param payload  The exact raw request body bytes (or the equivalent
   *                 string) as received over the wire — NOT a re-serialized
   *                 JSON object, since re-serialization can reorder or
   *                 reformat the payload and break the signature.
   * @param sigHeader The raw `Asher-Signature` header value, shaped like
   *                 `t=1699999999,v1=<hex-hmac-sha256>`.
   * @param secret   The webhook signing secret issued for this endpoint.
   * @param tolerance Maximum allowed age (in seconds) of the webhook
   *                 timestamp, for replay protection. Defaults to `300`
   *                 (5 minutes).
   * @throws {SignatureVerificationError} if the header is malformed, the
   *         signature doesn't match, or the timestamp is outside tolerance.
   */
  static constructEvent(
    payload: string | Buffer,
    sigHeader: string,
    secret: string,
    tolerance: number = DEFAULT_TOLERANCE_SECONDS
  ): AsherEvent {
    const { timestamp, timestampRaw, signature } = parseSignatureHeader(sigHeader);

    const payloadBuffer = Buffer.isBuffer(payload) ? payload : Buffer.from(payload, "utf8");
    const signedPayload = Buffer.concat([Buffer.from(`${timestampRaw}.`, "utf8"), payloadBuffer]);
    const expectedSignature = createHmac("sha256", secret).update(signedPayload).digest("hex");

    if (!signaturesMatch(expectedSignature, signature)) {
      throw new SignatureVerificationError(
        'Signature verification failed: the computed signature does not match the "v1" signature in the Asher-Signature header.'
      );
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSeconds - timestamp) > tolerance) {
      throw new SignatureVerificationError(
        `Signature verification failed: timestamp (${timestamp}) is outside the allowed tolerance of ${tolerance}s (current time ${nowSeconds}).`
      );
    }

    try {
      return JSON.parse(payloadBuffer.toString("utf8")) as AsherEvent;
    } catch {
      throw new SignatureVerificationError(
        "Signature verification failed: payload is not valid JSON despite a valid signature."
      );
    }
  }
}

function parseSignatureHeader(sigHeader: string): {
  timestamp: number;
  timestampRaw: string;
  signature: string;
} {
  if (!sigHeader || typeof sigHeader !== "string") {
    throw new SignatureVerificationError(
      "Signature verification failed: missing or empty Asher-Signature header."
    );
  }

  const parts: Record<string, string> = {};
  for (const segment of sigHeader.split(",")) {
    const [key, ...rest] = segment.split("=");
    if (!key || rest.length === 0) continue;
    parts[key.trim()] = rest.join("=").trim();
  }

  const timestampRaw = parts.t;
  const signature = parts.v1;

  if (!timestampRaw || !signature) {
    throw new SignatureVerificationError(
      'Signature verification failed: malformed Asher-Signature header (expected "t=...,v1=...").'
    );
  }

  const timestamp = Number(timestampRaw);
  if (!Number.isFinite(timestamp)) {
    throw new SignatureVerificationError(
      "Signature verification failed: timestamp in Asher-Signature header is not a valid number."
    );
  }

  return { timestamp, timestampRaw, signature };
}

function signaturesMatch(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, "utf8");
  const actual = Buffer.from(actualHex, "utf8");
  if (expected.length !== actual.length) {
    return false;
  }
  return timingSafeEqual(expected, actual);
}
