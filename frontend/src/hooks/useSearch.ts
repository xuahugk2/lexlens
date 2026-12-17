import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { ApiRequestError } from '../lib/api-error';
import { toApiSearchParams, type PageState } from '../lib/url-state';

/** Search results, one API page at a time; INDEX_LOADING is retried every second. */
export function useSearch(state: PageState) {
  const query = useInfiniteQuery({
    queryKey: ['search', { q: state.q.trim(), typeId: state.typeId }],
    queryFn: ({ pageParam }) =>
      api('GET /api/search', { query: toApiSearchParams(state, pageParam) }),
    initialPageParam: 1,
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total ? all.length + 1 : undefined;
    },
    retry: (_count, err) => err instanceof ApiRequestError && err.code === 'INDEX_LOADING',
    retryDelay: 1000,
    // a document that is still being indexed shows a badge; keep refreshing until it settles
    refetchInterval: (q) =>
      q.state.data?.pages.some((pg) => pg.items.some((i) => i.document.indexStatus === 'pending'))
        ? 1500
        : false,
  });
  const pages = query.data?.pages ?? [];
  const first = pages[0];
  return {
    items: pages.flatMap((p) => p.items),
    total: first?.total ?? 0,
    totalDocuments: first?.totalDocuments ?? 0,
    highlightTerms: first?.highlightTerms ?? [],
    relaxed: first?.relaxed ?? false,
    termTotal: first?.termTotal ?? 0,
    maxMatched: first?.maxMatched ?? 0,
    ignoredTerms: first?.ignoredTerms ?? [],
    error: query.error,
    isPending: query.isPending,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    refetch: query.refetch,
  };
}
