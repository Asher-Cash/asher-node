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
  /** The product shown at checkout. `null` means your account's default product. */
  product_id: number | null;
  product_name: string | null;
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
  /** Which of your products to show at checkout. Omit to use your default product. */
  product_id?: number;
}

/**
 * An update replaces the link's editable fields: anything you leave out is
 * cleared, so pass the current value of every field you want to keep.
 * `product_id` is the one exception.
 */
export interface PaymentLinkUpdateParams {
  title: string;
  /** ISO datetime string. Omit for a link that never expires. */
  expires_at?: string;
  min_amount?: number;
  max_amount?: number;
  description?: string;
  /** Must be a full `http://` or `https://` URL. */
  redirect_url?: string;
  /** Omit to keep the current product; `0` goes back to your default product. */
  product_id?: number;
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
  /** The product shown at checkout. `null` means your account's default product. */
  product_id: number | null;
  product_name: string | null;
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
  /** Optional. Amounts are always in your account's currency (e.g. NGN); if sent, this must match it. */
  currency?: string;
  customer_name: string;
  customer_email?: string;
  /**
   * Which of your products to show at checkout. Omit on create to use your
   * default product, or on update to keep the current one; `0` on update
   * goes back to the default.
   */
  product_id?: number;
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

/** How a payment's fee and VAT were worked out. Amounts are in your account's currency. */
export interface FeeBreakdown {
  /** Who paid the fee: you or your customer. */
  fee_bearer: string;
  base_amount: number;
  platform_fee: number;
  /** VAT, charged on the platform fee only. */
  vat_amount: number;
  vat_percent: number;
  /** What the customer paid on top of `base_amount`, VAT included, when they bore the fee. */
  processing_fee: number;
  total_charged: number;
  /** What you receive after fees. */
  merchant_settlement: number;
}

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
  /** Amount in `local_currency`. `null` when no local value was recorded. */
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
  /** What actually arrived, in the crypto asset. Can differ from `amount`. */
  received_amount: number | null;
  /** Naira per coin when converted: the quoted rate until sold, then the sale rate. `null` if kept in crypto. */
  conversion_rate: number | null;
  /** Naira value the payment was converted to; otherwise `null`. */
  conversion_ngn: number | null;
  /** Fee and VAT breakdown. `null` on older payments. */
  fees: FeeBreakdown | null;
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
  /** Total in your account's currency. `null` when no payment has a local value. */
  total_spent_local: number | null;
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

/**
 * An update replaces the whole record: anything you leave out is cleared, so
 * pass the current value of every field you want to keep.
 */
export interface CustomerUpdateParams {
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
  /** What actually arrived, in the crypto asset. */
  received_amount?: number | null;
  /** How much more than `amount` arrived; `0` if none. */
  surplus_amount?: number | null;
  /** Fee and VAT breakdown, when available. */
  fees?: FeeBreakdown | null;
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
  /** `true` for real payments, `false` for test mode. */
  livemode: boolean;
  data: AsherPaymentEventData | AsherPingEventData | Record<string, unknown>;
}
