import { HttpClient } from "../http";
import { autoPaginate } from "../pagination";
import { Customer, CustomerCreateParams, CustomerListParams, CustomerUpdateParams, ListResponse, RequestOptions } from "../types";

interface CustomerListResponseBody {
  status: boolean;
  message: string;
  total: number;
  customers: Customer[] | null;
}

interface CustomerResponseBody {
  status: boolean;
  message: string;
  customer: Customer;
}

export class CustomersResource {
  constructor(private readonly http: HttpClient) {}

  /** `GET /v1/customers` — scope: `customers:read`. */
  async list(params: CustomerListParams = {}): Promise<ListResponse<Customer>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const body = await this.http.request<CustomerListResponseBody>("GET", "/v1/customers", {
      query: { page, limit, search: params.search },
    });
    return {
      data: body.customers ?? [],
      total: body.total,
      hasMore: page * limit < body.total,
    };
  }

  /** Async-iterates every customer across all pages, fetching subsequent pages on demand. */
  listAutoPaging(params: CustomerListParams = {}): AsyncIterableIterator<Customer> {
    return autoPaginate(params, (p) => this.list(p));
  }

  /** `POST /v1/customers` (idempotent) — scope: `customers:write`. */
  async create(params: CustomerCreateParams, options: RequestOptions = {}): Promise<Customer> {
    const body = await this.http.request<CustomerResponseBody>("POST", "/v1/customers", {
      body: params,
      idempotent: true,
      idempotencyKey: options.idempotencyKey,
    });
    return body.customer;
  }

  /**
   * `PUT /v1/customers/{id}` — scope: `customers:write`.
   *
   * Replaces the whole record: anything you leave out is cleared.
   */
  async update(id: number, params: CustomerUpdateParams): Promise<Customer> {
    const body = await this.http.request<CustomerResponseBody>("PUT", `/v1/customers/${id}`, {
      body: params,
    });
    return body.customer;
  }
}
