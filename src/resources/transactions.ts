import { HttpClient } from "../http";
import { autoPaginate } from "../pagination";
import { ListResponse, Transaction, TransactionExportParams, TransactionListParams } from "../types";

interface TransactionListResponseBody {
  status: boolean;
  message: string;
  total: number;
  transactions: Transaction[] | null;
}

export class TransactionsResource {
  constructor(private readonly http: HttpClient) {}

  /** `GET /v1/transactions` — scope: `transactions:read`. Read-only; transactions are produced by completed payments. */
  async list(params: TransactionListParams = {}): Promise<ListResponse<Transaction>> {
    const page = params.page ?? 1;
    const limit = params.limit ?? 20;
    const body = await this.http.request<TransactionListResponseBody>("GET", "/v1/transactions", {
      query: {
        page,
        limit,
        status: params.status,
        search: params.search,
        date_from: params.date_from,
        date_to: params.date_to,
      },
    });
    return {
      data: body.transactions ?? [],
      total: body.total,
      hasMore: page * limit < body.total,
    };
  }

  /** Async-iterates every transaction across all pages, fetching subsequent pages on demand. */
  listAutoPaging(params: TransactionListParams = {}): AsyncIterableIterator<Transaction> {
    return autoPaginate(params, (p) => this.list(p));
  }

  /**
   * `GET /v1/transactions/export` — scope: `transactions:read`. Same
   * filters as `list()` (no pagination — exports every matching row).
   * Returns the raw CSV file bytes (`Content-Type: text/csv`); the caller
   * decides what to do with it (write to disk, parse, stream, etc).
   */
  async export(params: TransactionExportParams = {}): Promise<Buffer> {
    return this.http.request<Buffer>("GET", "/v1/transactions/export", {
      query: {
        status: params.status,
        search: params.search,
        date_from: params.date_from,
        date_to: params.date_to,
      },
      raw: true,
    });
  }
}
