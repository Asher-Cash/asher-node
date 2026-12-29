import { HttpClient } from "./http";
import { CustomersResource } from "./resources/customers";
import { InvoicesResource } from "./resources/invoices";
import { PaymentLinksResource } from "./resources/paymentLinks";
import { TransactionsResource } from "./resources/transactions";

const DEFAULT_BASE_URL = "https://api.asher.cash";
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_TIMEOUT_MS = 30_000;

export interface AsherOptions {
  /** Your Asher secret API key (`sk_test_...` or `sk_live_...`). The key itself determines the environment. */
  apiKey: string;
  /** Overrides the default API base URL (`https://api.asher.cash`). Mainly useful for testing against a proxy or mock server. */
  baseURL?: string;
  /** Max retry attempts for retryable failures (network errors, 429, 5xx). Default `2` (3 attempts total). */
  maxRetries?: number;
  /** Per-request timeout in milliseconds. Default `30000`. */
  timeout?: number;
}

/**
 * The Asher API client. Construct once and reuse — it holds no per-request
 * state beyond your configured credentials and options.
 *
 * @example
 * ```ts
 * const asher = new Asher({ apiKey: process.env.ASHER_SECRET_KEY! });
 * const link = await asher.paymentLinks.create({ title: "Invoice #1042", amount: 25 });
 * ```
 */
export class Asher {
  readonly paymentLinks: PaymentLinksResource;
  readonly invoices: InvoicesResource;
  readonly transactions: TransactionsResource;
  readonly customers: CustomersResource;

  constructor(options: AsherOptions) {
    if (!options || !options.apiKey) {
      throw new Error("Asher: `apiKey` is required.");
    }

    const http = new HttpClient({
      apiKey: options.apiKey,
      baseURL: options.baseURL ?? DEFAULT_BASE_URL,
      maxRetries: options.maxRetries ?? DEFAULT_MAX_RETRIES,
      timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
    });

    this.paymentLinks = new PaymentLinksResource(http);
    this.invoices = new InvoicesResource(http);
    this.transactions = new TransactionsResource(http);
    this.customers = new CustomersResource(http);
  }
}

export { Webhook } from "./webhook";

export {
  AsherError,
  AuthenticationError,
  PermissionError,
  NotFoundError,
  InvalidRequestError,
  RateLimitError,
  APIError,
  ConnectionError,
  SignatureVerificationError,
} from "./errors";

export type {
  RequestOptions,
  ListParams,
  ListResponse,
  ActionResponse,
  PaymentLink,
  PaymentLinkListParams,
  PaymentLinkUpdateParams,
  PaymentLinkCreateParams,
  InvoiceStatus,
  Invoice,
  InvoiceListParams,
  InvoiceCreateParams,
  InvoiceUpdateParams,
  Transaction,
  TransactionListParams,
  TransactionExportParams,
  Customer,
  CustomerListParams,
  CustomerUpdateParams,
  CustomerCreateParams,
  AsherEventType,
  AsherPaymentEventData,
  AsherPingEventData,
  AsherEvent,
  FeeBreakdown,
} from "./types";

export default Asher;
