import { HttpClient } from "../http";
import { autoPaginate } from "../pagination";
import {
  ActionResponse,
  Invoice,
  InvoiceCreateParams,
  InvoiceListParams,
  InvoiceUpdateParams,
  ListResponse,
  RequestOptions,
} from "../types";

interface InvoiceListResponseBody {
  status: boolean;
  message: string;
  total: number;
  invoices: Invoice[] | null;
}

interface InvoiceResponseBody {
  status: boolean;
  message: string;
  invoice: Invoice;
}

export class InvoicesResource {
  constructor(private readonly http: HttpClient) {}

  /** `GET /v1/invoices` — scope: `invoices:read`. */
  async list(params: InvoiceListParams = {}): Promise<ListResponse<Invoice>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const body = await this.http.request<InvoiceListResponseBody>("GET", "/v1/invoices", {
      query: { page, limit, status: params.status },
    });
    return {
      data: body.invoices ?? [],
      total: body.total,
      hasMore: page * limit < body.total,
    };
  }

  /** Async-iterates every invoice across all pages, fetching subsequent pages on demand. */
  listAutoPaging(params: InvoiceListParams = {}): AsyncIterableIterator<Invoice> {
    return autoPaginate(params, (p) => this.list(p));
  }

  /** `POST /v1/invoices` (idempotent) — scope: `invoices:write`. */
  async create(params: InvoiceCreateParams, options: RequestOptions = {}): Promise<Invoice> {
    const body = await this.http.request<InvoiceResponseBody>("POST", "/v1/invoices", {
      body: params,
      idempotent: true,
      idempotencyKey: options.idempotencyKey,
    });
    return body.invoice;
  }

  /**
   * `PUT /v1/invoices/{id}` — scope: `invoices:write`. Only invoices in
   * `DRAFT` status can be edited; the API returns a 400 (surfaced as an
   * `InvalidRequestError`) otherwise.
   */
  async update(id: number, params: InvoiceUpdateParams): Promise<Invoice> {
    const body = await this.http.request<InvoiceResponseBody>("PUT", `/v1/invoices/${id}`, {
      body: params,
    });
    return body.invoice;
  }

  /** `POST /v1/invoices/{id}/send` (idempotent) — scope: `invoices:write`. No resource payload returned. */
  async send(id: number, options: RequestOptions = {}): Promise<ActionResponse> {
    return this.http.request<ActionResponse>("POST", `/v1/invoices/${id}/send`, {
      idempotent: true,
      idempotencyKey: options.idempotencyKey,
    });
  }
}
