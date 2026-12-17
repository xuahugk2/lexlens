import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

export function useFacets() {
  return useQuery({ queryKey: ['facets'], queryFn: () => api('GET /api/facets') });
}
