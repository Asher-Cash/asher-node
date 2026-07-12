import { ListParams, ListResponse } from "./types";

/**
 * Builds an async iterator that transparently walks every page of a list
 * endpoint, starting from `params.page` (default `1`) and incrementing
 * until a page comes back empty or `hasMore` is false.
 */
export function autoPaginate<T, P extends ListParams>(
  params: P | undefined,
  fetchPage: (pageParams: P) => Promise<ListResponse<T>>
): AsyncIterableIterator<T> {
  const limit = params?.limit ?? 20;
  let page = params?.page ?? 1;
  let done = false;
  let buffer: T[] = [];
  let index = 0;

  const iterator: AsyncIterableIterator<T> = {
    async next(): Promise<IteratorResult<T>> {
      while (index >= buffer.length) {
        if (done) {
          return { value: undefined, done: true };
        }
        const pageParams = { ...(params as P), page, limit };
        const result = await fetchPage(pageParams);
        buffer = result.data;
        index = 0;
        page += 1;
        if (buffer.length === 0 || !result.hasMore) {
          done = true;
        }
        if (buffer.length === 0) {
          return { value: undefined, done: true };
        }
      }
      const value = buffer[index];
      index += 1;
      return { value: value as T, done: false };
    },
    [Symbol.asyncIterator]() {
      return this;
    },
  };

  return iterator;
}
