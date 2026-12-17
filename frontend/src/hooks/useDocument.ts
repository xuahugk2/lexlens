import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export function useDocument(id: number | undefined) {
  return useQuery({
    queryKey: ['document', id],
    queryFn: () => api('GET /api/documents/:id', { params: { id: id as number } }),
    enabled: id !== undefined,
    refetchInterval: (q) => (q.state.data?.indexStatus === 'pending' ? 1500 : false),
  });
}
