/* ------------------------------------------------------------------------ *
 * Shared shapes
 * ------------------------------------------------------------------------ */

/** Options accepted by every SDK method that issues a mutating (POST) request. */
export interface RequestOptions {
  /**
   * Overrides the auto-generated `Idempotency-Key` header. If omitted, the
   * SDK generates a UUID v4 automatically for every POST request.
   */
  idempotencyKey?: string;
}

/** Common pagination query parameters accepted by every `list()` method. */
export interface ListParams {
  /** 1-indexed page number. Defaults to `1`. */
  page?: number;
  /** Items per page. Defaults to `20`, server-clamped to a max of `100`. */
  limit?: number;
}

/** Normalized shape returned by every resource's `list()` method. */
export interface ListResponse<T> {
  data: T[];
  /** Grand total of items matching the query, across all pages. */
  total: number;
  /** Whether a subsequent page is likely to return more items. */
  hasMore: boolean;
}

/** Shape returned by action endpoints with no resource payload (deactivate, send). */
export interface ActionResponse {
  status: boolean;
  message: string;
}

/* ------------------------------------------------------------------------ *
 * PaymentLink
 * ------------------------------------------------------------------------ */

export interface PaymentLink {
  id: number;
  slug: string;
  title: string;
  amount: number | null;
  asset_id: string | null;
  currency: string;
  is_active: boolean;
  expires_at: string | null;
  min_amount: number | null;
  max_amount: number | null;
  description: string | null;
  asset_symbol: string | null;
  redirect_url: string | null;
  payment_count: number;
  is_fixed_amount: boolean;
  is_single_use: boolean;
  is_recurring: boolean;
  source: "dashboard" | "api";
  total_collected: number;
  created_at: string;
}

export interface PaymentLinkListParams extends ListParams {}

export interface PaymentLinkCreateParams {
  title: string;
  /** Omit (or pass `null`) for a merchant-sets-amount-at-checkout link. */
  amount?: number | null;
  asset_id?: string;
  /** Optional. Amounts are always in your account's currency (e.g. NGN); if sent, this must match it. */
  currency?: string;
  /** ISO datetime string. */
  expires_at?: string;
  min_amount?: number;
  max_amount?: number;
  description?: string;
  /** Overrides the account default redirect URL, if one is set. */
  redirect_url?: string;
  is_fixed_amount?: boolean;
  is_single_use?: boolean;
  is_recurring?: boolean;
}

/* ------------------------------------------------------------------------ *
 * Invoice
 * ------------------------------------------------------------------------ */

/**
 * Invoice status is intentionally typed as an open string (not a closed
 * union) — the server treats it as an open enum (e.g. `DRAFT`, `SENT`,
 * `PAID`, ...) and may introduce new values.
 */
export type InvoiceStatus = string;

export interface Invoice {
  id: number;
  notes: string | null;
  amount: number;
  currency: string;
  status: InvoiceStatus;
  due_date: string | null;
  asset_id: string | null;
  asset_symbol: string | null;
  network: string | null;
  deposit_address: string | null;
  customer_name: string;
  invoice_number: string;
  customer_email: string | null;
  business_name: string;
  created_at: string;
}

export interface InvoiceListParams extends ListParams {
  /** Optional, exact-match status filter. */
  status?: string;
}

export interface InvoiceCreateParams {
  notes?: string;
  amount: number;
  /** ISO date string. */
  due_date?: string;
  asset_id?: string;
  customer_name: string;
  customer_email?: string;
}

/**
 * Same shape as create. Note: only invoices in `DRAFT` status can be
 * edited — the server returns a 400 (`"Only draft invoices can be
 * edited."`) otherwise. The SDK does not special-case this; the API error
 * surfaces as an `InvalidRequestError`.
 */
export type InvoiceUpdateParams = InvoiceCreateParams;

/* ------------------------------------------------------------------------ *
 * Transaction
 * ------------------------------------------------------------------------ */

export interface Transaction {
  id: number;
  status: string;
  tx_hash: string | null;
  amount: number;
  asset_id: string | null;
  network: string | null;
  invoice_id: number | null;
  amount_usd: number | null;
  fee_amount: number;
  customer_id: number | null;
  /** Currently always `null` — server-side bug upstream. Don't rely on it. */
  local_amount: number | null;
  fee_currency: string;
  asset_symbol: string | null;
  asset_network: string | null;
  customer_email: string | null;
  payment_link_id: number | null;
  local_currency: string;
  sender_address: string | null;
  receiver_address: string | null;
  created_at: string;
}

export interface TransactionListParams extends ListParams {
  status?: string;
  /** Free-text search against tx hash / customer / etc. */
  search?: string;
  /** ISO date string. */
  date_from?: string;
  /** ISO date string. */
  date_to?: string;
}

/** Same filters as list, minus pagination — export always returns every matching row. */
export type TransactionExportParams = Omit<TransactionListParams, "page" | "limit">;

/* ------------------------------------------------------------------------ *
 * Customer
 * ------------------------------------------------------------------------ */

export interface Customer {
  id: number;
  email: string;
  name: string | null;
  phone: string | null;
  notes: string | null;
  total_spent: number;
  transaction_count: number;
  last_transaction_at: string | null;
  created_at: string;
}

export interface CustomerListParams extends ListParams {
  /** Matches against name / email / phone. */
  search?: string;
}

export interface CustomerCreateParams {
  name?: string;
  email: string;
  phone?: string;
  notes?: string;
}

/* ------------------------------------------------------------------------ *
 * Webhooks
 * ------------------------------------------------------------------------ */

export type AsherEventType =
  | "payment.succeeded"
  | "payment.failed"
  | "invoice.paid"
  | "ping";

/** `data` shape for `payment.succeeded` / `payment.failed` / `invoice.paid` events. */
export interface AsherPaymentEventData {
  transaction_id: number;
  status: string;
  amount: number;
  amount_usd: number | null;
  local_amount: number | null;
  local_currency: string | null;
  asset_symbol: string | null;
  network: string | null;
  tx_hash: string | null;
  customer_email: string | null;
  payment_link_id: number | null;
  invoice_id: number | null;
  invoice_number: string | null;
  created_at: string;
}

/** `data` shape for `ping` events. */
export interface AsherPingEventData {
  message: string;
}

/**
 * The event payload returned by `Webhook.constructEvent` on successful
 * verification. `data`'s shape depends on `type`; a loosely-typed union
 * (plus a generic record fallback for forward-compatibility with new event
 * types) is used rather than a discriminated union, since narrowing on
 * `type` isn't required for most webhook handlers.
 */
export interface AsherEvent {
  id: string;
  type: AsherEventType;
  created: number;
  data: AsherPaymentEventData | AsherPingEventData | Record<string, unknown>;
}
