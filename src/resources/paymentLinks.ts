import { HttpClient } from "../http";
import { autoPaginate } from "../pagination";
import {
  ActionResponse,
  ListResponse,
  PaymentLink,
  PaymentLinkCreateParams,
  PaymentLinkListParams,
  PaymentLinkUpdateParams,
  RequestOptions,
} from "../types";

interface PaymentLinkListResponseBody {
  status: boolean;
  message: string;
  total: number;
  payment_links: PaymentLink[] | null;
}

interface PaymentLinkResponseBody {
  status: boolean;
  message: string;
  payment_link: PaymentLink;
}

export class PaymentLinksResource {
  constructor(private readonly http: HttpClient) {}

  /** `GET /v1/payment-links` — scope: `payment_links:read`. */
  async list(params: PaymentLinkListParams = {}): Promise<ListResponse<PaymentLink>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const body = await this.http.request<PaymentLinkListResponseBody>("GET", "/v1/payment-links", {
      query: { page, limit },
    });
    return {
      data: body.payment_links ?? [],
      total: body.total,
      hasMore: page * limit < body.total,
    };
  }

  /** Async-iterates every payment link across all pages, fetching subsequent pages on demand. */
  listAutoPaging(params: PaymentLinkListParams = {}): AsyncIterableIterator<PaymentLink> {
    return autoPaginate(params, (p) => this.list(p));
  }

  /** `POST /v1/payment-links` (idempotent) — scope: `payment_links:write`. */
  async create(params: PaymentLinkCreateParams, options: RequestOptions = {}): Promise<PaymentLink> {
    const body = await this.http.request<PaymentLinkResponseBody>("POST", "/v1/payment-links", {
      body: params,
      idempotent: true,
      idempotencyKey: options.idempotencyKey,
    });
    return body.payment_link;
  }

  /**
   * `PUT /v1/payment-links/{id}` — scope: `payment_links:write`.
   *
   * Replaces the editable fields: anything you leave out is cleared, except
   * `product_id`, which is kept. The amount, asset and currency can't be changed.
   */
  async update(id: number, params: PaymentLinkUpdateParams): Promise<PaymentLink> {
    const body = await this.http.request<PaymentLinkResponseBody>("PUT", `/v1/payment-links/${id}`, {
      body: params,
    });
    return body.payment_link;
  }

  /** `PUT /v1/payment-links/{id}/deactivate` — scope: `payment_links:write`. No resource payload returned. */
  async deactivate(id: number): Promise<ActionResponse> {
    return this.http.request<ActionResponse>("PUT", `/v1/payment-links/${id}/deactivate`);
  }
}
