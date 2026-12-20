import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';

/** Documents still flagged "Needs metadata", oldest first. Only asked for when `enabled`. */
export function useNeedsMetadata(enabled: boolean) {
  return useQuery({
    queryKey: ['needs-metadata'],
    queryFn: () => api('GET /api/documents/needs-metadata'),
    enabled,
  });
}
