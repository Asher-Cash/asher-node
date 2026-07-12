import { randomUUID } from "node:crypto";
import {
  APIError,
  AsherError,
  AuthenticationError,
  ConnectionError,
  InvalidRequestError,
  NotFoundError,
  PermissionError,
  RateLimitError,
} from "./errors";

export interface HttpClientConfig {
  apiKey: string;
  baseURL: string;
  maxRetries: number;
  timeout: number;
}

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export interface RequestSpec {
  query?: QueryParams;
  body?: unknown;
  /** Set on POST endpoints that support (and require) an idempotency key. */
  idempotent?: boolean;
  idempotencyKey?: string;
  /**
   * When true, the response is returned as a raw `Buffer` instead of being
   * JSON-parsed (used for the CSV transaction export endpoint).
   */
  raw?: boolean;
}

const RETRYABLE_STATUS_CODES = new Set([429, 500, 502, 503, 504]);

/** Minimal internal HTTP client: auth header injection, idempotency keys, retries, and error mapping. */
export class HttpClient {
  constructor(private readonly config: HttpClientConfig) {}

  async request<T>(method: string, path: string, spec: RequestSpec = {}): Promise<T> {
    const url = this.buildUrl(path, spec.query);
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.config.apiKey}`,
      Accept: "application/json",
    };

    let payload: string | undefined;
    if (spec.body !== undefined) {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(spec.body);
    }
    if (spec.idempotent) {
      headers["Idempotency-Key"] = spec.idempotencyKey ?? randomUUID();
    }

    const maxRetries = this.config.maxRetries;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.config.timeout);

      let response: Response;
      try {
        response = await fetch(url, {
          method,
          headers,
          body: payload,
          signal: controller.signal,
        });
      } catch (err) {
        clearTimeout(timer);
        if (attempt < maxRetries) {
          await sleep(backoffDelayMs(attempt));
          continue;
        }
        throw new ConnectionError(connectionErrorMessage(err));
      }
      clearTimeout(timer);

      if (response.ok) {
        return this.parseSuccess<T>(response, spec.raw);
      }

      const parsedBody = await safeParseJson(response);

      if (RETRYABLE_STATUS_CODES.has(response.status) && attempt < maxRetries) {
        const retryAfterMs = extractRetryAfterMs(response, parsedBody);
        await sleep(retryAfterMs ?? backoffDelayMs(attempt));
        continue;
      }

      throw mapErrorResponse(response.status, parsedBody);
    }

    // Unreachable: the loop above always returns or throws.
    throw new ConnectionError("Connection error: max retries exceeded.");
  }

  private buildUrl(path: string, query?: QueryParams): string {
    const base = this.config.baseURL.endsWith("/") ? this.config.baseURL : `${this.config.baseURL}/`;
    const url = new URL(path.replace(/^\//, ""), base);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined || value === null) continue;
        url.searchParams.set(key, String(value));
      }
    }
    return url.toString();
  }

  private async parseSuccess<T>(response: Response, raw?: boolean): Promise<T> {
    if (raw) {
      const buf = Buffer.from(await response.arrayBuffer());
      return buf as unknown as T;
    }
    if (response.status === 204) {
      return undefined as unknown as T;
    }
    const text = await response.text();
    if (!text) {
      return undefined as unknown as T;
    }
    return JSON.parse(text) as T;
  }
}

function backoffDelayMs(attempt: number): number {
  // attempt is 0-indexed: 0 -> ~0.5s, 1 -> ~1s, 2 -> ~2s, ..., capped at 8s, plus jitter.
  const base = Math.min(0.5 * 2 ** attempt, 8);
  const jitter = Math.random() * base * 0.5;
  return Math.round((base + jitter) * 1000);
}

function connectionErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === "AbortError") {
      return "Connection error: request timed out.";
    }
    return `Connection error: ${err.message}`;
  }
  return "Connection error: unknown network failure.";
}

async function safeParseJson(response: Response): Promise<unknown> {
  try {
    const text = await response.text();
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}

function extractRetryAfterMs(response: Response, parsedBody: unknown): number | undefined {
  const header = response.headers.get("retry-after");
  if (header) {
    const seconds = Number(header);
    if (!Number.isNaN(seconds)) return seconds * 1000;
  }
  if (isRecord(parsedBody) && typeof parsedBody.retry_after === "number") {
    return parsedBody.retry_after * 1000;
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractMessage(body: unknown, status: number): string {
  if (isRecord(body) && typeof body.message === "string") {
    return body.message;
  }
  return `Request failed with status ${status}.`;
}

function mapErrorResponse(status: number, body: unknown): AsherError {
  const message = extractMessage(body, status);
  switch (status) {
    case 401:
      return new AuthenticationError(message, status, body);
    case 403:
      return new PermissionError(message, status, body);
    case 404:
      return new NotFoundError(message, status, body);
    case 400:
    case 422:
      return new InvalidRequestError(message, status, body);
    case 429: {
      const retryAfter = isRecord(body) && typeof body.retry_after === "number" ? body.retry_after : undefined;
      return new RateLimitError(message, status, body, retryAfter);
    }
    default:
      return new APIError(message, status, body);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
