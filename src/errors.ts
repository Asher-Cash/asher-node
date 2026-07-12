/**
 * Base error class for all errors raised by the Asher SDK.
 *
 * Every error carries the HTTP status code (when applicable), the message
 * returned by the server (or a locally-generated one for connection-level
 * failures), and the raw parsed response body (when available) so callers
 * can inspect additional fields the SDK doesn't model explicitly.
 */
export class AsherError extends Error {
  /** HTTP status code of the response that caused this error, if any. */
  readonly statusCode?: number;
  /** Raw parsed JSON body of the error response, if any. */
  readonly rawBody?: unknown;

  constructor(message: string, statusCode?: number, rawBody?: unknown) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
    this.rawBody = rawBody;
    // Restore the prototype chain (needed when compiling to older targets
    // or when the error crosses a realm boundary).
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** HTTP 401 — missing, malformed, or invalid/inactive API key. */
export class AuthenticationError extends AsherError {}

/** HTTP 403 — the API key lacks the scope required for this route. */
export class PermissionError extends AsherError {}

/** HTTP 404 — the requested resource does not exist. */
export class NotFoundError extends AsherError {}

/**
 * HTTP 400 / 422 — request validation failed. Asher's API returns generic,
 * non-field-level messages (e.g. "Bad request."), so this error does not
 * attempt to parse out per-field validation errors.
 */
export class InvalidRequestError extends AsherError {}

/** HTTP 429 — rate limited. `retryAfter` (seconds) is populated when the server provides it. */
export class RateLimitError extends AsherError {
  /** Seconds to wait before retrying, as reported by the server (`retry_after` in the body), if present. */
  readonly retryAfter?: number;

  constructor(message: string, statusCode?: number, rawBody?: unknown, retryAfter?: number) {
    super(message, statusCode, rawBody);
    this.retryAfter = retryAfter;
  }
}

/** Any other non-2xx HTTP response not covered by a more specific error above. */
export class APIError extends AsherError {}

/** A network-level failure (no HTTP response received), raised after retries are exhausted. */
export class ConnectionError extends AsherError {}

/**
 * Raised by `Webhook.constructEvent` when signature verification fails —
 * malformed header, signature mismatch, or an expired/out-of-tolerance
 * timestamp. The message identifies which check failed.
 */
export class SignatureVerificationError extends AsherError {
  constructor(message: string) {
    super(message);
  }
}
