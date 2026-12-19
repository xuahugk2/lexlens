import type { RescanResponse } from '@shared/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';

/** Rescans storage; new files then index in the background, so polling is restarted. */
export function useRescan() {
  const client = useQueryClient();
  return useMutation<RescanResponse, Error>({
    mutationFn: () => api('POST /api/documents/rescan'),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['index-status'] });
      void client.invalidateQueries({ queryKey: ['search'] });
      void client.invalidateQueries({ queryKey: ['facets'] });
    },
  });
}
