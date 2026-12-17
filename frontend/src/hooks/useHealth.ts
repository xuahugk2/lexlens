import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

/** Server health; polls every second while the search index is still being built. */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => api('GET /api/health'),
    refetchInterval: (query) => (query.state.data?.indexReady === false ? 1000 : false),
  });
}
